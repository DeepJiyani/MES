import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/masters.schema';
import { eq, sql, and, desc } from 'drizzle-orm';
import { CreateWeaverDto } from './dto/create-weaver.dto';
import { UpdateWeaverDto } from './dto/update-weaver.dto';
import { BulkImportWeaversDto } from './dto/bulk-import-weaver.dto';
import { AuditService } from '../audit/audit.service';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

import * as inwardSchema from '../drizzle/schema/inward.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as labSchema from '../drizzle/schema/lab.schema';
import { pgErrorCode } from '../common/utils/pg-error';

@Injectable()
export class WeaversService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema & typeof inwardSchema & typeof recipesSchema & typeof labSchema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS weaver_code_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`ALTER TABLE weavers ALTER COLUMN quality_rating TYPE VARCHAR(16);`);

      // Initialize loom_types master table
      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS loom_types (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          type_name varchar(64) NOT NULL UNIQUE,
          description text,
          is_active boolean DEFAULT true,
          created_at timestamptz NOT NULL DEFAULT now()
        );
      `);
      const defaultLoomTypes = ['RAPPIER', 'AIRJET', 'WATERJET', 'PROJECTILE', 'SHUTTLE', 'AUTO_LOOM'];
      for (const lt of defaultLoomTypes) {
        await this.db.execute(sql`
          INSERT INTO loom_types (type_name)
          VALUES (${lt})
          ON CONFLICT (type_name) DO NOTHING;
        `);
      }

      // Initialize quality_ratings master table
      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS quality_ratings (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          rating_name varchar(32) NOT NULL UNIQUE,
          description text,
          is_active boolean DEFAULT true,
          created_at timestamptz NOT NULL DEFAULT now()
        );
      `);
      const defaultRatings = ['A+', 'A', 'B+', 'B', 'C'];
      for (const qr of defaultRatings) {
        await this.db.execute(sql`
          INSERT INTO quality_ratings (rating_name)
          VALUES (${qr})
          ON CONFLICT (rating_name) DO NOTHING;
        `);
      }
    } catch (err) {
      console.error('Failed to initialize weaver schema/loom_types/quality_ratings:', err);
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

  async create(createDto: CreateWeaverDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      try {
        const seqResult = await tx.execute(sql`SELECT 'WVR-' || lpad(nextval('weaver_code_seq')::text, 6, '0') as code`);
        const generatedCode = (seqResult[0] as any).code as string;

        const { status, is_active, ...rest } = createDto;
        const isActive = this.resolveIsActive(status, is_active);

        const payload = {
          ...rest,
          weaver_code: generatedCode,
          is_active: isActive,
        };

        const result = await tx.insert(schema.weavers).values(payload as any).returning();
        await this.auditService.logTx(tx, {
          userId,
          action: 'CREATE_WEAVER',
          entityType: 'weavers',
          entityId: result[0].id,
          newData: result[0],
        });
        return result[0];
      } catch (error: any) {
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Weaver code/id already exists');
        }
        throw error;
      }
    });
  }

  async bulkImport(dto: BulkImportWeaversDto, userId: string) {
    if (!dto.records || dto.records.length === 0) {
      throw new BadRequestException('No weaver records provided for import');
    }

    const existing = await this.db
      .select({
        id: schema.weavers.id,
        weaver_code: schema.weavers.weaver_code,
        weaver_name: schema.weavers.weaver_name,
      })
      .from(schema.weavers);

    const existingCodeSet = new Set<string>();
    const existingNameSet = new Set<string>();

    for (const w of existing) {
      if (w.weaver_code) existingCodeSet.add(w.weaver_code.trim().toUpperCase());
      if (w.weaver_name) existingNameSet.add(w.weaver_name.trim().toUpperCase());
    }

    const seenInBatchCode = new Set<string>();
    const seenInBatchName = new Set<string>();

    const imported: { rowNumber: number; code: string; name: string }[] = [];
    const skipped: { rowNumber: number; name: string; reason: string }[] = [];
    const failed: { rowNumber: number; name: string; error: string }[] = [];

    for (let i = 0; i < dto.records.length; i++) {
      const row = dto.records[i];
      const rowNumber = row.row_number || (i + 2);
      const rawName = row.weaver_name?.trim();

      if (!rawName) {
        failed.push({
          rowNumber,
          name: '',
          error: 'Required field "Weaver Name" is missing or empty',
        });
        continue;
      }

      const upperName = rawName.toUpperCase();
      const rawCode = row.weaver_code?.trim();
      const upperCode = rawCode ? rawCode.toUpperCase() : null;

      // Check duplicate within this import file first
      if (seenInBatchName.has(upperName)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Duplicate weaver name "${rawName}" within the import file`,
        });
        continue;
      }

      if (upperCode && seenInBatchCode.has(upperCode)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Duplicate weaver code "${rawCode}" within the import file`,
        });
        continue;
      }

      // Check duplicate in database
      if (existingNameSet.has(upperName)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Weaver with name "${rawName}" already exists in database`,
        });
        continue;
      }

      if (upperCode && existingCodeSet.has(upperCode)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Weaver code "${rawCode}" already exists in database`,
        });
        continue;
      }

      seenInBatchName.add(upperName);
      if (upperCode) seenInBatchCode.add(upperCode);

      try {
        await this.db.transaction(async (tx) => {
          let code = rawCode;
          if (!code) {
            const seqResult = await tx.execute(sql`SELECT 'WVR-' || lpad(nextval('weaver_code_seq')::text, 6, '0') as code`);
            code = (seqResult[0] as any).code as string;
          }

          const isActive = this.resolveIsActive(row.status, row.is_active);

          const payload = {
            weaver_code: code,
            weaver_name: rawName,
            loom_type: row.loom_type?.trim() || null,
            city_cluster: row.city_cluster?.trim() || null,
            specialties: row.specialties?.trim() || null,
            quality_rating: row.quality_rating?.trim() || null,
            notes: row.notes?.trim() || null,
            is_active: isActive,
          };

          const result = await tx.insert(schema.weavers).values(payload as any).returning();
          const created = result[0];

          await this.auditService.logTx(tx, {
            userId,
            action: 'CREATE_WEAVER',
            entityType: 'weavers',
            entityId: created.id,
            newData: created,
          });

          existingNameSet.add(upperName);
          existingCodeSet.add(created.weaver_code.trim().toUpperCase());

          imported.push({
            rowNumber,
            code: created.weaver_code,
            name: created.weaver_name,
          });
        });
      } catch (err: any) {
        if (pgErrorCode(err) === '23505') {
          skipped.push({
            rowNumber,
            name: rawName,
            reason: `Database constraint violation (duplicate weaver code): ${err.detail || err.message}`,
          });
        } else {
          failed.push({
            rowNumber,
            name: rawName,
            error: err.message || 'Failed to create weaver record',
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
      return this.db.select().from(schema.weavers).orderBy(schema.weavers.weaver_name);
    }

    const { page, pageSize, offset } = getPaginationParams(query);
    const conditions: any[] = [];

    if (query?.status === 'ACTIVE') {
      conditions.push(eq(schema.weavers.is_active, true));
    } else if (query?.status === 'DEACTIVATED') {
      conditions.push(eq(schema.weavers.is_active, false));
    }

    if (query?.search && query.search.trim()) {
      const s = `%${query.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(${schema.weavers.weaver_code}) LIKE ${s} OR
          LOWER(${schema.weavers.weaver_name}) LIKE ${s} OR
          LOWER(COALESCE(${schema.weavers.city_cluster}, '')) LIKE ${s} OR
          LOWER(COALESCE(${schema.weavers.loom_type}, '')) LIKE ${s}
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.weavers)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select()
      .from(schema.weavers)
      .where(whereClause)
      .orderBy(desc(schema.weavers.created_at), desc(schema.weavers.id))
      .limit(pageSize)
      .offset(offset);

    return buildPaginatedResult(rows, total, page, pageSize);
  }

  async findOne(id: string) {
    const result = await this.db.select().from(schema.weavers).where(eq(schema.weavers.id, id));
    if (result.length === 0) throw new NotFoundException('Weaver not found');
    return result[0];
  }

  async update(id: string, updateDto: UpdateWeaverDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.weavers).where(eq(schema.weavers.id, id));
      if (existing.length === 0) throw new NotFoundException('Weaver not found');

      const updateData: any = { ...updateDto };
      if (updateData.status !== undefined) {
        updateData.is_active = this.resolveIsActive(updateData.status, updateData.is_active);
        delete updateData.status;
      }
      updateData.updated_at = new Date();

      try {
        const result = await tx.update(schema.weavers)
          .set(updateData)
          .where(eq(schema.weavers.id, id))
          .returning();

        await this.auditService.logTx(tx, {
          userId,
          action: 'UPDATE_WEAVER',
          entityType: 'weavers',
          entityId: id,
          oldData: existing[0],
          newData: result[0],
        });

        return result[0];
      } catch (error: any) {
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Weaver code/id already exists');
        }
        throw error;
      }
    });
  }

  async deactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.weavers).where(eq(schema.weavers.id, id));
      if (existing.length === 0) throw new NotFoundException('Weaver not found');

      const updateData: any = { is_active: false };
      updateData.updated_at = new Date();

      const result = await tx.update(schema.weavers)
        .set(updateData)
        .where(eq(schema.weavers.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DEACTIVATE_WEAVER',
        entityType: 'weavers',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async reactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.weavers).where(eq(schema.weavers.id, id));
      if (existing.length === 0) throw new NotFoundException('Weaver not found');

      const updateData: any = { is_active: true };
      updateData.updated_at = new Date();

      const result = await tx.update(schema.weavers)
        .set(updateData)
        .where(eq(schema.weavers.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'REACTIVATE_WEAVER',
        entityType: 'weavers',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async remove(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.weavers).where(eq(schema.weavers.id, id));
      if (existing.length === 0) throw new NotFoundException('Weaver not found');

      // Check references across inward_lots, recipes, lab_trials
      const [inwardLots, recipesRows, labTrials] = await Promise.all([
        tx.select({ id: inwardSchema.inward_lots.id }).from(inwardSchema.inward_lots).where(eq(inwardSchema.inward_lots.weaver_id, id)),
        tx.select({ id: recipesSchema.recipes.id }).from(recipesSchema.recipes).where(eq(recipesSchema.recipes.weaver_id, id)),
        tx.select({ id: labSchema.lab_trials.id }).from(labSchema.lab_trials).where(eq(labSchema.lab_trials.weaver_id, id)),
      ]);

      const refCounts: string[] = [];
      if (inwardLots.length > 0) refCounts.push(`${inwardLots.length} inward lot(s)`);
      if (recipesRows.length > 0) refCounts.push(`${recipesRows.length} recipe(s)`);
      if (labTrials.length > 0) refCounts.push(`${labTrials.length} lab trial(s)`);

      if (refCounts.length > 0) {
        throw new ConflictException(
          `Cannot delete weaver because it is referenced by ${refCounts.join(', ')}. Deactivate it instead.`
        );
      }

      const result = await tx.delete(schema.weavers).where(eq(schema.weavers.id, id)).returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DELETE_WEAVER',
        entityType: 'weavers',
        entityId: id,
        oldData: existing[0],
        newData: null,
      });

      return { success: true, message: 'Weaver deleted successfully', deleted: result[0] };
    });
  }

  // ==========================================
  // LOOM TYPES MASTER DATA
  // ==========================================

  async findAllLoomTypes() {
    const defaultLoomTypes = [
      { id: '1', type_name: 'RAPPIER' },
      { id: '2', type_name: 'AIRJET' },
      { id: '3', type_name: 'WATERJET' },
      { id: '4', type_name: 'PROJECTILE' },
      { id: '5', type_name: 'SHUTTLE' },
      { id: '6', type_name: 'AUTO_LOOM' },
    ];

    try {
      const records = await this.db
        .select()
        .from(schema.loomTypes)
        .where(eq(schema.loomTypes.is_active, true))
        .orderBy(schema.loomTypes.type_name);

      if (!records || records.length === 0) {
        return defaultLoomTypes;
      }
      return records;
    } catch {
      return defaultLoomTypes;
    }
  }

  async createLoomType(typeName: string, description?: string, userId?: string) {
    if (!typeName || !typeName.trim()) {
      throw new BadRequestException('Loom type name cannot be empty');
    }

    const trimmed = typeName.trim();
    if (trimmed.length > 64) {
      throw new BadRequestException('Loom type name must be 64 characters or fewer');
    }

    const normalized = trimmed.toUpperCase().replace(/\s+/g, '_');

    try {
      const existing = await this.db
        .select()
        .from(schema.loomTypes)
        .where(sql`UPPER(${schema.loomTypes.type_name}) = ${normalized}`);

      if (existing.length > 0) {
        throw new ConflictException(`Loom type "${normalized}" already exists`);
      }

      const result = await this.db
        .insert(schema.loomTypes)
        .values({
          type_name: normalized,
          description: description?.trim() || null,
        })
        .returning();

      if (userId) {
        try {
          await this.auditService.logTx(this.db as any, {
            userId,
            action: 'CREATE_LOOM_TYPE',
            entityType: 'loom_types',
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
        throw new ConflictException(`Loom type "${normalized}" already exists`);
      }
      throw error;
    }
  }

  // ==========================================
  // QUALITY RATINGS MASTER DATA
  // ==========================================

  async findAllQualityRatings() {
    const defaultRatings = [
      { id: '1', rating_name: 'A+' },
      { id: '2', rating_name: 'A' },
      { id: '3', rating_name: 'B+' },
      { id: '4', rating_name: 'B' },
      { id: '5', rating_name: 'C' },
    ];

    try {
      const records = await this.db
        .select()
        .from(schema.qualityRatings)
        .where(eq(schema.qualityRatings.is_active, true))
        .orderBy(schema.qualityRatings.rating_name);

      if (!records || records.length === 0) {
        return defaultRatings;
      }
      return records;
    } catch {
      return defaultRatings;
    }
  }

  async createQualityRating(ratingName: string, description?: string, userId?: string) {
    if (!ratingName || !ratingName.trim()) {
      throw new BadRequestException('Quality rating name cannot be empty');
    }

    const trimmed = ratingName.trim();
    if (trimmed.length > 32) {
      throw new BadRequestException('Quality rating name must be 32 characters or fewer');
    }

    try {
      const existing = await this.db
        .select()
        .from(schema.qualityRatings)
        .where(sql`UPPER(${schema.qualityRatings.rating_name}) = ${trimmed.toUpperCase()}`);

      if (existing.length > 0) {
        throw new ConflictException(`Quality rating "${trimmed}" already exists`);
      }

      const result = await this.db
        .insert(schema.qualityRatings)
        .values({
          rating_name: trimmed,
          description: description?.trim() || null,
        })
        .returning();

      if (userId) {
        try {
          await this.auditService.logTx(this.db as any, {
            userId,
            action: 'CREATE_QUALITY_RATING',
            entityType: 'quality_ratings',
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
        throw new ConflictException(`Quality rating "${trimmed}" already exists`);
      }
      throw error;
    }
  }
}
