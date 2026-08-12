import { Injectable, Inject, NotFoundException, ConflictException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/masters.schema';
import { eq, sql } from 'drizzle-orm';
import { CreateProcessDto } from './dto/create-process.dto';
import { UpdateProcessDto } from './dto/update-process.dto';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class ProcesssService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS process_code_seq START WITH 1 INCREMENT BY 1;`);
    } catch (err) {
      console.error('Failed to initialize process_code_seq:', err);
    }
  }

  async create(createDto: CreateProcessDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      try {
        const seqResult = await tx.execute(sql`SELECT 'PRC-' || lpad(nextval('process_code_seq')::text, 6, '0') as code`);
        const generatedCode = (seqResult[0] as any).code as string;

        const payload = {
          ...createDto,
          process_code: generatedCode,
        };

        const result = await tx.insert(schema.processes).values(payload as any).returning();
        await this.auditService.logTx(tx, {
          userId,
          action: 'CREATE_PROCESS',
          entityType: 'processes',
          entityId: result[0].id,
          newData: result[0],
        });
        return result[0];
      } catch (error: any) {
        if (error.code === '23505') {
          throw new ConflictException('Process code/id already exists');
        }
        throw error;
      }
    });
  }

  async findAll() {
    return this.db.select().from(schema.processes);
  }

  async findOne(id: string) {
    const result = await this.db.select().from(schema.processes).where(eq(schema.processes.id, id));
    if (result.length === 0) throw new NotFoundException('Process not found');
    return result[0];
  }

  async update(id: string, updateDto: UpdateProcessDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.processes).where(eq(schema.processes.id, id));
      if (existing.length === 0) throw new NotFoundException('Process not found');

      const updateData: any = { ...updateDto };
      

      try {
        const result = await tx.update(schema.processes)
          .set(updateData)
          .where(eq(schema.processes.id, id))
          .returning();

        await this.auditService.logTx(tx, {
          userId,
          action: 'UPDATE_PROCESS',
          entityType: 'processes',
          entityId: id,
          oldData: existing[0],
          newData: result[0],
        });

        return result[0];
      } catch (error: any) {
        if (error.code === '23505') {
          throw new ConflictException('Process code/id already exists');
        }
        throw error;
      }
    });
  }

  async deactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.processes).where(eq(schema.processes.id, id));
      if (existing.length === 0) throw new NotFoundException('Process not found');

      const updateData: any = { is_active: false };
      

      const result = await tx.update(schema.processes)
        .set(updateData)
        .where(eq(schema.processes.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DEACTIVATE_PROCESS',
        entityType: 'processes',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }
}
