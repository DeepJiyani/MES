import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/masters.schema';
import { eq, sql, and, desc } from 'drizzle-orm';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { BulkImportCustomersDto } from './dto/bulk-import-customer.dto';
import { AuditService } from '../audit/audit.service';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

import * as inwardSchema from '../drizzle/schema/inward.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as labSchema from '../drizzle/schema/lab.schema';
import * as outwardSchema from '../drizzle/schema/outward.schema';
import { pgErrorCode } from '../common/utils/pg-error';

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

  private resolveIsActive(status?: string, isActive?: boolean): boolean {
    if (status !== undefined && status !== null && String(status).trim() !== '') {
      const normalized = String(status).trim().toUpperCase();
      if (normalized === 'DEACTIVATED' || normalized === 'INACTIVE') {
        return false;
      }
      if (normalized === 'ACTIVE') {
        return true;
      }
    }
    if (isActive !== undefined && isActive !== null) {
      return Boolean(isActive);
    }
    return true; // Default to ACTIVE
  }

  async create(createDto: CreateCustomerDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      try {
        const seqResult = await tx.execute(sql`SELECT 'CUST-' || lpad(nextval('customer_code_seq')::text, 6, '0') as code`);
        const generatedCode = (seqResult[0] as any).code as string;

        const isActive = this.resolveIsActive(createDto.status, createDto.is_active);

        const payload = {
          customer_code: generatedCode,
          company_name: createDto.company_name.trim(),
          billing_address: createDto.billing_address?.trim() || null,
          tax_identifier: createDto.tax_identifier?.trim() || null,
          phone: createDto.phone?.trim() || null,
          email: createDto.email?.trim() || null,
          is_active: isActive,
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
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Customer code/id already exists');
        }
        throw error;
      }
    });
  }

  async bulkImport(dto: BulkImportCustomersDto, userId: string) {
    if (!dto.records || dto.records.length === 0) {
      throw new BadRequestException('No customer records provided for import');
    }

    const existing = await this.db
      .select({
        id: schema.customers.id,
        customer_code: schema.customers.customer_code,
        company_name: schema.customers.company_name,
        tax_identifier: schema.customers.tax_identifier,
      })
      .from(schema.customers);

    const existingCodeSet = new Set<string>();
    const existingNameSet = new Set<string>();
    const existingTaxIdSet = new Set<string>();

    for (const c of existing) {
      if (c.customer_code) existingCodeSet.add(c.customer_code.trim().toUpperCase());
      if (c.company_name) existingNameSet.add(c.company_name.trim().toUpperCase());
      if (c.tax_identifier) existingTaxIdSet.add(c.tax_identifier.trim().toUpperCase());
    }

    const seenInBatchCode = new Set<string>();
    const seenInBatchName = new Set<string>();
    const seenInBatchTaxId = new Set<string>();

    const imported: { rowNumber: number; code: string; name: string }[] = [];
    const skipped: { rowNumber: number; name: string; reason: string }[] = [];
    const failed: { rowNumber: number; name: string; error: string }[] = [];

    for (let i = 0; i < dto.records.length; i++) {
      const row = dto.records[i];
      const rowNumber = row.row_number || (i + 2);
      const rawName = row.company_name?.trim();

      if (!rawName) {
        failed.push({
          rowNumber,
          name: '',
          error: 'Required field "Company Name" is missing or empty',
        });
        continue;
      }

      const upperName = rawName.toUpperCase();
      const rawCode = row.customer_code?.trim();
      const upperCode = rawCode ? rawCode.toUpperCase() : null;
      const rawTaxId = row.tax_identifier?.trim();
      const upperTaxId = rawTaxId ? rawTaxId.toUpperCase() : null;

      // Check duplicate within this import file first
      if (seenInBatchName.has(upperName)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Duplicate company name "${rawName}" within the import file`,
        });
        continue;
      }

      if (upperCode && seenInBatchCode.has(upperCode)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Duplicate customer code "${rawCode}" within the import file`,
        });
        continue;
      }

      if (upperTaxId && seenInBatchTaxId.has(upperTaxId)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Duplicate tax identifier "${rawTaxId}" within the import file`,
        });
        continue;
      }

      // Check duplicate in database
      if (existingNameSet.has(upperName)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Customer with company name "${rawName}" already exists in database`,
        });
        continue;
      }

      if (upperCode && existingCodeSet.has(upperCode)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Customer code "${rawCode}" already exists in database`,
        });
        continue;
      }

      if (upperTaxId && existingTaxIdSet.has(upperTaxId)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Tax identifier "${rawTaxId}" already exists in database`,
        });
        continue;
      }

      seenInBatchName.add(upperName);
      if (upperCode) seenInBatchCode.add(upperCode);
      if (upperTaxId) seenInBatchTaxId.add(upperTaxId);

      try {
        await this.db.transaction(async (tx) => {
          let code = rawCode;
          if (!code) {
            const seqResult = await tx.execute(sql`SELECT 'CUST-' || lpad(nextval('customer_code_seq')::text, 6, '0') as code`);
            code = (seqResult[0] as any).code as string;
          }

          const isActive = this.resolveIsActive(row.status, row.is_active);

          const payload = {
            customer_code: code,
            company_name: rawName,
            billing_address: row.billing_address?.trim() || null,
            tax_identifier: rawTaxId || null,
            phone: row.phone?.trim() || null,
            email: row.email?.trim() || null,
            is_active: isActive,
          };

          const result = await tx.insert(schema.customers).values(payload as any).returning();
          const created = result[0];

          await this.auditService.logTx(tx, {
            userId,
            action: 'CREATE_CUSTOMER',
            entityType: 'customers',
            entityId: created.id,
            newData: created,
          });

          existingNameSet.add(upperName);
          existingCodeSet.add(created.customer_code.trim().toUpperCase());
          if (created.tax_identifier) {
            existingTaxIdSet.add(created.tax_identifier.trim().toUpperCase());
          }

          imported.push({
            rowNumber,
            code: created.customer_code,
            name: created.company_name,
          });
        });
      } catch (err: any) {
        if (pgErrorCode(err) === '23505') {
          skipped.push({
            rowNumber,
            name: rawName,
            reason: `Database constraint violation (duplicate code or tax identifier): ${err.detail || err.message}`,
          });
        } else {
          failed.push({
            rowNumber,
            name: rawName,
            error: err.message || 'Failed to create customer record',
          });
        }
      }
    }

    return {
      total: dto.records.length,
      imported: imported.length,
      skipped: skipped.length,
      failed: failed.length,
      details: {
        imported,
        skipped,
        failed,
      },
    };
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
      // Same normalisation as create(): a blank optional field is stored as NULL. Storing '' would make
      // tax_identifier (UNIQUE) collide as soon as two customers were saved without one.
      if (typeof updateData.company_name === 'string') updateData.company_name = updateData.company_name.trim();
      for (const key of ['billing_address', 'tax_identifier', 'phone', 'email'] as const) {
        if (updateData[key] !== undefined) updateData[key] = updateData[key]?.trim() || null;
      }
      if (updateDto.status !== undefined) {
        updateData.is_active = this.resolveIsActive(updateDto.status, updateDto.is_active);
        delete updateData.status;
      }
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
        if (pgErrorCode(error) === '23505') {
          // customer_code is not updatable, so tax_identifier is the only unique column an update can hit.
          throw new ConflictException('Another customer already uses this tax identifier');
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
