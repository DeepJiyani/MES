import { Injectable, Inject, NotFoundException, ConflictException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { eq, and, sql, desc } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import * as hrSchema from '../drizzle/schema/hr.schema';
import * as securitySchema from '../drizzle/schema/security.schema';
import { CreateEmployeeDto, UpdateEmployeeDto, BatchAttendanceDto } from './dto/hr.dto';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

type Schema = typeof hrSchema & typeof securitySchema;

@Injectable()
export class HrService {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
  ) {}

  async createEmployee(dto: CreateEmployeeDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      // Check if employee code already exists
      const existing = await tx.select().from(hrSchema.employees)
        .where(eq(hrSchema.employees.employee_code, dto.employee_code));
      if (existing.length > 0) {
        throw new ConflictException('EMPLOYEE_CODE_EXISTS');
      }

      // Check if role exists
      const roleRows = await tx.select().from(securitySchema.roles)
        .where(eq(securitySchema.roles.id, dto.role_id));
      if (roleRows.length === 0) {
        throw new NotFoundException('Role not found');
      }

      const inserted = await tx.insert(hrSchema.employees).values({
        employee_code: dto.employee_code,
        full_name: dto.full_name,
        phone: dto.phone,
        email: dto.email,
        role_id: dto.role_id,
        monthly_base_salary: dto.monthly_base_salary.toString(),
        joining_date: dto.joining_date,
        status: 'ACTIVE',
      }).returning();

      const employee = inserted[0];

      await this.auditService.logTx(tx, {
        userId,
        action: 'EMPLOYEE_CREATED',
        entityType: 'employees',
        entityId: employee.id,
        newData: employee,
        result: 'SUCCESS',
      });

      return employee;
    });
  }

  async updateEmployee(id: string, dto: UpdateEmployeeDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existingRows = await tx.select().from(hrSchema.employees)
        .where(eq(hrSchema.employees.id, id))
        .for('update', { noWait: true });

      if (existingRows.length === 0) {
        throw new NotFoundException('Employee not found');
      }

      const existing = existingRows[0];

      const updateData: any = { updated_at: new Date() };
      if (dto.full_name !== undefined) updateData.full_name = dto.full_name;
      if (dto.phone !== undefined) updateData.phone = dto.phone;
      if (dto.email !== undefined) updateData.email = dto.email;
      if (dto.monthly_base_salary !== undefined) updateData.monthly_base_salary = dto.monthly_base_salary.toString();
      if (dto.status !== undefined) updateData.status = dto.status;

      const updated = await tx.update(hrSchema.employees)
        .set(updateData)
        .where(eq(hrSchema.employees.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'EMPLOYEE_UPDATED',
        entityType: 'employees',
        entityId: id,
        oldData: existing,
        newData: updated[0],
        result: 'SUCCESS',
      });

      return updated[0];
    }).catch(err => {
      if (err.code === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async getEmployees(queryOrStatus?: PaginationQueryDto | string) {
    const query: PaginationQueryDto = typeof queryOrStatus === 'string'
      ? { status: queryOrStatus, all: 'true' }
      : queryOrStatus || {};

    if (query?.all === 'true' || query?.all === true) {
      if (query?.status && query.status !== 'ALL') {
        return this.db.select().from(hrSchema.employees).where(eq(hrSchema.employees.status, query.status)).orderBy(hrSchema.employees.full_name);
      }
      return this.db.select().from(hrSchema.employees).orderBy(hrSchema.employees.full_name);
    }

    const { page, pageSize, offset } = getPaginationParams(query);
    const conditions: any[] = [];

    if (query?.status && query.status !== 'ALL') {
      conditions.push(eq(hrSchema.employees.status, query.status));
    }

    if (query?.search && query.search.trim()) {
      const s = `%${query.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(${hrSchema.employees.employee_code}) LIKE ${s} OR
          LOWER(${hrSchema.employees.full_name}) LIKE ${s} OR
          LOWER(COALESCE(${hrSchema.employees.phone}, '')) LIKE ${s} OR
          LOWER(COALESCE(${hrSchema.employees.email}, '')) LIKE ${s}
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(hrSchema.employees)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select()
      .from(hrSchema.employees)
      .where(whereClause)
      .orderBy(desc(hrSchema.employees.created_at), desc(hrSchema.employees.id))
      .limit(pageSize)
      .offset(offset);

    return buildPaginatedResult(rows, total, page, pageSize);
  }

  async getEmployeeById(id: string) {
    const rows = await this.db.select().from(hrSchema.employees).where(eq(hrSchema.employees.id, id));
    if (rows.length === 0) throw new NotFoundException('Employee not found');
    return rows[0];
  }

  async batchUpsertAttendance(dto: BatchAttendanceDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const employeeRows = await tx.select().from(hrSchema.employees)
        .where(eq(hrSchema.employees.id, dto.employee_id))
        .for('update', { noWait: true });
        
      if (employeeRows.length === 0) {
        throw new NotFoundException('Employee not found');
      }

      const results: any[] = [];
      for (const record of dto.records) {
        // Upsert logic: Check if exists
        const existing = await tx.select().from(hrSchema.attendance)
          .where(
            and(
              eq(hrSchema.attendance.employee_id, dto.employee_id),
              eq(hrSchema.attendance.log_date, record.log_date)
            )
          );

        if (existing.length > 0) {
          const updated = await tx.update(hrSchema.attendance)
            .set({
              status: record.status,
              shift: record.shift,
              check_in: record.check_in ? new Date(record.check_in) : null,
              check_out: record.check_out ? new Date(record.check_out) : null,
              remarks: record.remarks,
            })
            .where(eq(hrSchema.attendance.id, existing[0].id))
            .returning();
          results.push(updated[0]);
        } else {
          const inserted = await tx.insert(hrSchema.attendance).values({
            employee_id: dto.employee_id,
            log_date: record.log_date,
            status: record.status,
            shift: record.shift,
            check_in: record.check_in ? new Date(record.check_in) : null,
            check_out: record.check_out ? new Date(record.check_out) : null,
            remarks: record.remarks,
          }).returning();
          results.push(inserted[0]);
        }
      }

      await this.auditService.logTx(tx, {
        userId,
        action: 'ATTENDANCE_BATCH_SAVED',
        entityType: 'attendance',
        newData: {
          employee_id: dto.employee_id,
          records_count: dto.records.length,
          dates: dto.records.map(r => r.log_date),
        },
        result: 'SUCCESS',
      });

      return results;
    }).catch(err => {
      if (err.code === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async getAttendance(employeeId: string, month: string) {
    // month is expected to be YYYY-MM
    // We will do a LIKE or substring match on log_date (which is stored as YYYY-MM-DD)
    const startDate = `${month}-01`;
    const endDate = `${month}-31`;

    return this.db.execute(sql`
      SELECT * FROM attendance
      WHERE employee_id = ${employeeId}
        AND log_date >= ${startDate}
        AND log_date <= ${endDate}
      ORDER BY log_date ASC
    `);
  }
}
