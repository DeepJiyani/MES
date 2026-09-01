import { Injectable, Inject, NotFoundException, ConflictException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/masters.schema';
import { eq, sql } from 'drizzle-orm';
import { CreateColorDto } from './dto/create-color.dto';
import { UpdateColorDto } from './dto/update-color.dto';
import { AuditService } from '../audit/audit.service';

import * as inwardSchema from '../drizzle/schema/inward.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as labSchema from '../drizzle/schema/lab.schema';

@Injectable()
export class ColorsService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema & typeof inwardSchema & typeof recipesSchema & typeof labSchema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS color_code_seq START WITH 1 INCREMENT BY 1;`);
    } catch (err) {
      console.error('Failed to initialize color_code_seq:', err);
    }
  }

  async create(createDto: CreateColorDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      try {
        let code = createDto.color_code?.trim();
        if (!code) {
          const seqResult = await tx.execute(sql`SELECT 'CLR-' || lpad(nextval('color_code_seq')::text, 6, '0') as code`);
          code = (seqResult[0] as any).code as string;
        }

        const payload = {
          ...createDto,
          color_code: code,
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
        if (error.code === '23505') {
          throw new ConflictException('Color code/id already exists');
        }
        throw error;
      }
    });
  }

  async findAll() {
    return this.db.select().from(schema.colors);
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
        if (error.code === '23505') {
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
