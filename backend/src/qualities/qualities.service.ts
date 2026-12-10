import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/masters.schema';
import { eq, sql, inArray, and, desc } from 'drizzle-orm';
import { CreateQualityDto } from './dto/create-quality.dto';
import { UpdateQualityDto } from './dto/update-quality.dto';
import { BulkImportQualitiesDto } from './dto/bulk-import-quality.dto';
import { QualitiesQueryDto } from './dto/qualities-query.dto';
import { AuditService } from '../audit/audit.service';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

import * as inwardSchema from '../drizzle/schema/inward.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as labSchema from '../drizzle/schema/lab.schema';
import { pgErrorCode } from '../common/utils/pg-error';

@Injectable()
export class QualitysService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema & typeof inwardSchema & typeof recipesSchema & typeof labSchema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS quality_code_seq START WITH 1 INCREMENT BY 1;`);

      // Initialize fabric_types master table
      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS fabric_types (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          type_name varchar(64) NOT NULL UNIQUE,
          description text,
          is_active boolean DEFAULT true,
          created_at timestamptz NOT NULL DEFAULT now()
        );
      `);
      const defaultFabricTypes = ['Polyester', 'Cotton', 'Viscose', 'Nylon', 'Silk', 'Blend', 'Acrylic'];
      for (const ft of defaultFabricTypes) {
        await this.db.execute(sql`
          INSERT INTO fabric_types (type_name)
          VALUES (${ft})
          ON CONFLICT (type_name) DO NOTHING;
        `);
      }
    } catch (err) {
      console.error('Failed to initialize quality schema/fabric_types:', err);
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

  private async enrichQualitiesWithCustomers(qualityList: any[]) {
    if (qualityList.length === 0) return [];
    const qualityIds = qualityList.map((q) => q.id);

    const assignments = await this.db
      .select({
        quality_id: schema.quality_customers.quality_id,
        customer_id: schema.quality_customers.customer_id,
        customer: {
          id: schema.customers.id,
          customer_code: schema.customers.customer_code,
          company_name: schema.customers.company_name,
        },
      })
      .from(schema.quality_customers)
      .innerJoin(schema.customers, eq(schema.quality_customers.customer_id, schema.customers.id))
      .where(inArray(schema.quality_customers.quality_id, qualityIds));

    const map = new Map<string, { customer_ids: string[]; customers: any[] }>();
    for (const a of assignments) {
      if (!map.has(a.quality_id)) {
        map.set(a.quality_id, { customer_ids: [], customers: [] });
      }
      const entry = map.get(a.quality_id)!;
      entry.customer_ids.push(a.customer_id);
      entry.customers.push(a.customer);
    }

    return qualityList.map((q) => {
      const assigned = map.get(q.id) || { customer_ids: [], customers: [] };
      return {
        ...q,
        customer_scope: q.customer_scope || 'GLOBAL',
        customer_ids: assigned.customer_ids,
        customers: assigned.customers,
      };
    });
  }

  async create(createDto: CreateQualityDto, userId: string) {
    const customerScope = createDto.customer_scope || 'GLOBAL';
    const rawCustomerIds = createDto.customer_ids || [];
    const customerIds = Array.from(new Set(rawCustomerIds.filter(Boolean)));

    if (customerScope === 'CUSTOMER_SPECIFIC' && customerIds.length === 0) {
      throw new BadRequestException('At least one customer must be selected for customer-specific fabric quality.');
    }

    return await this.db.transaction(async (tx) => {
      try {
        const seqResult = await tx.execute(sql`SELECT 'QLT-' || lpad(nextval('quality_code_seq')::text, 6, '0') as code`);
        const generatedCode = (seqResult[0] as any).code as string;

        const { customer_ids, status, is_active, fabric_type, fiber_type, width, weight_gsm, ...dataFields } = createDto;
        const isActive = this.resolveIsActive(status, is_active);
        const resolvedFiberType = fiber_type?.trim() || fabric_type?.trim() || null;
        const resolvedWidth = width !== undefined && width !== null && String(width).trim() !== '' ? String(width).trim() : null;
        const resolvedWeightGsm = weight_gsm !== undefined && weight_gsm !== null && String(weight_gsm).trim() !== '' ? String(weight_gsm).trim() : null;

        const payload = {
          ...dataFields,
          fiber_type: resolvedFiberType,
          width: resolvedWidth,
          weight_gsm: resolvedWeightGsm,
          is_active: isActive,
          customer_scope: customerScope,
          quality_code: generatedCode,
        };

        const result = await tx.insert(schema.qualities).values(payload as any).returning();
        const createdQuality = result[0];

        if (customerScope === 'CUSTOMER_SPECIFIC' && customerIds.length > 0) {
          for (const cId of customerIds) {
            await tx.insert(schema.quality_customers).values({
              quality_id: createdQuality.id,
              customer_id: cId,
            });
          }
        }

        await this.auditService.logTx(tx, {
          userId,
          action: 'CREATE_QUALITY',
          entityType: 'qualities',
          entityId: createdQuality.id,
          newData: {
            ...createdQuality,
            customer_ids: customerScope === 'CUSTOMER_SPECIFIC' ? customerIds : [],
          },
        });

        return {
          ...createdQuality,
          customer_ids: customerScope === 'CUSTOMER_SPECIFIC' ? customerIds : [],
        };
      } catch (error: any) {
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Quality code/id already exists');
        }
        throw error;
      }
    });
  }

  async bulkImport(dto: BulkImportQualitiesDto, userId: string) {
    if (!dto.records || dto.records.length === 0) {
      throw new BadRequestException('No quality records provided for import');
    }

    const [existingQualities, allCustomers] = await Promise.all([
      this.db
        .select({
          id: schema.qualities.id,
          quality_code: schema.qualities.quality_code,
          quality_name: schema.qualities.quality_name,
        })
        .from(schema.qualities),
      this.db
        .select({
          id: schema.customers.id,
          customer_code: schema.customers.customer_code,
          company_name: schema.customers.company_name,
        })
        .from(schema.customers),
    ]);

    const existingCodeSet = new Set<string>();
    const existingNameSet = new Set<string>();

    for (const q of existingQualities) {
      if (q.quality_code) existingCodeSet.add(q.quality_code.trim().toUpperCase());
      if (q.quality_name) existingNameSet.add(q.quality_name.trim().toUpperCase());
    }

    const customerMap = new Map<string, string>();
    for (const c of allCustomers) {
      customerMap.set(c.id.toLowerCase(), c.id);
      if (c.customer_code) customerMap.set(c.customer_code.trim().toUpperCase(), c.id);
      if (c.company_name) customerMap.set(c.company_name.trim().toUpperCase(), c.id);
    }

    const seenInBatchCode = new Set<string>();
    const seenInBatchName = new Set<string>();

    const imported: { rowNumber: number; code: string; name: string }[] = [];
    const skipped: { rowNumber: number; name: string; reason: string }[] = [];
    const failed: { rowNumber: number; name: string; error: string }[] = [];

    for (let i = 0; i < dto.records.length; i++) {
      const row = dto.records[i];
      const rowNumber = row.row_number || (i + 2);
      const rawName = row.quality_name?.trim();

      if (!rawName) {
        failed.push({
          rowNumber,
          name: '',
          error: 'Required field "Quality Name" is missing or empty',
        });
        continue;
      }

      const upperName = rawName.toUpperCase();
      const rawCode = row.quality_code?.trim();
      const upperCode = rawCode ? rawCode.toUpperCase() : null;

      // Check duplicate within this import file first
      if (seenInBatchName.has(upperName)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Duplicate quality name "${rawName}" within the import file`,
        });
        continue;
      }

      if (upperCode && seenInBatchCode.has(upperCode)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Duplicate quality code "${rawCode}" within the import file`,
        });
        continue;
      }

      // Check duplicate in database
      if (existingNameSet.has(upperName)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Quality with name "${rawName}" already exists in database`,
        });
        continue;
      }

      if (upperCode && existingCodeSet.has(upperCode)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Quality code "${rawCode}" already exists in database`,
        });
        continue;
      }

      const scope = (row.customer_scope || 'GLOBAL').trim().toUpperCase() === 'CUSTOMER_SPECIFIC'
        ? 'CUSTOMER_SPECIFIC'
        : 'GLOBAL';

      let resolvedCustomerIds: string[] = [];

      if (scope === 'CUSTOMER_SPECIFIC') {
        const rawIds = row.customer_ids || [];
        const rawTokens: string[] = [...rawIds];
        if (row.assigned_customers && row.assigned_customers.trim()) {
          const split = row.assigned_customers.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
          rawTokens.push(...split);
        }

        const missingRefs: string[] = [];
        for (const token of rawTokens) {
          const matchedId = customerMap.get(token.toUpperCase()) || customerMap.get(token.toLowerCase());
          if (matchedId) {
            resolvedCustomerIds.push(matchedId);
          } else {
            missingRefs.push(token);
          }
        }

        resolvedCustomerIds = Array.from(new Set(resolvedCustomerIds));

        if (missingRefs.length > 0) {
          failed.push({
            rowNumber,
            name: rawName,
            error: `Unresolved customer reference(s): "${missingRefs.join(', ')}". Customer(s) must exist in Customer Master.`,
          });
          continue;
        }

        if (resolvedCustomerIds.length === 0) {
          failed.push({
            rowNumber,
            name: rawName,
            error: 'Customer Scope is "CUSTOMER_SPECIFIC" but no valid customer was assigned',
          });
          continue;
        }
      }

      seenInBatchName.add(upperName);
      if (upperCode) seenInBatchCode.add(upperCode);

      try {
        await this.db.transaction(async (tx) => {
          let code = rawCode;
          if (!code) {
            const seqResult = await tx.execute(sql`SELECT 'QLT-' || lpad(nextval('quality_code_seq')::text, 6, '0') as code`);
            code = (seqResult[0] as any).code as string;
          }

          const isActive = this.resolveIsActive(row.status, row.is_active);
          const resolvedFiberType = row.fiber_type?.trim() || row.fabric_type?.trim() || null;
          const resolvedWidth = row.width !== undefined && row.width !== null && String(row.width).trim() !== '' ? String(row.width).trim() : null;
          const resolvedWeightGsm = row.weight_gsm !== undefined && row.weight_gsm !== null && String(row.weight_gsm).trim() !== '' ? String(row.weight_gsm).trim() : null;

          const payload = {
            quality_code: code,
            quality_name: rawName,
            fiber_type: resolvedFiberType,
            construction: row.construction?.trim() || null,
            width: resolvedWidth,
            weight_gsm: resolvedWeightGsm,
            description: row.description?.trim() || null,
            customer_scope: scope,
            is_active: isActive,
          };

          const result = await tx.insert(schema.qualities).values(payload as any).returning();
          const created = result[0];

          if (scope === 'CUSTOMER_SPECIFIC' && resolvedCustomerIds.length > 0) {
            for (const cId of resolvedCustomerIds) {
              await tx.insert(schema.quality_customers).values({
                quality_id: created.id,
                customer_id: cId,
              });
            }
          }

          await this.auditService.logTx(tx, {
            userId,
            action: 'CREATE_QUALITY',
            entityType: 'qualities',
            entityId: created.id,
            newData: {
              ...created,
              customer_ids: scope === 'CUSTOMER_SPECIFIC' ? resolvedCustomerIds : [],
            },
          });

          existingNameSet.add(upperName);
          existingCodeSet.add(created.quality_code.trim().toUpperCase());

          imported.push({
            rowNumber,
            code: created.quality_code,
            name: created.quality_name,
          });
        });
      } catch (err: any) {
        if (pgErrorCode(err) === '23505') {
          skipped.push({
            rowNumber,
            name: rawName,
            reason: `Database constraint violation (duplicate quality code): ${err.detail || err.message}`,
          });
        } else {
          failed.push({
            rowNumber,
            name: rawName,
            error: err.message || 'Failed to create quality record',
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

  async findAll(queryOrCustomerId?: QualitiesQueryDto | string) {
    const query: QualitiesQueryDto = typeof queryOrCustomerId === 'string'
      ? { customer_id: queryOrCustomerId, all: 'true' }
      : queryOrCustomerId || {};

    if (query?.all === 'true' || query?.all === true) {
      const records = await this.db.select().from(schema.qualities).orderBy(schema.qualities.quality_name);
      const enriched = await this.enrichQualitiesWithCustomers(records);
      if (!query.customer_id) {
        return enriched;
      }
      return enriched.filter((q) => {
        if (q.customer_scope === 'GLOBAL') return true;
        return q.customer_ids?.includes(query.customer_id as string);
      });
    }

    const { page, pageSize, offset } = getPaginationParams(query);
    const conditions: any[] = [];

    if (query?.status === 'ACTIVE') {
      conditions.push(eq(schema.qualities.is_active, true));
    } else if (query?.status === 'DEACTIVATED') {
      conditions.push(eq(schema.qualities.is_active, false));
    }

    if (query?.customer_id) {
      conditions.push(
        sql`(${schema.qualities.customer_scope} = 'GLOBAL' OR ${schema.qualities.id} IN (
          SELECT quality_id FROM quality_customers WHERE customer_id = ${query.customer_id}
        ))`
      );
    }

    if (query?.search && query.search.trim()) {
      const s = `%${query.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(${schema.qualities.quality_code}) LIKE ${s} OR
          LOWER(${schema.qualities.quality_name}) LIKE ${s} OR
          LOWER(COALESCE(${schema.qualities.fiber_type}, '')) LIKE ${s} OR
          LOWER(COALESCE(${schema.qualities.construction}, '')) LIKE ${s} OR
          LOWER(COALESCE(${schema.qualities.customer_scope}, '')) LIKE ${s} OR
          ${schema.qualities.id} IN (
            SELECT qc.quality_id FROM quality_customers qc
            JOIN customers c ON qc.customer_id = c.id
            WHERE LOWER(c.company_name) LIKE ${s}
          )
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.qualities)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select()
      .from(schema.qualities)
      .where(whereClause)
      .orderBy(desc(schema.qualities.id))
      .limit(pageSize)
      .offset(offset);

    const enrichedRows = await this.enrichQualitiesWithCustomers(rows);

    return buildPaginatedResult(enrichedRows, total, page, pageSize);
  }

  async findOne(id: string) {
    const result = await this.db.select().from(schema.qualities).where(eq(schema.qualities.id, id));
    if (result.length === 0) throw new NotFoundException('Quality not found');
    const enriched = await this.enrichQualitiesWithCustomers(result);
    return enriched[0];
  }

  async update(id: string, updateDto: UpdateQualityDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.qualities).where(eq(schema.qualities.id, id));
      if (existing.length === 0) throw new NotFoundException('Quality not found');

      const existingRecord = existing[0];
      const targetScope = updateDto.customer_scope !== undefined ? updateDto.customer_scope : (existingRecord.customer_scope || 'GLOBAL');

      let targetCustomerIds: string[] | undefined = undefined;
      if (updateDto.customer_ids !== undefined) {
        targetCustomerIds = Array.from(new Set(updateDto.customer_ids.filter(Boolean)));
      } else if (targetScope === 'CUSTOMER_SPECIFIC') {
        const existingAssignments = await tx
          .select({ customer_id: schema.quality_customers.customer_id })
          .from(schema.quality_customers)
          .where(eq(schema.quality_customers.quality_id, id));
        targetCustomerIds = existingAssignments.map((a) => a.customer_id);
      }

      if (targetScope === 'CUSTOMER_SPECIFIC' && (!targetCustomerIds || targetCustomerIds.length === 0)) {
        throw new BadRequestException('At least one customer must be selected for customer-specific fabric quality.');
      }

      const { customer_ids, ...dataFields } = updateDto;
      const updateData: any = {
        ...dataFields,
        customer_scope: targetScope,
      };

      if (updateData.status !== undefined) {
        updateData.is_active = this.resolveIsActive(updateData.status, updateData.is_active);
        delete updateData.status;
      }
      if (updateData.fabric_type !== undefined) {
        if (updateData.fiber_type === undefined) {
          updateData.fiber_type = updateData.fabric_type ? updateData.fabric_type.trim() : null;
        }
        delete updateData.fabric_type;
      }
      if (updateData.width !== undefined) {
        updateData.width = updateData.width !== null && String(updateData.width).trim() !== '' ? String(updateData.width).trim() : null;
      }
      if (updateData.weight_gsm !== undefined) {
        updateData.weight_gsm = updateData.weight_gsm !== null && String(updateData.weight_gsm).trim() !== '' ? String(updateData.weight_gsm).trim() : null;
      }

      try {
        const result = await tx.update(schema.qualities)
          .set(updateData)
          .where(eq(schema.qualities.id, id))
          .returning();

        if (targetScope === 'GLOBAL') {
          // Remove customer assignments when switching to Global
          await tx.delete(schema.quality_customers).where(eq(schema.quality_customers.quality_id, id));
        } else if (targetScope === 'CUSTOMER_SPECIFIC' && targetCustomerIds !== undefined) {
          // Replace assignments
          await tx.delete(schema.quality_customers).where(eq(schema.quality_customers.quality_id, id));
          for (const cId of targetCustomerIds) {
            await tx.insert(schema.quality_customers).values({
              quality_id: id,
              customer_id: cId,
            });
          }
        }

        const updatedQuality = result[0];

        await this.auditService.logTx(tx, {
          userId,
          action: 'UPDATE_QUALITY',
          entityType: 'qualities',
          entityId: id,
          oldData: existingRecord,
          newData: {
            ...updatedQuality,
            customer_ids: targetScope === 'CUSTOMER_SPECIFIC' ? targetCustomerIds : [],
          },
        });

        return {
          ...updatedQuality,
          customer_ids: targetScope === 'CUSTOMER_SPECIFIC' ? (targetCustomerIds || []) : [],
        };
      } catch (error: any) {
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Quality code/id already exists');
        }
        throw error;
      }
    });
  }

  async deactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.qualities).where(eq(schema.qualities.id, id));
      if (existing.length === 0) throw new NotFoundException('Quality not found');

      const updateData: any = { is_active: false };

      const result = await tx.update(schema.qualities)
        .set(updateData)
        .where(eq(schema.qualities.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DEACTIVATE_QUALITY',
        entityType: 'qualities',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async reactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.qualities).where(eq(schema.qualities.id, id));
      if (existing.length === 0) throw new NotFoundException('Quality not found');

      const updateData: any = { is_active: true };

      const result = await tx.update(schema.qualities)
        .set(updateData)
        .where(eq(schema.qualities.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'REACTIVATE_QUALITY',
        entityType: 'qualities',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async remove(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.qualities).where(eq(schema.qualities.id, id));
      if (existing.length === 0) throw new NotFoundException('Quality not found');

      // Check references across inward_lots, lab_trials, recipes
      const [inwardLots, labTrials, recipesRows] = await Promise.all([
        tx.select({ id: inwardSchema.inward_lots.id }).from(inwardSchema.inward_lots).where(eq(inwardSchema.inward_lots.quality_id, id)),
        tx.select({ id: labSchema.lab_trials.id }).from(labSchema.lab_trials).where(eq(labSchema.lab_trials.quality_id, id)),
        tx.select({ id: recipesSchema.recipes.id }).from(recipesSchema.recipes).where(eq(recipesSchema.recipes.quality_id, id)),
      ]);

      const refCounts: string[] = [];
      if (inwardLots.length > 0) refCounts.push(`${inwardLots.length} inward lot(s)`);
      if (labTrials.length > 0) refCounts.push(`${labTrials.length} lab trial(s)`);
      if (recipesRows.length > 0) refCounts.push(`${recipesRows.length} recipe(s)`);

      if (refCounts.length > 0) {
        throw new ConflictException(
          `Cannot delete fabric quality because it is referenced by ${refCounts.join(', ')}. Deactivate it instead.`
        );
      }

      const result = await tx.delete(schema.qualities).where(eq(schema.qualities.id, id)).returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DELETE_QUALITY',
        entityType: 'qualities',
        entityId: id,
        oldData: existing[0],
        newData: null,
      });

      return { success: true, message: 'Fabric quality deleted successfully', deleted: result[0] };
    });
  }

  // ==========================================
  // FABRIC TYPES MASTER DATA
  // ==========================================

  async findAllFabricTypes() {
    const defaultFabricTypes = [
      { id: '1', type_name: 'Polyester' },
      { id: '2', type_name: 'Cotton' },
      { id: '3', type_name: 'Viscose' },
      { id: '4', type_name: 'Nylon' },
      { id: '5', type_name: 'Silk' },
      { id: '6', type_name: 'Blend' },
      { id: '7', type_name: 'Acrylic' },
    ];

    try {
      const records = await this.db
        .select()
        .from(schema.fabricTypes)
        .where(eq(schema.fabricTypes.is_active, true))
        .orderBy(schema.fabricTypes.type_name);

      if (!records || records.length === 0) {
        return defaultFabricTypes;
      }
      return records;
    } catch {
      return defaultFabricTypes;
    }
  }

  async createFabricType(typeName: string, description?: string, userId?: string) {
    if (!typeName || !typeName.trim()) {
      throw new BadRequestException('Fabric type name cannot be empty');
    }

    const trimmed = typeName.trim();
    if (trimmed.length > 64) {
      throw new BadRequestException('Fabric type name must be 64 characters or fewer');
    }

    try {
      const existing = await this.db
        .select()
        .from(schema.fabricTypes)
        .where(sql`UPPER(${schema.fabricTypes.type_name}) = ${trimmed.toUpperCase()}`);

      if (existing.length > 0) {
        throw new ConflictException(`Fabric type "${trimmed}" already exists`);
      }

      const result = await this.db
        .insert(schema.fabricTypes)
        .values({
          type_name: trimmed,
          description: description?.trim() || null,
        })
        .returning();

      if (userId) {
        try {
          await this.auditService.logTx(this.db as any, {
            userId,
            action: 'CREATE_FABRIC_TYPE',
            entityType: 'fabric_types',
            entityId: result[0].id,
            newData: result[0],
          });
        } catch {}
      }

      return result[0];
    } catch (error: any) {
      if (error instanceof ConflictException || error instanceof BadRequestException) {
        throw error;
      }
      if (pgErrorCode(error) === '23505') {
        throw new ConflictException(`Fabric type "${trimmed}" already exists`);
      }
      throw error;
    }
  }
}
