import { Injectable, NotFoundException, ConflictException, ForbiddenException, Inject } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as securitySchema from '../drizzle/schema/security.schema';
import * as hrSchema from '../drizzle/schema/hr.schema';
import { eq, ne, and, sql } from 'drizzle-orm';
import * as argon2 from 'argon2';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { AuditService } from '../audit/audit.service';

type Schema = typeof securitySchema & typeof hrSchema;

@Injectable()
export class UsersService {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
  ) {}

  async getRoles() {
    return this.db.select().from(securitySchema.roles).where(eq(securitySchema.roles.is_active, true));
  }

  async findAll() {
    const allUsers = await this.db.select({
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
    .leftJoin(securitySchema.roles, eq(hrSchema.employees.role_id, securitySchema.roles.id));

    return allUsers;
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
    return userRecords[0];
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

      return insertedUsers[0];
    });

    await this.auditService.log({
      userId: actingUserId,
      action: 'USER_CREATED',
      entityType: 'USER',
      entityId: newUser.id,
      newData: { username: dto.username, email: dto.email, is_active: dto.is_active },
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

      await this.auditService.log({
        userId: actingUserId,
        action: dto.is_active === false ? 'USER_DEACTIVATED' : 'USER_UPDATED',
        entityType: 'USER',
        entityId: id,
        oldData: { username: currentUser.username, role: currentUser.role, is_active: currentUser.is_active },
        newData: { username: dto.username || currentUser.username, role_id: dto.role_id, is_active: dto.is_active },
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
