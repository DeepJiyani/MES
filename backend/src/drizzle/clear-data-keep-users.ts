import postgres from 'postgres';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const databaseUrl = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/mill_master_mes';
const queryClient = postgres(databaseUrl);

const PRESERVED_TABLES = new Set([
  'users',
  'roles',
  'permissions',
  'role_permissions',
  'user_permissions',
  'employees',
  '__drizzle_migrations',
]);

async function clearDataKeepUsers() {
  console.log('🧹 Purging all business and operational data while preserving Users, Roles, and Employees...');

  try {
    // 1. Query all tables in public schema
    const tablesResult = await queryClient`
      SELECT tablename 
      FROM pg_tables 
      WHERE schemaname = 'public'
    `;

    const tablesToTruncate = tablesResult
      .map((r) => r.tablename)
      .filter((name) => !PRESERVED_TABLES.has(name));

    console.log(`Found ${tablesToTruncate.length} tables to truncate:`);
    for (const t of tablesToTruncate) {
      console.log(`  - ${t}`);
    }

    if (tablesToTruncate.length > 0) {
      const truncateSql = `TRUNCATE TABLE ${tablesToTruncate.map((t) => `public."${t}"`).join(', ')} CASCADE;`;
      await queryClient.unsafe(truncateSql);
      console.log('✅ Successfully truncated all operational & master tables with CASCADE.');
    }

    // 2. Restart all sequence generators (e.g. lot_id_seq, program_id_seq, etc.)
    console.log('Resetting all sequence counters to 1...');
    await queryClient.unsafe(`
      DO $$
      DECLARE
        seq RECORD;
      BEGIN
        FOR seq IN (
          SELECT sequence_name 
          FROM information_schema.sequences 
          WHERE sequence_schema = 'public'
        ) LOOP
          EXECUTE 'ALTER SEQUENCE public.' || quote_ident(seq.sequence_name) || ' RESTART WITH 1';
        END LOOP;
      END $$;
    `);
    console.log('✅ All sequence counters restarted at 1.');

    // 2b. Re-seed default fabric types
    try {
      const defaultFabricTypes = ['Polyester', 'Cotton', 'Viscose', 'Nylon', 'Silk', 'Blend', 'Acrylic'];
      for (const ft of defaultFabricTypes) {
        await queryClient`
          INSERT INTO fabric_types (type_name)
          VALUES (${ft})
          ON CONFLICT (type_name) DO NOTHING;
        `;
      }
      console.log('✅ Re-seeded default fabric types.');
    } catch {
      // ignore if table does not exist
    }

    // 3. Verify preserved users and roles
    const usersCount = await queryClient`SELECT count(*) as count FROM public.users`;
    const rolesCount = await queryClient`SELECT count(*) as count FROM public.roles`;
    const employeesCount = await queryClient`SELECT count(*) as count FROM public.employees`;

    console.log('\n📊 Preserved Security & User Data:');
    console.log(`  + Users count: ${usersCount[0].count}`);
    console.log(`  + Roles count: ${rolesCount[0].count}`);
    console.log(`  + Employees count: ${employeesCount[0].count}`);
    console.log('\n✨ Database is clean and ready for fresh end-to-end testing from scratch!');
  } catch (err) {
    console.error('❌ Error while clearing database:', err);
    process.exit(1);
  } finally {
    await queryClient.end();
    process.exit(0);
  }
}

clearDataKeepUsers();
