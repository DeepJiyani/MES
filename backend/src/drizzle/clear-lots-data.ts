import postgres from 'postgres';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const databaseUrl = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/mill_master_mes';
const queryClient = postgres(databaseUrl);

// Tables directly related to inward & outward lots, scheduling, and execution
const LOTS_RELATED_TABLES = [
  'chemical_transactions',
  'machine_breakdowns',
  'rework_requests',
  'qc_records',
  'execution_pieces',
  'process_executions',
  'program_recipe_overrides',
  'program_rolls',
  'program_steps',
  'outward_items',
  'outward_bills',
  'inventory_movements',
  'programs',
  'shade_split_pieces',
  'shade_splits',
  'lot_outward_transactions',
  'inward_pieces',
  'inward_lots',
];

const LOTS_SEQUENCES = [
  'lot_id_seq',
  'inward_receipt_seq',
  'sample_id_seq',
  'program_id_seq',
  'outward_bill_id_seq',
];

async function clearLotsData() {
  console.log('🧹 Purging only inward & outward lot data while preserving all masters, processes, recipes, and trials...\n');

  try {
    // 1. Truncate lot-related tables
    console.log('Truncating lot-related operational tables:');
    for (const table of LOTS_RELATED_TABLES) {
      console.log(`  - Truncating public."${table}"...`);
    }
    const truncateSql = `TRUNCATE TABLE ${LOTS_RELATED_TABLES.map((t) => `public."${t}"`).join(', ')} CASCADE;`;
    await queryClient.unsafe(truncateSql);
    console.log('✅ Successfully truncated all inward & outward lot tables.\n');

    // 2. Clean audit logs related to inward/outward lots
    console.log('Cleaning audit logs associated with inward/outward lots...');
    const auditDeleteResult = await queryClient`
      DELETE FROM public.audit_logs 
      WHERE entity_type IN (
        'inward_lots', 
        'lot_outward_transactions', 
        'programs', 
        'process_executions', 
        'qc_records', 
        'machine_breakdowns',
        'inventory_movements',
        'inward_pieces',
        'shade_splits',
        'outward_bills',
        'outward_items'
      );
    `;
    console.log(`✅ Cleared ${auditDeleteResult.count} lot-related audit log entries.\n`);

    // 3. Reset lot-related sequences back to 1
    console.log('Resetting lot, inward receipt, and program sequences to 1...');
    for (const seq of LOTS_SEQUENCES) {
      try {
        await queryClient.unsafe(`ALTER SEQUENCE public."${seq}" RESTART WITH 1;`);
        console.log(`  + Sequence "${seq}" restarted at 1.`);
      } catch (err: any) {
        console.warn(`  ! Could not reset sequence "${seq}": ${err.message}`);
      }
    }
    console.log('✅ Lot sequences successfully reset.\n');

    // 4. Verify preserved masters, recipes, and trials
    const [cust] = await queryClient`SELECT count(*) as c FROM public.customers`;
    const [weav] = await queryClient`SELECT count(*) as c FROM public.weavers`;
    const [qual] = await queryClient`SELECT count(*) as c FROM public.qualities`;
    const [col] = await queryClient`SELECT count(*) as c FROM public.colors`;
    const [chem] = await queryClient`SELECT count(*) as c FROM public.chemicals`;
    const [proc] = await queryClient`SELECT count(*) as c FROM public.processes`;
    const [subProc] = await queryClient`SELECT count(*) as c FROM public.sub_processes`;
    const [mach] = await queryClient`SELECT count(*) as c FROM public.machines`;
    const [trials] = await queryClient`SELECT count(*) as c FROM public.lab_trials`;
    const [recipes] = await queryClient`SELECT count(*) as c FROM public.recipes`;
    const [recipeSteps] = await queryClient`SELECT count(*) as c FROM public.recipe_steps`;
    const [recipeProcs] = await queryClient`SELECT count(*) as c FROM public.recipe_processes`;
    const [users] = await queryClient`SELECT count(*) as c FROM public.users`;
    const [roles] = await queryClient`SELECT count(*) as c FROM public.roles`;
    const [auditLogsRemaining] = await queryClient`SELECT count(*) as c FROM public.audit_logs`;

    console.log('📊 Verification - Preserved Masters, Recipes & Trials:');
    console.log(`  + Customers: ${cust.c}`);
    console.log(`  + Weavers: ${weav.c}`);
    console.log(`  + Qualities: ${qual.c}`);
    console.log(`  + Colors: ${col.c}`);
    console.log(`  + Chemicals: ${chem.c}`);
    console.log(`  + Processes: ${proc.c}`);
    console.log(`  + Sub-Processes: ${subProc.c}`);
    console.log(`  + Machines: ${mach.c}`);
    console.log(`  + Lab Trials: ${trials.c}`);
    console.log(`  + Recipes: ${recipes.c} (steps: ${recipeSteps.c}, processes: ${recipeProcs.c})`);
    console.log(`  + Users & Roles: ${users.c} users, ${roles.c} roles`);
    console.log(`  + Master Audit Logs Retained: ${auditLogsRemaining.c}`);

    // 5. Verify cleared tables
    console.log('\n📊 Verification - Cleared Lot Data:');
    for (const table of LOTS_RELATED_TABLES) {
      const [res] = await queryClient.unsafe(`SELECT count(*) as c FROM public."${table}"`);
      console.log(`  - ${table}: ${res.c} rows`);
    }

    console.log('\n✨ Database is ready with fresh lot numbering for new testing!');
  } catch (err) {
    console.error('❌ Error while clearing lot data:', err);
    process.exit(1);
  } finally {
    await queryClient.end();
    process.exit(0);
  }
}

clearLotsData();
