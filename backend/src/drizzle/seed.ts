import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { eq, and } from 'drizzle-orm';
import * as securitySchema from './schema/security.schema';
import * as hrSchema from './schema/hr.schema';
import * as argon2 from 'argon2';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const databaseUrl = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/mill_master_mes';
const queryClient = postgres(databaseUrl);
const db = drizzle(queryClient, {
  schema: {
    ...securitySchema,
    ...hrSchema,
  },
});

const BASELINE_ROLES = [
  { code: 'MILL_MASTER', name: 'Mill Master (Owner)', description: 'Full control; approve recipes; override quarantines; manage settings; view/operate all areas.' },
  { code: 'GATE_CLERK', name: 'Gate Clerk / Inwarding', description: 'Create/read inward records and masters as permitted; capture material transfers and samples.' },
  { code: 'LAB_ASSISTANT', name: 'Lab Assistant', description: 'Create/edit lab trials; define process, color density, chemical and temperature requirements.' },
  { code: 'PRODUCTION_PLANNER', name: 'Production Planner', description: 'View operational data; full access to visual Kanban scheduling; allocate programs to machines.' },
  { code: 'MACHINE_OPERATOR', name: 'Machine Operator', description: 'View assigned execution; start/complete steps; record parameters; request chemicals.' },
  { code: 'DISPATCH_BILLING', name: 'Dispatch / Billing Clerk', description: 'Final outward, billing and commercial margin workflow.' },
  { code: 'HR_ADMIN', name: 'HR / Payroll Admin', description: 'Employee records, attendance, payroll and HR reporting.' },
];

const BASELINE_PERMISSIONS = [
  { code: 'masters:read', module: 'masters', action: 'read', description: 'Read master data records' },
  { code: 'masters:create', module: 'masters', action: 'create', description: 'Create master data records' },
  { code: 'masters:update', module: 'masters', action: 'update', description: 'Update master data records' },
  { code: 'masters:delete', module: 'masters', action: 'delete', description: 'Deactivate master data records' },
  { code: 'inwarding:read', module: 'inwarding', action: 'read', description: 'Read inwarding records' },
  { code: 'inwarding:create', module: 'inwarding', action: 'create', description: 'Create inwarding records' },
  { code: 'lab:read', module: 'lab', action: 'read', description: 'Read lab trials and recipes' },
  { code: 'lab:create', module: 'lab', action: 'create', description: 'Create lab trials' },
  { code: 'lab:approve', module: 'lab', action: 'approve', description: 'Approve lab trials into recipes' },
  { code: 'kanban:read', module: 'kanban', action: 'read', description: 'View Kanban board' },
  { code: 'kanban:manage', module: 'kanban', action: 'manage', description: 'Manage Kanban machine allocations' },
  { code: 'execution:read', module: 'execution', action: 'read', description: 'View execution steps' },
  { code: 'execution:execute', module: 'execution', action: 'execute', description: 'Start/complete step execution' },
  { code: 'billing:read', module: 'billing', action: 'read', description: 'View outward bills' },
  { code: 'billing:create', module: 'billing', action: 'create', description: 'Create outward bills' },
  { code: 'hr:read', module: 'hr', action: 'read', description: 'View HR records' },
  { code: 'hr:manage', module: 'hr', action: 'manage', description: 'Manage HR and payroll' },
  { code: 'users:manage', module: 'users', action: 'manage', description: 'Manage user accounts and roles' },
  { code: 'qc:create', module: 'qc', action: 'create', description: 'Record QC inspection result' },
  { code: 'qc:release', module: 'qc', action: 'release', description: 'Release a QC hold (MILL_MASTER only)' },
  { code: 'rework:create', module: 'rework', action: 'create', description: 'Create a rework request' },
  { code: 'rework:approve', module: 'rework', action: 'approve', description: 'Approve/reject rework (MILL_MASTER only)' },
  { code: 'breakdowns:create', module: 'breakdowns', action: 'create', description: 'Report a machine breakdown' },
  { code: 'breakdowns:manage', module: 'breakdowns', action: 'manage', description: 'Reroute and resolve breakdowns' },
  { code: 'chemicals:request', module: 'chemicals', action: 'request', description: 'Create a chemical requisition' },
  { code: 'chemicals:fulfill', module: 'chemicals', action: 'fulfill', description: 'Issue/fulfill a chemical requisition' },
];

const ROLE_PERMISSIONS_MAP: Record<string, string[]> = {
  MILL_MASTER: [
    'masters:read', 'masters:create', 'masters:update', 'masters:delete',
    'inwarding:read', 'inwarding:create',
    'lab:read', 'lab:create', 'lab:approve',
    'kanban:read', 'kanban:manage',
    'execution:read', 'execution:execute',
    'billing:read', 'billing:create',
    'hr:read', 'hr:manage',
    'users:manage',
    'qc:create', 'qc:release', 'rework:create', 'rework:approve',
    'breakdowns:create', 'breakdowns:manage', 'chemicals:request', 'chemicals:fulfill',
  ],
  GATE_CLERK: ['masters:read', 'masters:create', 'inwarding:read', 'inwarding:create', 'lab:read', 'billing:read', 'chemicals:fulfill'],
  LAB_ASSISTANT: ['masters:read', 'lab:read', 'lab:create', 'kanban:read', 'execution:read', 'rework:create'],
  PRODUCTION_PLANNER: ['masters:read', 'lab:read', 'kanban:read', 'kanban:manage', 'execution:read', 'billing:read', 'qc:create', 'rework:create', 'breakdowns:manage'],
  MACHINE_OPERATOR: ['lab:read', 'execution:read', 'execution:execute', 'breakdowns:create', 'chemicals:request'],
  DISPATCH_BILLING: ['masters:read', 'execution:read', 'billing:read', 'billing:create'],
  HR_ADMIN: ['masters:read', 'billing:read', 'hr:read', 'hr:manage'],
};

async function seed() {
  console.log('🌱 Starting database seed/bootstrap process...');

  try {
    // 1. Seed Roles
    console.log('Seeding baseline roles...');
    const roleMap: Record<string, string> = {};
    for (const r of BASELINE_ROLES) {
      const existing = await db.select().from(securitySchema.roles).where(eq(securitySchema.roles.code, r.code));
      if (existing.length === 0) {
        const inserted = await db.insert(securitySchema.roles).values(r).returning();
        roleMap[r.code] = inserted[0].id;
        console.log(`  + Created role: ${r.code}`);
      } else {
        roleMap[r.code] = existing[0].id;
        console.log(`  = Role already exists: ${r.code}`);
      }
    }

    // 2. Seed Permissions
    console.log('Seeding baseline permissions...');
    const permMap: Record<string, string> = {};
    for (const p of BASELINE_PERMISSIONS) {
      const existing = await db.select().from(securitySchema.permissions).where(eq(securitySchema.permissions.code, p.code));
      if (existing.length === 0) {
        const inserted = await db.insert(securitySchema.permissions).values(p).returning();
        permMap[p.code] = inserted[0].id;
        console.log(`  + Created permission: ${p.code}`);
      } else {
        permMap[p.code] = existing[0].id;
        console.log(`  = Permission already exists: ${p.code}`);
      }
    }

    // 3. Seed Role-Permissions Mapping
    console.log('Seeding role-permission mappings...');
    for (const [roleCode, permCodes] of Object.entries(ROLE_PERMISSIONS_MAP)) {
      const roleId = roleMap[roleCode];
      if (!roleId) continue;
      for (const permCode of permCodes) {
        const permId = permMap[permCode];
        if (!permId) continue;
        const existing = await db.select().from(securitySchema.role_permissions).where(
          and(
            eq(securitySchema.role_permissions.role_id, roleId),
            eq(securitySchema.role_permissions.permission_id, permId)
          )
        );
        if (existing.length === 0) {
          await db.insert(securitySchema.role_permissions).values({ role_id: roleId, permission_id: permId });
        }
      }
    }
    console.log('  + Role-permission mappings updated.');

    // 4. Seed Initial Development User
    const adminUsername = process.env.INITIAL_ADMIN_USERNAME || 'Deep';
    const adminPassword = process.env.INITIAL_ADMIN_PASSWORD || '2510';
    console.log(`Checking initial development user account (${adminUsername})...`);

    const existingAdminUser = await db.select().from(securitySchema.users).where(eq(securitySchema.users.username, adminUsername));
    if (existingAdminUser.length === 0) {
      const millMasterRoleId = roleMap['MILL_MASTER'];
      if (!millMasterRoleId) {
        throw new Error('MILL_MASTER role missing, cannot create initial admin');
      }

      // Check/create employee
      let employeeId: string;
      const existingEmp = await db.select().from(hrSchema.employees).where(eq(hrSchema.employees.employee_code, 'EMP-001'));
      if (existingEmp.length === 0) {
        const newEmp = await db.insert(hrSchema.employees).values({
          employee_code: 'EMP-001',
          full_name: 'Deep (Mill Master Admin)',
          role_id: millMasterRoleId,
          monthly_base_salary: '100000.00',
          status: 'ACTIVE',
        }).returning();
        employeeId = newEmp[0].id;
        console.log('  + Created initial employee record (EMP-001)');
      } else {
        employeeId = existingEmp[0].id;
      }

      // Hash password using Argon2id
      const password_hash = await argon2.hash(adminPassword);

      await db.insert(securitySchema.users).values({
        username: adminUsername,
        password_hash,
        employee_id: employeeId,
        is_active: true,
      });

      console.log(`  + Created initial MILL_MASTER account for user "${adminUsername}" with Argon2id hash.`);
    } else {
      console.log(`  = User account "${adminUsername}" already exists. No changes made.`);
    }

    console.log('✅ Seed/bootstrap process completed successfully!');
  } catch (err) {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  } finally {
    await queryClient.end();
    process.exit(0);
  }
}

seed();
