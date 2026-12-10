import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/masters.schema';
import { eq, sql, and, desc } from 'drizzle-orm';
import { CreateColorDto } from './dto/create-color.dto';
import { UpdateColorDto } from './dto/update-color.dto';
import { BulkImportColorsDto } from './dto/bulk-import-color.dto';
import { AuditService } from '../audit/audit.service';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

import * as inwardSchema from '../drizzle/schema/inward.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as labSchema from '../drizzle/schema/lab.schema';
import { pgErrorCode } from '../common/utils/pg-error';

@Injectable()
export class ColorsService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema & typeof inwardSchema & typeof recipesSchema & typeof labSchema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS color_code_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`ALTER TABLE colors ADD COLUMN IF NOT EXISTS color_group varchar(64);`);
      await this.db.execute(sql`ALTER TABLE colors ADD COLUMN IF NOT EXISTS unit varchar(32) DEFAULT 'KG';`);
    } catch (err) {
      console.error('Failed to initialize color_code_seq:', err);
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

  async create(createDto: CreateColorDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      try {
        let code = createDto.color_code?.trim();
        if (!code) {
          const seqResult = await tx.execute(sql`SELECT 'CLR-' || lpad(nextval('color_code_seq')::text, 6, '0') as code`);
          code = (seqResult[0] as any).code as string;
        }

        const isActive = this.resolveIsActive(createDto.status, createDto.is_active);

        const payload = {
          color_code: code,
          color_name: createDto.color_name.trim(),
          color_group: createDto.color_group?.trim() || null,
          unit: createDto.unit?.trim() || 'KG',
          description: createDto.description?.trim() || null,
          is_active: isActive,
        };

        const result = await tx.insert(schema.colors).values(payload as any).returning();
        await this.auditService.logTx(tx, {
          userId,
          action: 'CREATE_COLOR',
          entityType: 'colors',
          entityId: result[0].id,
          newData: result[0],
        });
        return result[0];
      } catch (error: any) {
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Color code/id already exists');
        }
        throw error;
      }
    });
  }

  async bulkImport(dto: BulkImportColorsDto, userId: string) {
    if (!dto.records || dto.records.length === 0) {
      throw new BadRequestException('No color records provided for import');
    }

    const existing = await this.db
      .select({
        id: schema.colors.id,
        color_code: schema.colors.color_code,
        color_name: schema.colors.color_name,
      })
      .from(schema.colors);

    const existingCodeSet = new Set<string>();
    const existingNameSet = new Set<string>();

    for (const c of existing) {
      if (c.color_code) existingCodeSet.add(c.color_code.trim().toUpperCase());
      if (c.color_name) existingNameSet.add(c.color_name.trim().toUpperCase());
    }

    const seenInBatchCode = new Set<string>();
    const seenInBatchName = new Set<string>();

    const imported: { rowNumber: number; code: string; name: string }[] = [];
    const skipped: { rowNumber: number; name: string; reason: string }[] = [];
    const failed: { rowNumber: number; name: string; error: string }[] = [];

    for (let i = 0; i < dto.records.length; i++) {
      const row = dto.records[i];
      const rowNumber = row.row_number || (i + 2);
      const rawName = row.color_name?.trim();

      if (!rawName) {
        failed.push({
          rowNumber,
          name: '',
          error: 'Required field "Color Name" is missing or empty',
        });
        continue;
      }

      const upperName = rawName.toUpperCase();
      const rawCode = row.color_code?.trim();
      const upperCode = rawCode ? rawCode.toUpperCase() : null;

      // Check duplicate within this import file first
      if (seenInBatchName.has(upperName)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Duplicate color name "${rawName}" within the import file`,
        });
        continue;
      }

      if (upperCode && seenInBatchCode.has(upperCode)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Duplicate color code "${rawCode}" within the import file`,
        });
        continue;
      }

      // Check duplicate in database
      if (existingNameSet.has(upperName)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Color with name "${rawName}" already exists in database`,
        });
        continue;
      }

      if (upperCode && existingCodeSet.has(upperCode)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Color code "${rawCode}" already exists in database`,
        });
        continue;
      }

      seenInBatchName.add(upperName);
      if (upperCode) seenInBatchCode.add(upperCode);

      try {
        await this.db.transaction(async (tx) => {
          let code = rawCode;
          if (!code) {
            const seqResult = await tx.execute(sql`SELECT 'CLR-' || lpad(nextval('color_code_seq')::text, 6, '0') as code`);
            code = (seqResult[0] as any).code as string;
          }

          const isActive = this.resolveIsActive(row.status, row.is_active);

          const payload = {
            color_code: code,
            color_name: rawName,
            color_group: row.color_group?.trim() || null,
            unit: row.unit?.trim() || 'KG',
            description: row.description?.trim() || null,
            is_active: isActive,
          };

          const result = await tx.insert(schema.colors).values(payload as any).returning();
          const created = result[0];

          await this.auditService.logTx(tx, {
            userId,
            action: 'CREATE_COLOR',
            entityType: 'colors',
            entityId: created.id,
            newData: created,
          });

          existingNameSet.add(upperName);
          existingCodeSet.add(created.color_code.trim().toUpperCase());

          imported.push({
            rowNumber,
            code: created.color_code,
            name: created.color_name,
          });
        });
      } catch (err: any) {
        if (pgErrorCode(err) === '23505') {
          skipped.push({
            rowNumber,
            name: rawName,
            reason: `Database constraint violation (duplicate color code): ${err.detail || err.message}`,
          });
        } else {
          failed.push({
            rowNumber,
            name: rawName,
            error: err.message || 'Failed to create color record',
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
      return this.db.select().from(schema.colors).orderBy(schema.colors.color_name);
    }

    const { page, pageSize, offset } = getPaginationParams(query);
    const conditions: any[] = [];

    if (query?.status === 'ACTIVE') {
      conditions.push(eq(schema.colors.is_active, true));
    } else if (query?.status === 'DEACTIVATED') {
      conditions.push(eq(schema.colors.is_active, false));
    }

    if (query?.search && query.search.trim()) {
      const s = `%${query.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(${schema.colors.color_code}) LIKE ${s} OR
          LOWER(${schema.colors.color_name}) LIKE ${s} OR
          LOWER(COALESCE(${schema.colors.color_group}, '')) LIKE ${s} OR
          LOWER(COALESCE(${schema.colors.unit}, '')) LIKE ${s}
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.colors)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select()
      .from(schema.colors)
      .where(whereClause)
      .orderBy(desc(schema.colors.id))
      .limit(pageSize)
      .offset(offset);

    return buildPaginatedResult(rows, total, page, pageSize);
  }

  async findOne(id: string) {
    const result = await this.db.select().from(schema.colors).where(eq(schema.colors.id, id));
    if (result.length === 0) throw new NotFoundException('Color not found');
    return result[0];
  }

  async update(id: string, updateDto: UpdateColorDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.colors).where(eq(schema.colors.id, id));
      if (existing.length === 0) throw new NotFoundException('Color not found');

      const updateData: any = { ...updateDto };
      if (updateDto.status !== undefined) {
        updateData.is_active = this.resolveIsActive(updateDto.status, updateDto.is_active);
        delete updateData.status;
      }
      if (updateDto.color_code !== undefined) {
        updateData.color_code = updateDto.color_code ? updateDto.color_code.trim() : existing[0].color_code;
      }
      if (updateDto.color_name !== undefined) {
        updateData.color_name = updateDto.color_name.trim();
      }
      if (updateDto.color_group !== undefined) {
        updateData.color_group = updateDto.color_group ? updateDto.color_group.trim() : null;
      }
      if (updateDto.unit !== undefined) {
        updateData.unit = updateDto.unit ? updateDto.unit.trim() : 'KG';
      }

      try {
        const result = await tx.update(schema.colors)
          .set(updateData)
          .where(eq(schema.colors.id, id))
          .returning();

        await this.auditService.logTx(tx, {
          userId,
          action: 'UPDATE_COLOR',
          entityType: 'colors',
          entityId: id,
          oldData: existing[0],
          newData: result[0],
        });

        return result[0];
      } catch (error: any) {
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Color code/id already exists');
        }
        throw error;
      }
    });
  }

  async deactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.colors).where(eq(schema.colors.id, id));
      if (existing.length === 0) throw new NotFoundException('Color not found');

      const updateData: any = { is_active: false };

      const result = await tx.update(schema.colors)
        .set(updateData)
        .where(eq(schema.colors.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DEACTIVATE_COLOR',
        entityType: 'colors',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async reactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.colors).where(eq(schema.colors.id, id));
      if (existing.length === 0) throw new NotFoundException('Color not found');

      const updateData: any = { is_active: true };

      const result = await tx.update(schema.colors)
        .set(updateData)
        .where(eq(schema.colors.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'REACTIVATE_COLOR',
        entityType: 'colors',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async remove(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.colors).where(eq(schema.colors.id, id));
      if (existing.length === 0) throw new NotFoundException('Color not found');

      // Check references across shade_splits, lab_trials, recipes, recipe_colors
      const [shadeSplits, labTrials, recipesRows, recipeColorsRows] = await Promise.all([
        tx.select({ id: inwardSchema.shade_splits.id }).from(inwardSchema.shade_splits).where(eq(inwardSchema.shade_splits.color_id, id)),
        tx.select({ id: labSchema.lab_trials.id }).from(labSchema.lab_trials).where(eq(labSchema.lab_trials.color_id, id)),
        tx.select({ id: recipesSchema.recipes.id }).from(recipesSchema.recipes).where(eq(recipesSchema.recipes.color_id, id)),
        tx.select({ id: recipesSchema.recipe_colors.id }).from(recipesSchema.recipe_colors).where(eq(recipesSchema.recipe_colors.color_id, id)),
      ]);

      const refCounts: string[] = [];
      if (shadeSplits.length > 0) refCounts.push(`${shadeSplits.length} shade split(s)`);
      if (labTrials.length > 0) refCounts.push(`${labTrials.length} lab trial(s)`);
      if (recipesRows.length > 0) refCounts.push(`${recipesRows.length} recipe(s)`);
      if (recipeColorsRows.length > 0) refCounts.push(`${recipeColorsRows.length} process step color(s)`);

      if (refCounts.length > 0) {
        throw new ConflictException(
          `Cannot delete color because it is referenced by ${refCounts.join(', ')}. Deactivate it instead.`
        );
      }

      const result = await tx.delete(schema.colors).where(eq(schema.colors.id, id)).returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DELETE_COLOR',
        entityType: 'colors',
        entityId: id,
        oldData: existing[0],
        newData: null,
      });

      return { success: true, message: 'Color deleted successfully', deleted: result[0] };
    });
  }
}
