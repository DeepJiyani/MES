import { Injectable, Inject, NotFoundException, ConflictException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/masters.schema';
import { eq, sql } from 'drizzle-orm';
import { CreateQualityDto } from './dto/create-quality.dto';
import { UpdateQualityDto } from './dto/update-quality.dto';
import { AuditService } from '../audit/audit.service';

import * as inwardSchema from '../drizzle/schema/inward.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as labSchema from '../drizzle/schema/lab.schema';

@Injectable()
export class QualitysService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema & typeof inwardSchema & typeof recipesSchema & typeof labSchema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS quality_code_seq START WITH 1 INCREMENT BY 1;`);
    } catch (err) {
      console.error('Failed to initialize quality_code_seq:', err);
    }
  }

  async create(createDto: CreateQualityDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      try {
        const seqResult = await tx.execute(sql`SELECT 'QLT-' || lpad(nextval('quality_code_seq')::text, 6, '0') as code`);
        const generatedCode = (seqResult[0] as any).code as string;

        const payload = {
          ...createDto,
          quality_code: generatedCode,
        };

        const result = await tx.insert(schema.qualities).values(payload as any).returning();
        await this.auditService.logTx(tx, {
          userId,
          action: 'CREATE_QUALITY',
          entityType: 'qualities',
          entityId: result[0].id,
          newData: result[0],
        });
        return result[0];
      } catch (error: any) {
        if (error.code === '23505') {
          throw new ConflictException('Quality code/id already exists');
        }
        throw error;
      }
    });
  }

  async findAll() {
    return this.db.select().from(schema.qualities);
  }

  async findOne(id: string) {
    const result = await this.db.select().from(schema.qualities).where(eq(schema.qualities.id, id));
    if (result.length === 0) throw new NotFoundException('Quality not found');
    return result[0];
  }

  async update(id: string, updateDto: UpdateQualityDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.qualities).where(eq(schema.qualities.id, id));
      if (existing.length === 0) throw new NotFoundException('Quality not found');

      const updateData: any = { ...updateDto };

      try {
        const result = await tx.update(schema.qualities)
          .set(updateData)
          .where(eq(schema.qualities.id, id))
          .returning();

        await this.auditService.logTx(tx, {
          userId,
          action: 'UPDATE_QUALITY',
          entityType: 'qualities',
          entityId: id,
          oldData: existing[0],
          newData: result[0],
        });

        return result[0];
      } catch (error: any) {
        if (error.code === '23505') {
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
}
