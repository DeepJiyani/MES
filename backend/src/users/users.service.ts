import { Injectable, NotFoundException, ConflictException, ForbiddenException, Inject, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as securitySchema from '../drizzle/schema/security.schema';
import * as hrSchema from '../drizzle/schema/hr.schema';
import { eq, ne, and, sql, inArray, desc } from 'drizzle-orm';
import * as argon2 from 'argon2';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { AuditService } from '../audit/audit.service';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

type Schema = typeof securitySchema & typeof hrSchema;

export const SYSTEM_PERMISSIONS = [
  // 1. Customers
  { code: 'customers:read', module: 'Customers', action: 'View', description: 'View customers list and details' },
  { code: 'customers:create', module: 'Customers', action: 'Create', description: 'Create new customer records' },
  { code: 'customers:update', module: 'Customers', action: 'Edit', description: 'Edit existing customer details' },
  { code: 'customers:delete', module: 'Customers', action: 'Delete', description: 'Deactivate customer records' },

  // 2. Weavers
  { code: 'weavers:read', module: 'Weavers', action: 'View', description: 'View weavers list and details' },
  { code: 'weavers:create', module: 'Weavers', action: 'Create', description: 'Create new weaver records' },
  { code: 'weavers:update', module: 'Weavers', action: 'Edit', description: 'Edit existing weaver details' },
  { code: 'weavers:delete', module: 'Weavers', action: 'Delete', description: 'Deactivate weaver records' },

  // 3. Fabric Qualities
  { code: 'qualities:read', module: 'Fabric Qualities', action: 'View', description: 'View fabric quality masters' },
  { code: 'qualities:create', module: 'Fabric Qualities', action: 'Create', description: 'Create new fabric qualities' },
  { code: 'qualities:update', module: 'Fabric Qualities', action: 'Edit', description: 'Edit existing fabric qualities' },
  { code: 'qualities:delete', module: 'Fabric Qualities', action: 'Delete', description: 'Deactivate fabric qualities' },

  // 4. Colors
  { code: 'colors:read', module: 'Colors', action: 'View', description: 'View color masters and swatches' },
  { code: 'colors:create', module: 'Colors', action: 'Create', description: 'Create new color codes' },
  { code: 'colors:update', module: 'Colors', action: 'Edit', description: 'Edit existing color records' },
  { code: 'colors:delete', module: 'Colors', action: 'Delete', description: 'Deactivate color codes' },

  // 5. Machines
  { code: 'machines:read', module: 'Machines', action: 'View', description: 'View machine list and states' },
  { code: 'machines:create', module: 'Machines', action: 'Create', description: 'Register new machines' },
  { code: 'machines:update', module: 'Machines', action: 'Edit', description: 'Update machine configuration' },
  { code: 'machines:delete', module: 'Machines', action: 'Delete', description: 'Decommission machines' },

  // 6. Chemicals
  { code: 'chemicals:read', module: 'Chemicals', action: 'View', description: 'View chemicals and master units' },
  { code: 'chemicals:create', module: 'Chemicals', action: 'Create', description: 'Create new chemical items' },
  { code: 'chemicals:update', module: 'Chemicals', action: 'Edit', description: 'Edit chemical master records' },
  { code: 'chemicals:delete', module: 'Chemicals', action: 'Delete', description: 'Deactivate chemical items' },

  // 7. Processes
  { code: 'processes:read', module: 'Processes', action: 'View', description: 'View process definitions' },
  { code: 'processes:create', module: 'Processes', action: 'Create', description: 'Create new manufacturing processes' },
  { code: 'processes:update', module: 'Processes', action: 'Edit', description: 'Edit manufacturing process steps' },
  { code: 'processes:delete', module: 'Processes', action: 'Delete', description: 'Deactivate process definitions' },

  // 8. Inward Lots
  { code: 'inward:read', module: 'Inward Lots', action: 'View', description: 'View inward lots, rolls and pieces' },
  { code: 'inward:create', module: 'Inward Lots', action: 'Create', description: 'Create new inward lot entries' },
  { code: 'inward:update', module: 'Inward Lots', action: 'Edit', description: 'Edit inward lots and piece details' },
  { code: 'inward:delete', module: 'Inward Lots', action: 'Delete', description: 'Delete inward lots or pieces' },
  { code: 'inward:shade_split', module: 'Inward Lots', action: 'Shade Split', description: 'Perform shade splitting on rolls' },

  // 9. Chemical Store
  { code: 'store:read', module: 'Chemical Store', action: 'View', description: 'View chemical inventory and requisitions' },
  { code: 'store:request', module: 'Chemical Store', action: 'Request', description: 'Create chemical requisition requests' },
  { code: 'store:fulfill', module: 'Chemical Store', action: 'Fulfill', description: 'Issue and dispense requested chemicals' },

  // 10. Lab Trials
  { code: 'lab:read', module: 'Lab Trials', action: 'View', description: 'View lab process trials' },
  { code: 'lab:create', module: 'Lab Trials', action: 'Create', description: 'Create new lab process trials' },
  { code: 'lab:update', module: 'Lab Trials', action: 'Edit', description: 'Edit lab trial step recipes' },
  { code: 'lab:submit', module: 'Lab Trials', action: 'Submit', description: 'Submit trial for approval' },
  { code: 'lab:approve', module: 'Lab Trials', action: 'Approve', description: 'Approve trial into master recipe' },
  { code: 'lab:delete', module: 'Lab Trials', action: 'Delete', description: 'Delete unapproved lab trials' },

  // 11. Master Recipes
  { code: 'recipes:read', module: 'Master Recipes', action: 'View', description: 'View approved master recipes' },
  { code: 'recipes:create', module: 'Master Recipes', action: 'Create / Duplicate', description: 'Create or duplicate recipes' },
  { code: 'recipes:update', module: 'Master Recipes', action: 'Edit', description: 'Update recipe parameters and status' },
  { code: 'recipes:delete', module: 'Master Recipes', action: 'Delete', description: 'Deactivate master recipes' },

  // 12. Quality Control (QC)
  { code: 'qc:read', module: 'Quality Control', action: 'View', description: 'View QC inspection records' },
  { code: 'qc:create', module: 'Quality Control', action: 'Perform QC', description: 'Record inspection and defect points' },
  { code: 'qc:release', module: 'Quality Control', action: 'Release Hold', description: 'Release quality hold / quarantine' },

  // 13. Programs
  { code: 'programs:read', module: 'Programs', action: 'View', description: 'View production programs' },
  { code: 'programs:create', module: 'Programs', action: 'Create', description: 'Generate production programs from shade splits' },
  { code: 'programs:update', module: 'Programs', action: 'Edit', description: 'Update program settings and roll allocations' },
  { code: 'programs:delete', module: 'Programs', action: 'Delete', description: 'Delete draft or unstarted programs' },
  { code: 'programs:history', module: 'Programs', action: 'View History', description: 'Inspect full execution audit timeline' },

  // 14. Planning / Kanban
  { code: 'planning:read', module: 'Planning / Kanban', action: 'View', description: 'View visual Kanban schedule board' },
  { code: 'planning:allocate', module: 'Planning / Kanban', action: 'Allocate Machine', description: 'Allocate/deallocate programs to machines' },
  { code: 'planning:reroute', module: 'Planning / Kanban', action: 'Reroute', description: 'Reroute steps during breakdown or conflict' },

  // 15. Execution Workstation
  { code: 'execution:read', module: 'Execution Workstation', action: 'View', description: 'View assigned machine workstation' },
  { code: 'execution:start', module: 'Execution Workstation', action: 'Start Process', description: 'Start process step execution on machine' },
  { code: 'execution:complete', module: 'Execution Workstation', action: 'Complete Process', description: 'Complete step and record parameters' },

  // 16. Breakdowns & Maintenance
  { code: 'breakdowns:read', module: 'Breakdowns', action: 'View', description: 'View breakdown logs and maintenance alerts' },
  { code: 'breakdowns:create', module: 'Breakdowns', action: 'Report Breakdown', description: 'Flag a machine as broken down' },
  { code: 'breakdowns:manage', module: 'Breakdowns', action: 'Resolve & Reroute', description: 'Resolve breakdown and reroute workload' },

  // 17. Dispatch & Billing
  { code: 'outward:read', module: 'Dispatch & Billing', action: 'View', description: 'View outward gate passes and bills' },
  { code: 'outward:create', module: 'Dispatch & Billing', action: 'Create Outward', description: 'Generate outward dispatch and invoices' },
  { code: 'outward:update', module: 'Dispatch & Billing', action: 'Edit', description: 'Update outward records' },

  // 18. HR & Payroll
  { code: 'hr:read', module: 'HR & Payroll', action: 'View HR', description: 'View employee profiles and attendance' },
  { code: 'hr:manage', module: 'HR & Payroll', action: 'Manage HR', description: 'Manage employee shifts, attendance and records' },
  { code: 'payroll:read', module: 'HR & Payroll', action: 'View Payroll', description: 'View payroll calculation records' },
  { code: 'payroll:manage', module: 'HR & Payroll', action: 'Process Payroll', description: 'Calculate and finalize monthly payroll' },

  // 19. Administration
  { code: 'users:read', module: 'Administration', action: 'View Users', description: 'View user accounts and role assignments' },
  { code: 'users:manage', module: 'Administration', action: 'Manage Users', description: 'Create/edit users and customize permissions' },

  // 20. Reports
  { code: 'reports:read', module: 'Reports', action: 'View Reports', description: 'Access operational, production and financial reports' },
];

export const BASELINE_ROLE_PERMISSIONS: Record<string, string[]> = {
  MILL_MASTER: [
    'customers:read', 'customers:create', 'customers:update', 'customers:delete',
    'weavers:read', 'weavers:create', 'weavers:update', 'weavers:delete',
    'qualities:read', 'qualities:create', 'qualities:update', 'qualities:delete',
    'colors:read', 'colors:create', 'colors:update', 'colors:delete',
    'machines:read', 'machines:create', 'machines:update', 'machines:delete',
    'chemicals:read', 'chemicals:create', 'chemicals:update', 'chemicals:delete',
    'processes:read', 'processes:create', 'processes:update', 'processes:delete',
    'inward:read', 'inward:create', 'inward:update', 'inward:delete', 'inward:shade_split',
    'store:read', 'store:request', 'store:fulfill',
    'lab:read', 'lab:create', 'lab:update', 'lab:submit', 'lab:approve', 'lab:delete',
    'recipes:read', 'recipes:create', 'recipes:update', 'recipes:delete',
    'qc:read', 'qc:create', 'qc:release',
    'programs:read', 'programs:create', 'programs:update', 'programs:delete', 'programs:history',
    'planning:read', 'planning:allocate', 'planning:reroute',
    'execution:read', 'execution:start', 'execution:complete',
    'breakdowns:read', 'breakdowns:create', 'breakdowns:manage',
    'outward:read', 'outward:create', 'outward:update',
    'hr:read', 'hr:manage', 'payroll:read', 'payroll:manage',
    'users:read', 'users:manage', 'reports:read',
    // legacy codes
    'masters:read', 'masters:create', 'masters:update', 'masters:delete',
    'inwarding:read', 'inwarding:create', 'kanban:read', 'kanban:manage',
    'execution:execute', 'billing:read', 'billing:create', 'rework:create', 'rework:approve',
    'chemicals:request', 'chemicals:fulfill',
  ],
  GATE_CLERK: [
    'customers:read', 'customers:create', 'customers:update',
    'weavers:read', 'weavers:create', 'weavers:update',
    'qualities:read', 'colors:read', 'machines:read', 'chemicals:read', 'processes:read',
    'inward:read', 'inward:create', 'inward:update', 'inward:shade_split',
    'store:read', 'store:fulfill',
    'outward:read', 'outward:create',
    'programs:read',
    // legacy codes
    'masters:read', 'masters:create', 'inwarding:read', 'inwarding:create', 'billing:read', 'chemicals:fulfill',
  ],
  LAB_ASSISTANT: [
    'lab:read', 'lab:create', 'lab:update', 'lab:submit',
    'recipes:read', 'recipes:create',
    'qualities:read', 'colors:read', 'chemicals:read', 'processes:read', 'machines:read',
    'inward:read', 'programs:read', 'planning:read', 'execution:read', 'qc:read',
    'store:read', 'store:request',
    // legacy codes
    'masters:read', 'lab:read', 'lab:create', 'kanban:read', 'execution:read', 'rework:create',
  ],
  PRODUCTION_PLANNER: [
    'programs:read', 'programs:create', 'programs:update', 'programs:history',
    'planning:read', 'planning:allocate', 'planning:reroute',
    'machines:read', 'machines:create', 'machines:update',
    'inward:read', 'inward:shade_split',
    'lab:read', 'recipes:read', 'qc:read', 'qc:create',
    'breakdowns:read', 'breakdowns:manage',
    'customers:read', 'weavers:read', 'qualities:read', 'colors:read', 'chemicals:read', 'processes:read',
    'execution:read', 'store:read', 'store:request', 'outward:read',
    // legacy codes
    'masters:read', 'lab:read', 'kanban:read', 'kanban:manage', 'execution:read', 'billing:read', 'qc:create', 'rework:create', 'breakdowns:manage',
  ],
  MACHINE_OPERATOR: [
    'execution:read', 'execution:start', 'execution:complete',
    'recipes:read', 'programs:read', 'planning:read',
    'breakdowns:read', 'breakdowns:create',
    'store:read', 'store:request', 'qc:read',
    // legacy codes
    'lab:read', 'execution:read', 'execution:execute', 'breakdowns:create', 'chemicals:request',
  ],
  DISPATCH_BILLING: [
    'outward:read', 'outward:create', 'outward:update',
    'inward:read', 'programs:read', 'execution:read', 'qc:read',
    'customers:read', 'qualities:read', 'colors:read', 'reports:read',
    // legacy codes
    'masters:read', 'execution:read', 'billing:read', 'billing:create',
  ],
  HR_ADMIN: [
    'hr:read', 'hr:manage',
    'payroll:read', 'payroll:manage',
    'customers:read', 'weavers:read', 'outward:read',
    // legacy codes
    'masters:read', 'billing:read', 'hr:read', 'hr:manage',
  ],
};

@Injectable()
export class UsersService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS user_permissions (
          user_id uuid REFERENCES users(id) ON DELETE CASCADE,
          permission_id uuid REFERENCES permissions(id) ON DELETE CASCADE,
          PRIMARY KEY (user_id, permission_id)
        );
      `);

      // Seed/Sync baseline permissions
      for (const p of SYSTEM_PERMISSIONS) {
        await this.db.execute(sql`
          INSERT INTO permissions (code, module, action, description)
          VALUES (${p.code}, ${p.module}, ${p.action}, ${p.description})
          ON CONFLICT (code) DO UPDATE SET
            module = EXCLUDED.module,
            action = EXCLUDED.action,
            description = EXCLUDED.description;
        `);
      }

      // Sync role_permissions
      const allRoles = await this.db.select().from(securitySchema.roles);
      const allPerms = await this.db.select().from(securitySchema.permissions);

      const permCodeToId = new Map(allPerms.map((p) => [p.code, p.id]));

      for (const r of allRoles) {
        const defaultCodes = BASELINE_ROLE_PERMISSIONS[r.code] || [];
        for (const code of defaultCodes) {
          const permId = permCodeToId.get(code);
          if (permId) {
            await this.db.execute(sql`
              INSERT INTO role_permissions (role_id, permission_id)
              VALUES (${r.id}::uuid, ${permId}::uuid)
              ON CONFLICT (role_id, permission_id) DO NOTHING;
            `);
          }
        }
      }
    } catch (err) {
      console.error('Failed to initialize user_permissions / permissions catalog:', err);
    }
  }

  async getAllPermissions() {
    return this.db
      .select()
      .from(securitySchema.permissions)
      .orderBy(securitySchema.permissions.module, securitySchema.permissions.action);
  }

  async getRoles() {
    const rolesList = await this.db.select().from(securitySchema.roles).where(eq(securitySchema.roles.is_active, true));

    // Attach default permissions for each role
    const rolesWithPerms = await Promise.all(
      rolesList.map(async (role) => {
        const rp = await this.db
          .select({
            permission_id: securitySchema.role_permissions.permission_id,
            code: securitySchema.permissions.code,
          })
          .from(securitySchema.role_permissions)
          .leftJoin(securitySchema.permissions, eq(securitySchema.role_permissions.permission_id, securitySchema.permissions.id))
          .where(eq(securitySchema.role_permissions.role_id, role.id));

        return {
          ...role,
          default_permission_ids: rp.map((item) => item.permission_id).filter(Boolean),
          default_permission_codes: rp.map((item) => item.code).filter(Boolean),
        };
      })
    );

    return rolesWithPerms;
  }

  async getUserEffectivePermissions(userId: string): Promise<string[]> {
    try {
      const userRecords = await this.db
        .select({
          roleCode: securitySchema.roles.code,
          roleId: securitySchema.roles.id,
        })
        .from(securitySchema.users)
        .leftJoin(hrSchema.employees, eq(securitySchema.users.employee_id, hrSchema.employees.id))
        .leftJoin(securitySchema.roles, eq(hrSchema.employees.role_id, securitySchema.roles.id))
        .where(eq(securitySchema.users.id, userId));

      if (!userRecords.length) return [];
      const user = userRecords[0];

      // MILL_MASTER has all permissions
      if (user.roleCode === 'MILL_MASTER') {
        const allPerms = await this.getAllPermissions();
        return Array.from(new Set(allPerms.map((p) => p.code)));
      }

      // Check if user has explicitly saved customized user_permissions
      const userPerms = await this.db
        .select({
          code: securitySchema.permissions.code,
        })
        .from(securitySchema.user_permissions)
        .innerJoin(securitySchema.permissions, eq(securitySchema.user_permissions.permission_id, securitySchema.permissions.id))
        .where(eq(securitySchema.user_permissions.user_id, userId));

      if (userPerms.length > 0) {
        return userPerms.map((p) => p.code);
      }

      // Fallback for legacy users without custom user_permissions: return role defaults
      if (user.roleId) {
        const rolePerms = await this.db
          .select({
            code: securitySchema.permissions.code,
          })
          .from(securitySchema.role_permissions)
          .innerJoin(securitySchema.permissions, eq(securitySchema.role_permissions.permission_id, securitySchema.permissions.id))
          .where(eq(securitySchema.role_permissions.role_id, user.roleId));

        return rolePerms.map((p) => p.code);
      }

      return [];
    } catch {
      return [];
    }
  }

  async findAll(query?: PaginationQueryDto) {
    if (query?.all === 'true' || query?.all === true) {
      return this.db.select({
        id: securitySchema.users.id,
        username: securitySchema.users.username,
        email: securitySchema.users.email,
        phone: securitySchema.users.phone,
        is_active: securitySchema.users.is_active,
        employee_id: securitySchema.users.employee_id,
        role: securitySchema.roles.code,
        role_id: securitySchema.roles.id,
      })
      .from(securitySchema.users)
      .leftJoin(hrSchema.employees, eq(securitySchema.users.employee_id, hrSchema.employees.id))
      .leftJoin(securitySchema.roles, eq(hrSchema.employees.role_id, securitySchema.roles.id))
      .orderBy(securitySchema.users.username);
    }

    const { page, pageSize, offset } = getPaginationParams(query);
    const conditions: any[] = [];

    if (query?.status === 'ACTIVE') {
      conditions.push(eq(securitySchema.users.is_active, true));
    } else if (query?.status === 'INACTIVE' || query?.status === 'DEACTIVATED') {
      conditions.push(eq(securitySchema.users.is_active, false));
    }

    if (query?.search && query.search.trim()) {
      const s = `%${query.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(${securitySchema.users.username}) LIKE ${s} OR
          LOWER(COALESCE(${securitySchema.users.email}, '')) LIKE ${s} OR
          LOWER(COALESCE(${securitySchema.users.phone}, '')) LIKE ${s} OR
          LOWER(COALESCE(${securitySchema.roles.code}, '')) LIKE ${s}
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(securitySchema.users)
      .leftJoin(hrSchema.employees, eq(securitySchema.users.employee_id, hrSchema.employees.id))
      .leftJoin(securitySchema.roles, eq(hrSchema.employees.role_id, securitySchema.roles.id))
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select({
        id: securitySchema.users.id,
        username: securitySchema.users.username,
        email: securitySchema.users.email,
        phone: securitySchema.users.phone,
        is_active: securitySchema.users.is_active,
        employee_id: securitySchema.users.employee_id,
        role: securitySchema.roles.code,
        role_id: securitySchema.roles.id,
      })
      .from(securitySchema.users)
      .leftJoin(hrSchema.employees, eq(securitySchema.users.employee_id, hrSchema.employees.id))
      .leftJoin(securitySchema.roles, eq(hrSchema.employees.role_id, securitySchema.roles.id))
      .where(whereClause)
      .orderBy(desc(securitySchema.users.created_at), desc(securitySchema.users.id))
      .limit(pageSize)
      .offset(offset);

    return buildPaginatedResult(rows, total, page, pageSize);
  }

  async findOne(id: string) {
    const userRecords = await this.db.select({
      id: securitySchema.users.id,
      username: securitySchema.users.username,
      email: securitySchema.users.email,
      phone: securitySchema.users.phone,
      is_active: securitySchema.users.is_active,
      employee_id: securitySchema.users.employee_id,
      role: securitySchema.roles.code,
      role_id: securitySchema.roles.id,
    })
    .from(securitySchema.users)
    .leftJoin(hrSchema.employees, eq(securitySchema.users.employee_id, hrSchema.employees.id))
    .leftJoin(securitySchema.roles, eq(hrSchema.employees.role_id, securitySchema.roles.id))
    .where(eq(securitySchema.users.id, id));

    if (!userRecords.length) {
      throw new NotFoundException('User not found');
    }

    const user = userRecords[0];

    // Fetch user's saved customized permissions
    const userPermRecords = await this.db
      .select({
        permission_id: securitySchema.user_permissions.permission_id,
        code: securitySchema.permissions.code,
      })
      .from(securitySchema.user_permissions)
      .innerJoin(securitySchema.permissions, eq(securitySchema.user_permissions.permission_id, securitySchema.permissions.id))
      .where(eq(securitySchema.user_permissions.user_id, id));

    // Fetch role's default permissions
    let rolePermRecords: { permission_id: string; code: string }[] = [];
    if (user.role_id) {
      rolePermRecords = await this.db
        .select({
          permission_id: securitySchema.role_permissions.permission_id,
          code: securitySchema.permissions.code,
        })
        .from(securitySchema.role_permissions)
        .innerJoin(securitySchema.permissions, eq(securitySchema.role_permissions.permission_id, securitySchema.permissions.id))
        .where(eq(securitySchema.role_permissions.role_id, user.role_id));
    }

    const hasCustomized = userPermRecords.length > 0;
    const permission_ids = hasCustomized
      ? userPermRecords.map((p) => p.permission_id)
      : rolePermRecords.map((p) => p.permission_id);

    const effective_permissions = await this.getUserEffectivePermissions(id);

    return {
      ...user,
      permission_ids,
      role_permission_ids: rolePermRecords.map((p) => p.permission_id),
      effective_permissions,
      has_custom_permissions: hasCustomized,
    };
  }

  async create(dto: CreateUserDto, actingUserId?: string) {
    const existingUser = await this.db.select().from(securitySchema.users).where(eq(securitySchema.users.username, dto.username));
    if (existingUser.length > 0) {
      throw new ConflictException('Username already exists');
    }

    const password_hash = await argon2.hash(dto.password);

    const newUser = await this.db.transaction(async (tx) => {
      let targetEmployeeId = dto.employee_id;

      if (!targetEmployeeId) {
        const empSeq = await tx.execute(sql`CREATE SEQUENCE IF NOT EXISTS employee_code_seq START WITH 1 INCREMENT BY 1; SELECT 'EMP-' || lpad(nextval('employee_code_seq')::text, 6, '0') as code`);
        const empCode = (empSeq[0] as any).code;

        const newEmp = await tx.insert(hrSchema.employees).values({
          employee_code: empCode,
          full_name: dto.username,
          role_id: dto.role_id,
          monthly_base_salary: '0',
          status: 'ACTIVE',
        }).returning();

        targetEmployeeId = newEmp[0].id;
      } else if (dto.role_id) {
        await tx.update(hrSchema.employees)
          .set({ role_id: dto.role_id })
          .where(eq(hrSchema.employees.id, targetEmployeeId));
      }

      const insertedUsers = await tx.insert(securitySchema.users).values({
        username: dto.username,
        email: dto.email,
        phone: dto.phone,
        password_hash,
        employee_id: targetEmployeeId,
        is_active: dto.is_active ?? true,
      }).returning({
        id: securitySchema.users.id,
        username: securitySchema.users.username,
      });

      const createdUser = insertedUsers[0];

      // Save user permissions
      let permsToSave = dto.permission_ids;
      if (permsToSave === undefined && dto.role_id) {
        // If not explicitly provided, default to role's permissions
        const rPerms = await tx
          .select({ permission_id: securitySchema.role_permissions.permission_id })
          .from(securitySchema.role_permissions)
          .where(eq(securitySchema.role_permissions.role_id, dto.role_id));
        permsToSave = rPerms.map((rp) => rp.permission_id);
      }

      if (permsToSave && permsToSave.length > 0) {
        for (const pid of permsToSave) {
          await tx.execute(sql`
            INSERT INTO user_permissions (user_id, permission_id)
            VALUES (${createdUser.id}::uuid, ${pid}::uuid)
            ON CONFLICT DO NOTHING;
          `);
        }
      }

      return createdUser;
    });

    await this.auditService.log({
      userId: actingUserId,
      action: 'USER_CREATED',
      entityType: 'USER',
      entityId: newUser.id,
      newData: { username: dto.username, email: dto.email, is_active: dto.is_active, permission_count: dto.permission_ids?.length },
      result: 'SUCCESS',
    });

    return newUser;
  }

  async update(id: string, dto: UpdateUserDto, actingUserId?: string) {
    return await this.db.transaction(async (tx) => {
      const userRecords = await tx.select({
        id: securitySchema.users.id,
        username: securitySchema.users.username,
        email: securitySchema.users.email,
        phone: securitySchema.users.phone,
        is_active: securitySchema.users.is_active,
        employee_id: securitySchema.users.employee_id,
        role: securitySchema.roles.code,
        role_id: securitySchema.roles.id,
      })
      .from(securitySchema.users)
      .leftJoin(hrSchema.employees, eq(securitySchema.users.employee_id, hrSchema.employees.id))
      .leftJoin(securitySchema.roles, eq(hrSchema.employees.role_id, securitySchema.roles.id))
      .where(eq(securitySchema.users.id, id))
      .for('update');

      if (!userRecords.length) {
        throw new NotFoundException('User not found');
      }

      const currentUser = userRecords[0];

      let targetRoleCode = currentUser.role;
      if (dto.role_id && dto.role_id !== currentUser.role_id) {
        const roleRecords = await tx.select().from(securitySchema.roles).where(eq(securitySchema.roles.id, dto.role_id));
        if (roleRecords.length > 0) {
          targetRoleCode = roleRecords[0].code;
        }
      }

      const willBeActive = dto.is_active !== undefined ? dto.is_active : currentUser.is_active;

      if (currentUser.role === 'MILL_MASTER' && (!willBeActive || targetRoleCode !== 'MILL_MASTER')) {
        const activeMillMasters = await tx.select({ count: sql<number>`count(*)` })
          .from(securitySchema.users)
          .leftJoin(hrSchema.employees, eq(securitySchema.users.employee_id, hrSchema.employees.id))
          .leftJoin(securitySchema.roles, eq(hrSchema.employees.role_id, securitySchema.roles.id))
          .where(
            and(
              eq(securitySchema.roles.code, 'MILL_MASTER'),
              eq(securitySchema.users.is_active, true),
              ne(securitySchema.users.id, id)
            )
          )
          .for('update');

        const otherCount = Number(activeMillMasters[0]?.count || 0);
        if (otherCount === 0) {
          throw new ForbiddenException('Cannot deactivate or reassign the last active Mill Master');
        }
      }

      const userUpdateFields: any = {};
      if (dto.username !== undefined) userUpdateFields.username = dto.username;
      if (dto.email !== undefined) userUpdateFields.email = dto.email;
      if (dto.phone !== undefined) userUpdateFields.phone = dto.phone;
      if (dto.is_active !== undefined) userUpdateFields.is_active = dto.is_active;
      if (dto.password) {
        userUpdateFields.password_hash = await argon2.hash(dto.password);
      }

      let updatedUser = currentUser;
      if (Object.keys(userUpdateFields).length > 0) {
        userUpdateFields.updated_at = new Date();
        const res = await tx.update(securitySchema.users)
          .set(userUpdateFields)
          .where(eq(securitySchema.users.id, id))
          .returning({
            id: securitySchema.users.id,
            username: securitySchema.users.username,
          });
        updatedUser = { ...currentUser, ...res[0] };
      }

      if (dto.role_id && currentUser.employee_id) {
        await tx.update(hrSchema.employees)
          .set({ role_id: dto.role_id, updated_at: new Date() })
          .where(eq(hrSchema.employees.id, currentUser.employee_id));
      }

      // Synchronize customized permissions if provided
      if (dto.permission_ids !== undefined) {
        await tx.execute(sql`DELETE FROM user_permissions WHERE user_id = ${id}::uuid;`);
        if (dto.permission_ids.length > 0) {
          for (const pid of dto.permission_ids) {
            await tx.execute(sql`
              INSERT INTO user_permissions (user_id, permission_id)
              VALUES (${id}::uuid, ${pid}::uuid)
              ON CONFLICT DO NOTHING;
            `);
          }
        }
      }

      await this.auditService.log({
        userId: actingUserId,
        action: dto.is_active === false ? 'USER_DEACTIVATED' : 'USER_UPDATED',
        entityType: 'USER',
        entityId: id,
        oldData: { username: currentUser.username, role: currentUser.role, is_active: currentUser.is_active },
        newData: { username: dto.username || currentUser.username, role_id: dto.role_id, is_active: dto.is_active, permission_count: dto.permission_ids?.length },
        result: 'SUCCESS',
      });

      return updatedUser;
    });
  }

  async updateProfile(id: string, dto: UpdateProfileDto, actingUserId?: string) {
    const updateData: any = {};
    if (dto.email !== undefined) updateData.email = dto.email;
    if (dto.phone !== undefined) updateData.phone = dto.phone;
    if (dto.password) {
      updateData.password_hash = await argon2.hash(dto.password);
    }

    if (Object.keys(updateData).length === 0) return { message: 'No valid fields to update' };

    updateData.updated_at = new Date();

    const result = await this.db.update(securitySchema.users)
      .set(updateData)
      .where(eq(securitySchema.users.id, id))
      .returning({
        id: securitySchema.users.id,
        username: securitySchema.users.username,
      });

    await this.auditService.log({
      userId: actingUserId,
      action: 'PROFILE_UPDATED',
      entityType: 'USER',
      entityId: id,
      newData: { email: dto.email, phone: dto.phone },
      result: 'SUCCESS',
    });

    return result[0];
  }
}
