import { Injectable, Inject, NotFoundException, ConflictException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/masters.schema';
import { eq, sql, and, desc } from 'drizzle-orm';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { AuditService } from '../audit/audit.service';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

import * as inwardSchema from '../drizzle/schema/inward.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as labSchema from '../drizzle/schema/lab.schema';
import * as outwardSchema from '../drizzle/schema/outward.schema';

@Injectable()
export class CustomersService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema & typeof inwardSchema & typeof recipesSchema & typeof labSchema & typeof outwardSchema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS customer_code_seq START WITH 1 INCREMENT BY 1;`);
    } catch (err) {
      console.error('Failed to initialize customer_code_seq:', err);
    }
  }

  async create(createDto: CreateCustomerDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      try {
        const seqResult = await tx.execute(sql`SELECT 'CUST-' || lpad(nextval('customer_code_seq')::text, 6, '0') as code`);
        const generatedCode = (seqResult[0] as any).code as string;

        const payload = {
          ...createDto,
          customer_code: generatedCode,
        };

        const result = await tx.insert(schema.customers).values(payload as any).returning();
        await this.auditService.logTx(tx, {
          userId,
          action: 'CREATE_CUSTOMER',
          entityType: 'customers',
          entityId: result[0].id,
          newData: result[0],
        });
        return result[0];
      } catch (error: any) {
        if (error.code === '23505') {
          throw new ConflictException('Customer code/id already exists');
        }
        throw error;
      }
    });
  }

  async findAll(query?: PaginationQueryDto) {
    if (query?.all === 'true' || query?.all === true) {
      return this.db.select().from(schema.customers).orderBy(schema.customers.company_name);
    }

    const { page, pageSize, offset } = getPaginationParams(query);
    const conditions: any[] = [];

    if (query?.status === 'ACTIVE') {
      conditions.push(eq(schema.customers.is_active, true));
    } else if (query?.status === 'DEACTIVATED') {
      conditions.push(eq(schema.customers.is_active, false));
    }

    if (query?.search && query.search.trim()) {
      const s = `%${query.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(${schema.customers.customer_code}) LIKE ${s} OR
          LOWER(${schema.customers.company_name}) LIKE ${s} OR
          LOWER(COALESCE(${schema.customers.phone}, '')) LIKE ${s} OR
          LOWER(COALESCE(${schema.customers.email}, '')) LIKE ${s}
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.customers)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select()
      .from(schema.customers)
      .where(whereClause)
      .orderBy(desc(schema.customers.created_at), desc(schema.customers.id))
      .limit(pageSize)
      .offset(offset);

    return buildPaginatedResult(rows, total, page, pageSize);
  }

  async findOne(id: string) {
    const result = await this.db.select().from(schema.customers).where(eq(schema.customers.id, id));
    if (result.length === 0) throw new NotFoundException('Customer not found');
    return result[0];
  }

  async update(id: string, updateDto: UpdateCustomerDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.customers).where(eq(schema.customers.id, id));
      if (existing.length === 0) throw new NotFoundException('Customer not found');

      const updateData: any = { ...updateDto };
      updateData.updated_at = new Date();

      try {
        const result = await tx.update(schema.customers)
          .set(updateData)
          .where(eq(schema.customers.id, id))
          .returning();

        await this.auditService.logTx(tx, {
          userId,
          action: 'UPDATE_CUSTOMER',
          entityType: 'customers',
          entityId: id,
          oldData: existing[0],
          newData: result[0],
        });

        return result[0];
      } catch (error: any) {
        if (error.code === '23505') {
          throw new ConflictException('Customer code/id already exists');
        }
        throw error;
      }
    });
  }

  async deactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.customers).where(eq(schema.customers.id, id));
      if (existing.length === 0) throw new NotFoundException('Customer not found');

      const updateData: any = { is_active: false };
      updateData.updated_at = new Date();

      const result = await tx.update(schema.customers)
        .set(updateData)
        .where(eq(schema.customers.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DEACTIVATE_CUSTOMER',
        entityType: 'customers',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async reactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.customers).where(eq(schema.customers.id, id));
      if (existing.length === 0) throw new NotFoundException('Customer not found');

      const updateData: any = { is_active: true };
      updateData.updated_at = new Date();

      const result = await tx.update(schema.customers)
        .set(updateData)
        .where(eq(schema.customers.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'REACTIVATE_CUSTOMER',
        entityType: 'customers',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async remove(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.customers).where(eq(schema.customers.id, id));
      if (existing.length === 0) throw new NotFoundException('Customer not found');

      // Check references across inward_lots, recipes, lab_trials, outward_bills
      const [inwardLots, recipesRows, labTrials, outwardBills] = await Promise.all([
        tx.select({ id: inwardSchema.inward_lots.id }).from(inwardSchema.inward_lots).where(eq(inwardSchema.inward_lots.customer_id, id)),
        tx.select({ id: recipesSchema.recipes.id }).from(recipesSchema.recipes).where(eq(recipesSchema.recipes.customer_id, id)),
        tx.select({ id: labSchema.lab_trials.id }).from(labSchema.lab_trials).where(eq(labSchema.lab_trials.customer_id, id)),
        tx.select({ id: outwardSchema.outward_bills.id }).from(outwardSchema.outward_bills).where(eq(outwardSchema.outward_bills.customer_id, id)),
      ]);

      const refCounts: string[] = [];
      if (inwardLots.length > 0) refCounts.push(`${inwardLots.length} inward lot(s)`);
      if (recipesRows.length > 0) refCounts.push(`${recipesRows.length} recipe(s)`);
      if (labTrials.length > 0) refCounts.push(`${labTrials.length} lab trial(s)`);
      if (outwardBills.length > 0) refCounts.push(`${outwardBills.length} outward bill(s)`);

      if (refCounts.length > 0) {
        throw new ConflictException(
          `Cannot delete customer because it is referenced by ${refCounts.join(', ')}. Deactivate it instead.`
        );
      }

      const result = await tx.delete(schema.customers).where(eq(schema.customers.id, id)).returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DELETE_CUSTOMER',
        entityType: 'customers',
        entityId: id,
        oldData: existing[0],
        newData: null,
      });

      return { success: true, message: 'Customer deleted successfully', deleted: result[0] };
    });
  }
}
