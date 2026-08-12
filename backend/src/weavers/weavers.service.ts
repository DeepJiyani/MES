import { Injectable, Inject, NotFoundException, ConflictException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/masters.schema';
import { eq, sql } from 'drizzle-orm';
import { CreateWeaverDto } from './dto/create-weaver.dto';
import { UpdateWeaverDto } from './dto/update-weaver.dto';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class WeaversService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS weaver_code_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`ALTER TABLE weavers ALTER COLUMN quality_rating TYPE VARCHAR(16);`);
    } catch (err) {
      console.error('Failed to initialize weaver schema:', err);
    }
  }

  async create(createDto: CreateWeaverDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      try {
        const seqResult = await tx.execute(sql`SELECT 'WVR-' || lpad(nextval('weaver_code_seq')::text, 6, '0') as code`);
        const generatedCode = (seqResult[0] as any).code as string;

        const payload = {
          ...createDto,
          weaver_code: generatedCode,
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
        if (error.code === '23505') {
          throw new ConflictException('Weaver code/id already exists');
        }
        throw error;
      }
    });
  }

  async findAll() {
    return this.db.select().from(schema.weavers);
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
        if (error.code === '23505') {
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
}
