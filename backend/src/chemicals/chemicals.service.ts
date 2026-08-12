import { Injectable, Inject, NotFoundException, ConflictException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/chemicals.schema';
import { eq, sql } from 'drizzle-orm';
import { CreateChemicalDto } from './dto/create-chemical.dto';
import { UpdateChemicalDto } from './dto/update-chemical.dto';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class ChemicalsService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS chemical_code_seq START WITH 1 INCREMENT BY 1;`);
    } catch (err) {
      console.error('Failed to initialize chemical_code_seq:', err);
    }
  }

  async create(createDto: CreateChemicalDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      try {
        const seqResult = await tx.execute(sql`SELECT 'CHM-' || lpad(nextval('chemical_code_seq')::text, 6, '0') as code`);
        const generatedCode = (seqResult[0] as any).code as string;

        const payload = {
          ...createDto,
          chemical_code: generatedCode,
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
        if (error.code === '23505') {
          throw new ConflictException('Chemical code/id already exists');
        }
        throw error;
      }
    });
  }

  async findAll() {
    return this.db.select().from(schema.chemicals);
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
        if (error.code === '23505') {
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
}
