import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/chemicals.schema';
import { eq, sql, and, desc } from 'drizzle-orm';
import { CreateChemicalDto } from './dto/create-chemical.dto';
import { UpdateChemicalDto } from './dto/update-chemical.dto';
import { BulkImportChemicalsDto } from './dto/bulk-import-chemical.dto';
import { AuditService } from '../audit/audit.service';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

import * as recipesSchema from '../drizzle/schema/recipes.schema';
import { pgErrorCode } from '../common/utils/pg-error';

@Injectable()
export class ChemicalsService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema & typeof recipesSchema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS chemical_code_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`ALTER TABLE chemicals ADD COLUMN IF NOT EXISTS color_code varchar(32);`);
      await this.db.execute(sql`ALTER TABLE chemicals ADD COLUMN IF NOT EXISTS chemical_group varchar(255);`);
      await this.db.execute(sql`ALTER TABLE chemicals ALTER COLUMN chemical_group TYPE varchar(255);`);
      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS chemical_units (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          unit_name varchar(32) NOT NULL UNIQUE,
          description varchar(255),
          is_active boolean DEFAULT true,
          created_at timestamptz NOT NULL DEFAULT now()
        );
      `);
      const defaultUnits = ['%', 'ml/Kg', 'ml/ml', 'g/L', 'KG', 'kg', 'L', 'mL'];
      for (const u of defaultUnits) {
        await this.db.execute(sql`
          INSERT INTO chemical_units (unit_name)
          VALUES (${u})
          ON CONFLICT (unit_name) DO NOTHING;
        `);
      }
    } catch (err) {
      console.error('Failed to initialize chemicals table/sequence/units:', err);
    }
  }

  async findAllUnits() {
    const defaultUnits = [
      { id: '1', unit_name: '%' },
      { id: '2', unit_name: 'ml/Kg' },
      { id: '3', unit_name: 'ml/ml' },
      { id: '4', unit_name: 'g/L' },
      { id: '5', unit_name: 'KG' },
      { id: '6', unit_name: 'kg' },
      { id: '7', unit_name: 'L' },
      { id: '8', unit_name: 'mL' },
    ];

    try {
      const records = await this.db
        .select()
        .from(schema.chemicalUnits)
        .where(eq(schema.chemicalUnits.is_active, true))
        .orderBy(schema.chemicalUnits.created_at);

      if (!records || records.length === 0) {
        return defaultUnits;
      }
      return records;
    } catch {
      return defaultUnits;
    }
  }

  async createUnit(unitName: string, description?: string, userId?: string) {
    if (!unitName || !unitName.trim()) {
      throw new BadRequestException('Unit name cannot be empty');
    }

    const trimmed = unitName.trim();
    if (trimmed.length > 32) {
      throw new BadRequestException('Unit name must be 32 characters or fewer');
    }

    try {
      const existing = await this.db
        .select()
        .from(schema.chemicalUnits)
        .where(sql`UPPER(${schema.chemicalUnits.unit_name}) = ${trimmed.toUpperCase()}`);

      if (existing.length > 0) {
        throw new ConflictException(`Unit "${trimmed}" already exists`);
      }

      const result = await this.db
        .insert(schema.chemicalUnits)
        .values({
          unit_name: trimmed,
          description: description?.trim() || null,
        })
        .returning();

      if (userId) {
        try {
          await this.auditService.logTx(this.db as any, {
            userId,
            action: 'CREATE_CHEMICAL_UNIT',
            entityType: 'chemical_units',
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
        throw new ConflictException(`Unit "${trimmed}" already exists`);
      }
      throw error;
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

  async create(createDto: CreateChemicalDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      try {
        let code = createDto.chemical_code?.trim();
        if (!code) {
          const seqResult = await tx.execute(sql`SELECT 'CHM-' || lpad(nextval('chemical_code_seq')::text, 6, '0') as code`);
          code = (seqResult[0] as any).code as string;
        }

        let chemGroup: string | null = null;
        if (Array.isArray(createDto.chemical_group)) {
          chemGroup = createDto.chemical_group.map((g) => String(g).trim()).filter(Boolean).join(', ') || null;
        } else if (typeof createDto.chemical_group === 'string') {
          chemGroup = createDto.chemical_group.trim() || null;
        }

        const isActive = this.resolveIsActive(createDto.status, createDto.is_active);

        const payload = {
          chemical_code: code,
          chemical_name: createDto.chemical_name.trim(),
          chemical_group: chemGroup,
          unit: createDto.unit?.trim() || 'KG',
          visual_icon: createDto.visual_icon?.trim() || null,
          color_tag: createDto.color_tag?.trim() || null,
          color_code: createDto.color_code?.trim() || null,
          is_active: isActive,
        };

        const result = await tx.insert(schema.chemicals).values(payload as any).returning();
        await this.auditService.logTx(tx, {
          userId,
          action: 'CREATE_CHEMICAL',
          entityType: 'chemicals',
          entityId: result[0].id,
          newData: result[0],
        });
        return result[0];
      } catch (error: any) {
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Chemical code/id already exists');
        }
        throw error;
      }
    });
  }

  async bulkImport(dto: BulkImportChemicalsDto, userId: string) {
    if (!dto.records || dto.records.length === 0) {
      throw new BadRequestException('No chemical records provided for import');
    }

    const existing = await this.db
      .select({
        id: schema.chemicals.id,
        chemical_code: schema.chemicals.chemical_code,
        chemical_name: schema.chemicals.chemical_name,
      })
      .from(schema.chemicals);

    const existingCodeSet = new Set<string>();
    const existingNameSet = new Set<string>();

    for (const c of existing) {
      if (c.chemical_code) existingCodeSet.add(c.chemical_code.trim().toUpperCase());
      if (c.chemical_name) existingNameSet.add(c.chemical_name.trim().toUpperCase());
    }

    const seenInBatchCode = new Set<string>();
    const seenInBatchName = new Set<string>();

    const imported: { rowNumber: number; code: string; name: string }[] = [];
    const skipped: { rowNumber: number; name: string; reason: string }[] = [];
    const failed: { rowNumber: number; name: string; error: string }[] = [];

    for (let i = 0; i < dto.records.length; i++) {
      const row = dto.records[i];
      const rowNumber = row.row_number || (i + 2);
      const rawName = row.chemical_name?.trim();

      if (!rawName) {
        failed.push({
          rowNumber,
          name: '',
          error: 'Required field "Chemical Name" is missing or empty',
        });
        continue;
      }

      const upperName = rawName.toUpperCase();
      const rawCode = row.chemical_code?.trim();
      const upperCode = rawCode ? rawCode.toUpperCase() : null;

      // Check duplicate within this import file first
      if (seenInBatchName.has(upperName)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Duplicate chemical name "${rawName}" within the import file`,
        });
        continue;
      }

      if (upperCode && seenInBatchCode.has(upperCode)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Duplicate chemical code "${rawCode}" within the import file`,
        });
        continue;
      }

      // Check duplicate in database
      if (existingNameSet.has(upperName)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Chemical with name "${rawName}" already exists in database`,
        });
        continue;
      }

      if (upperCode && existingCodeSet.has(upperCode)) {
        skipped.push({
          rowNumber,
          name: rawName,
          reason: `Chemical code "${rawCode}" already exists in database`,
        });
        continue;
      }

      // Validate color_code hex format if provided
      let validColorCode: string | null = null;
      if (row.color_code && row.color_code.trim()) {
        const trimmedColor = row.color_code.trim();
        if (!/^#[0-9A-Fa-f]{6}$/.test(trimmedColor)) {
          failed.push({
            rowNumber,
            name: rawName,
            error: `Invalid color_code "${trimmedColor}". Must be a 6-character hex code (e.g. #FF0000)`,
          });
          continue;
        }
        validColorCode = trimmedColor;
      }

      seenInBatchName.add(upperName);
      if (upperCode) seenInBatchCode.add(upperCode);

      try {
        await this.db.transaction(async (tx) => {
          let code = rawCode;
          if (!code) {
            const seqResult = await tx.execute(sql`SELECT 'CHM-' || lpad(nextval('chemical_code_seq')::text, 6, '0') as code`);
            code = (seqResult[0] as any).code as string;
          }

          let chemGroup: string | null = null;
          if (Array.isArray(row.chemical_group)) {
            chemGroup = row.chemical_group.map((g) => String(g).trim()).filter(Boolean).join(', ') || null;
          } else if (typeof row.chemical_group === 'string') {
            chemGroup = row.chemical_group.trim() || null;
          }

          const isActive = this.resolveIsActive(row.status, row.is_active);

          const payload = {
            chemical_code: code,
            chemical_name: rawName,
            chemical_group: chemGroup,
            unit: row.unit?.trim() || 'KG',
            visual_icon: row.visual_icon?.trim() || null,
            color_tag: row.color_tag?.trim() || null,
            color_code: validColorCode,
            is_active: isActive,
          };

          const result = await tx.insert(schema.chemicals).values(payload as any).returning();
          const created = result[0];

          await this.auditService.logTx(tx, {
            userId,
            action: 'CREATE_CHEMICAL',
            entityType: 'chemicals',
            entityId: created.id,
            newData: created,
          });

          existingNameSet.add(upperName);
          existingCodeSet.add(created.chemical_code.trim().toUpperCase());

          imported.push({
            rowNumber,
            code: created.chemical_code,
            name: created.chemical_name,
          });
        });
      } catch (err: any) {
        if (pgErrorCode(err) === '23505') {
          skipped.push({
            rowNumber,
            name: rawName,
            reason: `Database constraint violation (duplicate chemical code): ${err.detail || err.message}`,
          });
        } else {
          failed.push({
            rowNumber,
            name: rawName,
            error: err.message || 'Failed to create chemical record',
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
      return this.db.select().from(schema.chemicals).orderBy(schema.chemicals.chemical_name);
    }

    const { page, pageSize, offset } = getPaginationParams(query);
    const conditions: any[] = [];

    if (query?.status === 'ACTIVE') {
      conditions.push(eq(schema.chemicals.is_active, true));
    } else if (query?.status === 'DEACTIVATED') {
      conditions.push(eq(schema.chemicals.is_active, false));
    }

    if (query?.search && query.search.trim()) {
      const s = `%${query.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(${schema.chemicals.chemical_code}) LIKE ${s} OR
          LOWER(${schema.chemicals.chemical_name}) LIKE ${s} OR
          LOWER(COALESCE(${schema.chemicals.chemical_group}, '')) LIKE ${s} OR
          LOWER(COALESCE(${schema.chemicals.unit}, '')) LIKE ${s}
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.chemicals)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select()
      .from(schema.chemicals)
      .where(whereClause)
      .orderBy(desc(schema.chemicals.id))
      .limit(pageSize)
      .offset(offset);

    return buildPaginatedResult(rows, total, page, pageSize);
  }

  async findOne(id: string) {
    const result = await this.db.select().from(schema.chemicals).where(eq(schema.chemicals.id, id));
    if (result.length === 0) throw new NotFoundException('Chemical not found');
    return result[0];
  }

  async update(id: string, updateDto: UpdateChemicalDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.chemicals).where(eq(schema.chemicals.id, id));
      if (existing.length === 0) throw new NotFoundException('Chemical not found');

      const updateData: any = { ...updateDto };
      if (updateDto.status !== undefined) {
        updateData.is_active = this.resolveIsActive(updateDto.status, updateDto.is_active);
        delete updateData.status;
      }
      if (updateDto.chemical_code !== undefined) {
        updateData.chemical_code = updateDto.chemical_code ? updateDto.chemical_code.trim() : existing[0].chemical_code;
      }
      if (updateDto.chemical_name !== undefined) {
        updateData.chemical_name = updateDto.chemical_name.trim();
      }
      if (updateDto.chemical_group !== undefined) {
        if (Array.isArray(updateDto.chemical_group)) {
          updateData.chemical_group = updateDto.chemical_group.map((g) => String(g).trim()).filter(Boolean).join(', ') || null;
        } else if (typeof updateDto.chemical_group === 'string') {
          updateData.chemical_group = updateDto.chemical_group.trim() || null;
        } else {
          updateData.chemical_group = null;
        }
      }
      if (updateDto.unit !== undefined) {
        updateData.unit = updateDto.unit ? updateDto.unit.trim() : 'KG';
      }
      if (updateDto.color_code !== undefined) {
        updateData.color_code = updateDto.color_code ? updateDto.color_code.trim() : null;
      }
      if (updateDto.color_tag !== undefined) {
        updateData.color_tag = updateDto.color_tag ? updateDto.color_tag.trim() : null;
      }

      try {
        const result = await tx.update(schema.chemicals)
          .set(updateData)
          .where(eq(schema.chemicals.id, id))
          .returning();

        await this.auditService.logTx(tx, {
          userId,
          action: 'UPDATE_CHEMICAL',
          entityType: 'chemicals',
          entityId: id,
          oldData: existing[0],
          newData: result[0],
        });

        return result[0];
      } catch (error: any) {
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Chemical code/id already exists');
        }
        throw error;
      }
    });
  }

  async deactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.chemicals).where(eq(schema.chemicals.id, id));
      if (existing.length === 0) throw new NotFoundException('Chemical not found');

      const updateData: any = { is_active: false };

      const result = await tx.update(schema.chemicals)
        .set(updateData)
        .where(eq(schema.chemicals.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DEACTIVATE_CHEMICAL',
        entityType: 'chemicals',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async reactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.chemicals).where(eq(schema.chemicals.id, id));
      if (existing.length === 0) throw new NotFoundException('Chemical not found');

      const updateData: any = { is_active: true };

      const result = await tx.update(schema.chemicals)
        .set(updateData)
        .where(eq(schema.chemicals.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'REACTIVATE_CHEMICAL',
        entityType: 'chemicals',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async remove(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.chemicals).where(eq(schema.chemicals.id, id));
      if (existing.length === 0) throw new NotFoundException('Chemical not found');

      // Check references across chemical_transactions, recipe_chemicals
      const [chemTx, recipeChems] = await Promise.all([
        tx.select({ id: schema.chemical_transactions.id }).from(schema.chemical_transactions).where(eq(schema.chemical_transactions.chemical_id, id)),
        tx.select({ id: recipesSchema.recipe_chemicals.id }).from(recipesSchema.recipe_chemicals).where(eq(recipesSchema.recipe_chemicals.chemical_id, id)),
      ]);

      const refCounts: string[] = [];
      if (chemTx.length > 0) refCounts.push(`${chemTx.length} chemical transaction(s)`);
      if (recipeChems.length > 0) refCounts.push(`${recipeChems.length} recipe chemical usage(s)`);

      if (refCounts.length > 0) {
        throw new ConflictException(
          `Cannot delete chemical because it is referenced by ${refCounts.join(', ')}. Deactivate it instead.`
        );
      }

      const result = await tx.delete(schema.chemicals).where(eq(schema.chemicals.id, id)).returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DELETE_CHEMICAL',
        entityType: 'chemicals',
        entityId: id,
        oldData: existing[0],
        newData: null,
      });

      return { success: true, message: 'Chemical deleted successfully', deleted: result[0] };
    });
  }
}
