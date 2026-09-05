import { Injectable, Inject, NotFoundException, ConflictException, UnprocessableEntityException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { eq, and, sql, gte, lte, desc } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import * as hrSchema from '../drizzle/schema/hr.schema';
import { CalculatePayrollDto, CalculateAllPayrollDto, UpdatePayrollStatusDto } from './dto/payroll.dto';
import { PayrollQueryDto } from './dto/payroll-query.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

type Schema = typeof hrSchema;

@Injectable()
export class PayrollService {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
  ) {}

  async calculatePayroll(dto: CalculatePayrollDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      // 1. SELECT employee FOR UPDATE NOWAIT
      const employeeRows = await tx.select().from(hrSchema.employees)
        .where(eq(hrSchema.employees.id, dto.employee_id))
        .for('update', { noWait: true });
        
      if (employeeRows.length === 0) {
        throw new NotFoundException('Employee not found');
      }
      const employee = employeeRows[0];

      // 2. SELECT payroll FOR UPDATE NOWAIT
      const payrollRows = await tx.select().from(hrSchema.payroll)
        .where(
          and(
            eq(hrSchema.payroll.employee_id, dto.employee_id),
            eq(hrSchema.payroll.payroll_month, dto.payroll_month)
          )
        )
        .for('update', { noWait: true });

      let existingPayroll = payrollRows.length > 0 ? payrollRows[0] : null;

      // 3. If existing payroll.status IN ('FINAL', 'PAID') -> 409
      if (existingPayroll && existingPayroll.status !== 'DRAFT') {
        throw new ConflictException(`PAYROLL_ALREADY_${existingPayroll.status}`);
      }

      // 4. Calculate start and end date for attendance query
      // payroll_month is YYYY-MM-DD, e.g., 2026-08-01
      const startDate = new Date(dto.payroll_month);
      const endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0);

      // 5. Query attendance
      const attendances = await tx.select().from(hrSchema.attendance)
        .where(
          and(
            eq(hrSchema.attendance.employee_id, dto.employee_id),
            gte(hrSchema.attendance.log_date, startDate.toISOString().split('T')[0]),
            lte(hrSchema.attendance.log_date, endDate.toISOString().split('T')[0])
          )
        );

      // 6. Calculate ratio & amounts
      let earnedDays = 0;
      for (const att of attendances) {
        if (att.status === 'PRESENT') earnedDays += 1.0;
        else if (att.status === 'HALF_DAY') earnedDays += 0.5;
      }

      const attendanceRatio = Math.round((earnedDays / 26) * 100000) / 100000;
      const baseSalary = parseFloat(employee.monthly_base_salary as string);
      const grossSalary = Math.round(baseSalary * attendanceRatio * 100) / 100;
      const deductions = dto.deductions !== undefined ? dto.deductions : (existingPayroll ? parseFloat(existingPayroll.deductions as string) : 0);
      const netSalary = Math.round((grossSalary - deductions) * 100) / 100;

      // 7. Validate net_salary
      if (netSalary < 0) {
        throw new UnprocessableEntityException('DEDUCTIONS_EXCEED_GROSS');
      }

      // 8. UPSERT payroll record
      let finalPayroll;
      if (existingPayroll) {
        const updated = await tx.update(hrSchema.payroll)
          .set({
            base_salary: baseSalary.toString(),
            attendance_ratio: attendanceRatio.toString(),
            gross_salary: grossSalary.toString(),
            deductions: deductions.toString(),
            net_salary: netSalary.toString(),
          })
          .where(eq(hrSchema.payroll.id, existingPayroll.id))
          .returning();
        finalPayroll = updated[0];
      } else {
        const inserted = await tx.insert(hrSchema.payroll).values({
          employee_id: dto.employee_id,
          payroll_month: dto.payroll_month,
          base_salary: baseSalary.toString(),
          attendance_ratio: attendanceRatio.toString(),
          gross_salary: grossSalary.toString(),
          deductions: deductions.toString(),
          net_salary: netSalary.toString(),
          status: 'DRAFT',
        }).returning();
        finalPayroll = inserted[0];
      }

      // 9. Audit
      await this.auditService.logTx(tx, {
        userId,
        action: 'PAYROLL_CALCULATED',
        entityType: 'payroll',
        entityId: finalPayroll.id,
        oldData: existingPayroll,
        newData: finalPayroll,
        result: 'SUCCESS',
      });

      return finalPayroll;
    }).catch(err => {
      if (err.code === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async calculateAllPayroll(dto: CalculateAllPayrollDto, userId: string) {
    const employees = await this.db.select().from(hrSchema.employees).where(eq(hrSchema.employees.status, 'ACTIVE'));
    const results: any[] = [];
    for (const employee of employees) {
      let deductions = 0;
      if (dto.deductions_map) {
        const d = dto.deductions_map.find(m => m.employee_id === employee.id);
        if (d) deductions = d.amount;
      }
      try {
        const res = await this.calculatePayroll({
          employee_id: employee.id,
          payroll_month: dto.payroll_month,
          deductions
        }, userId);
        results.push(res);
      } catch (e) {
        // Log skip/error? For now, we continue calculating others.
      }
    }
    return results;
  }

  async updatePayrollStatus(id: string, dto: UpdatePayrollStatusDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const payrollRows = await tx.select().from(hrSchema.payroll)
        .where(eq(hrSchema.payroll.id, id))
        .for('update', { noWait: true });
        
      if (payrollRows.length === 0) throw new NotFoundException('Payroll record not found');
      const payroll = payrollRows[0];

      if (payroll.status === 'PAID') {
        throw new ConflictException('PAYROLL_ALREADY_PAID');
      }

      if (dto.status === 'FINAL' && payroll.status !== 'DRAFT') {
        throw new ConflictException(`PAYROLL_ALREADY_${payroll.status}`);
      }

      if (dto.status === 'PAID' && payroll.status !== 'FINAL') {
        throw new ConflictException('PAYROLL_NOT_FINAL'); // Must transition from FINAL to PAID
      }

      const updated = await tx.update(hrSchema.payroll)
        .set({ status: dto.status })
        .where(eq(hrSchema.payroll.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: dto.status === 'FINAL' ? 'PAYROLL_FINALIZED' : 'PAYROLL_PAID',
        entityType: 'payroll',
        entityId: id,
        oldData: { status: payroll.status },
        newData: { status: dto.status },
        result: 'SUCCESS',
      });

      return updated[0];
    }).catch(err => {
      if (err.code === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async getPayrollRecords(queryOrMonth?: PayrollQueryDto | string, status?: string) {
    const query: PayrollQueryDto = typeof queryOrMonth === 'string'
      ? { payroll_month: queryOrMonth, status, all: 'true' }
      : queryOrMonth || {};

    if (query?.all === 'true' || query?.all === true) {
      const conditions: any[] = [];
      if (query.payroll_month && query.payroll_month !== 'ALL') conditions.push(eq(hrSchema.payroll.payroll_month, query.payroll_month));
      if (query.status && query.status !== 'ALL') conditions.push(eq(hrSchema.payroll.status, query.status));
      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      return this.db.select().from(hrSchema.payroll).where(whereClause).orderBy(desc(hrSchema.payroll.created_at));
    }

    const { page, pageSize, offset } = getPaginationParams(query);
    const conditions: any[] = [];

    if (query.payroll_month && query.payroll_month !== 'ALL') {
      conditions.push(eq(hrSchema.payroll.payroll_month, query.payroll_month));
    }
    if (query.status && query.status !== 'ALL') {
      conditions.push(eq(hrSchema.payroll.status, query.status));
    }
    if (query?.search && query.search.trim()) {
      const s = `%${query.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`${hrSchema.payroll.employee_id} IN (
          SELECT id FROM employees
          WHERE LOWER(employee_code) LIKE ${s}
             OR LOWER(full_name) LIKE ${s}
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(hrSchema.payroll)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select()
      .from(hrSchema.payroll)
      .where(whereClause)
      .orderBy(desc(hrSchema.payroll.created_at), desc(hrSchema.payroll.id))
      .limit(pageSize)
      .offset(offset);

    return buildPaginatedResult(rows, total, page, pageSize);
  }

  async getPayrollById(id: string) {
    const rows = await this.db.select().from(hrSchema.payroll).where(eq(hrSchema.payroll.id, id));
    if (rows.length === 0) throw new NotFoundException('Payroll record not found');
    return rows[0];
  }
}
