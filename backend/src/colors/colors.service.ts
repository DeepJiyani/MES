import { Injectable, Inject, NotFoundException, ConflictException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/masters.schema';
import { eq, sql } from 'drizzle-orm';
import { CreateColorDto } from './dto/create-color.dto';
import { UpdateColorDto } from './dto/update-color.dto';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class ColorsService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema>,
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
        const seqResult = await tx.execute(sql`SELECT 'CLR-' || lpad(nextval('color_code_seq')::text, 6, '0') as code`);
        const generatedCode = (seqResult[0] as any).code as string;

        const payload = {
          ...createDto,
          color_code: generatedCode,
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
}
