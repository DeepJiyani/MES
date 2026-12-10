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

import { SYSTEM_PERMISSIONS, BASELINE_ROLE_PERMISSIONS } from './permissions.catalog';
export { SYSTEM_PERMISSIONS, BASELINE_ROLE_PERMISSIONS };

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

      // 1. Deactivate removed roles
      await this.db.execute(sql`
        UPDATE roles
        SET is_active = false
        WHERE code IN ('HR_ADMIN', 'DISPATCH_BILLING');
      `);

      // 2. Remove obsolete role permissions for removed roles
      await this.db.execute(sql`
        DELETE FROM role_permissions
        WHERE role_id IN (
          SELECT id FROM roles WHERE code IN ('HR_ADMIN', 'DISPATCH_BILLING')
        );
      `);

      // 3. Remove obsolete permissions for removed modules (Chemical Store, HR & Payroll, QC, billing, etc.)
      await this.db.execute(sql`
        DELETE FROM permissions
        WHERE module IN ('Chemical Store', 'HR & Payroll', 'Quality Control', 'billing', 'Reports', 'rework', 'masters', 'inwarding', 'kanban', 'chemicals', 'execution')
           OR code IN ('chemicals:fulfill', 'chemicals:request', 'execution:execute', 'rework:create', 'rework:approve');
      `);

      // 4. Seed/Sync baseline permissions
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

      // 5. Sync role_permissions
      const allRoles = await this.db.select().from(securitySchema.roles).where(eq(securitySchema.roles.is_active, true));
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
    const EXCLUDED_MODULES = [
      'Chemical Store',
      'HR & Payroll',
      'Quality Control',
      'billing',
      'Reports',
      'rework',
      'masters',
      'inwarding',
      'kanban',
      'chemicals',
      'execution',
    ];

    const perms = await this.db
      .select()
      .from(securitySchema.permissions)
      .orderBy(securitySchema.permissions.module, securitySchema.permissions.action);

    return perms.filter((p) => !EXCLUDED_MODULES.map((m) => m.toLowerCase()).includes((p.module || '').toLowerCase()));
  }

  async getRoles() {
    const rolesList = (await this.db.select().from(securitySchema.roles).where(eq(securitySchema.roles.is_active, true)))
      .filter((r) => !['HR_ADMIN', 'DISPATCH_BILLING'].includes(r.code));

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
        await tx.execute(sql`CREATE SEQUENCE IF NOT EXISTS employee_code_seq START WITH 1 INCREMENT BY 1`);
        let empCode: string | undefined;

        for (let attempt = 0; attempt < 5; attempt++) {
          const empSeq = await tx.execute(sql`SELECT 'EMP-' || lpad(nextval('employee_code_seq')::text, 6, '0') as code`);
          const candidate = (empSeq[0] as any)?.code || `EMP-${Date.now().toString().slice(-6)}`;
          const existing = await tx
            .select({ id: hrSchema.employees.id })
            .from(hrSchema.employees)
            .where(eq(hrSchema.employees.employee_code, candidate));
          if (existing.length === 0) {
            empCode = candidate;
            break;
          }
        }

        if (!empCode) {
          empCode = `EMP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        }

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
      .for('update', { of: securitySchema.users });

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
          );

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
