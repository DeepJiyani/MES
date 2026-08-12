import { Injectable, Inject, NotFoundException, ConflictException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/masters.schema';
import { eq, and, sql } from 'drizzle-orm';
import { CreateMachineDto } from './dto/create-machine.dto';
import { UpdateMachineDto } from './dto/update-machine.dto';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class MachinesService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS machine_code_seq START WITH 1 INCREMENT BY 1;`);
    } catch (err) {
      console.error('Failed to initialize machine_code_seq:', err);
    }
  }

  async create(createDto: CreateMachineDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      try {
        const seqResult = await tx.execute(sql`SELECT 'MCH-' || lpad(nextval('machine_code_seq')::text, 6, '0') as code`);
        const generatedCode = (seqResult[0] as any).code as string;

        const payload = {
          ...createDto,
          workstation_id: generatedCode,
        };

        const result = await tx.insert(schema.machines).values(payload as any).returning();
        await this.auditService.logTx(tx, {
          userId,
          action: 'CREATE_MACHINE',
          entityType: 'machines',
          entityId: result[0].id,
          newData: result[0],
        });
        return result[0];
      } catch (error: any) {
        if (error.code === '23505') {
          throw new ConflictException('Machine workstation_id already exists');
        }
        throw error;
      }
    });
  }

  async findAll() {
    return this.db.select().from(schema.machines);
  }

  async findOne(id: string) {
    const result = await this.db.select().from(schema.machines).where(eq(schema.machines.id, id));
    if (result.length === 0) throw new NotFoundException('Machine not found');
    return result[0];
  }

  async update(id: string, updateDto: UpdateMachineDto, userId: string) {
    const { version: expectedVersion, ...dataToUpdate } = updateDto;

    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.machines).where(eq(schema.machines.id, id));
      if (existing.length === 0) throw new NotFoundException('Machine not found');

      const currentRecord = existing[0];
      const targetVersion = expectedVersion !== undefined ? expectedVersion : currentRecord.version;

      try {
        const result = await tx.update(schema.machines)
          .set({
            ...(dataToUpdate as any),
            version: currentRecord.version + 1,
            updated_at: new Date(),
          })
          .where(and(eq(schema.machines.id, id), eq(schema.machines.version, targetVersion)))
          .returning();

        if (result.length === 0) {
          throw new ConflictException('Optimistic locking failure: record has been modified by another user');
        }

        await this.auditService.logTx(tx, {
          userId,
          action: 'UPDATE_MACHINE',
          entityType: 'machines',
          entityId: id,
          oldData: currentRecord,
          newData: result[0],
        });

        return result[0];
      } catch (error: any) {
        if (error instanceof ConflictException) throw error;
        if (error.code === '23505') {
          throw new ConflictException('Machine workstation_id already exists');
        }
        throw error;
      }
    });
  }

  async deactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.machines).where(eq(schema.machines.id, id));
      if (existing.length === 0) throw new NotFoundException('Machine not found');

      const result = await tx.update(schema.machines)
        .set({
          is_operational: false,
          status: 'INACTIVE',
          version: existing[0].version + 1,
          updated_at: new Date(),
        })
        .where(eq(schema.machines.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DEACTIVATE_MACHINE',
        entityType: 'machines',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }
}
