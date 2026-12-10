import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/masters.schema';
import { eq, and, sql, desc, or } from 'drizzle-orm';
import { CreateMachineDto } from './dto/create-machine.dto';
import { UpdateMachineDto } from './dto/update-machine.dto';
import { AuditService } from '../audit/audit.service';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

import * as executionSchema from '../drizzle/schema/execution.schema';
import * as qcSchema from '../drizzle/schema/qc.schema';
import { pgErrorCode } from '../common/utils/pg-error';

@Injectable()
export class MachinesService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema & typeof executionSchema & typeof qcSchema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS machine_code_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS machine_classes (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          class_name varchar(64) NOT NULL UNIQUE,
          description text,
          is_active boolean DEFAULT true,
          created_at timestamptz NOT NULL DEFAULT now()
        );
      `);

      const defaultClasses = [
        'JETS',
        'DRUMS',
        'WR',
        'STENTER',
        'ZERO',
        'CALENDER',
      ];
      for (const cls of defaultClasses) {
        await this.db.execute(sql`
          INSERT INTO machine_classes (class_name)
          VALUES (${cls})
          ON CONFLICT (class_name) DO NOTHING;
        `);
      }

      // Clean up unreferenced legacy seed classes if not assigned to any machine
      const legacyDefaults = ['JET_DYEING', 'JIGGER', 'PADDING_MANGLE', 'DRYER', 'COMPACTOR', 'SINGEING'];
      for (const leg of legacyDefaults) {
        const used = await this.db.select().from(schema.machines).where(eq(schema.machines.machine_class, leg));
        if (used.length === 0) {
          await this.db.delete(schema.machineClasses).where(eq(schema.machineClasses.class_name, leg));
        }
      }
    } catch (err) {
      console.error('Failed to initialize machine_classes / machine_code_seq:', err);
    }
  }

  async findAllClasses() {
    const PREDEFINED_ORDER = ['JETS', 'DRUMS', 'WR', 'STENTER', 'ZERO', 'CALENDER'];
    const defaultList = PREDEFINED_ORDER.map((name, i) => ({ id: String(i + 1), class_name: name }));

    try {
      const records = await this.db
        .select()
        .from(schema.machineClasses)
        .where(eq(schema.machineClasses.is_active, true));

      if (!records || records.length === 0) {
        return defaultList;
      }

      // Sort with predefined order first, then custom classes alphabetically
      records.sort((a, b) => {
        const idxA = PREDEFINED_ORDER.indexOf(a.class_name);
        const idxB = PREDEFINED_ORDER.indexOf(b.class_name);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.class_name.localeCompare(b.class_name);
      });

      return records;
    } catch (err) {
      return defaultList;
    }
  }

  async createClass(className: string, userId?: string) {
    if (!className || !className.trim()) {
      throw new BadRequestException('Machine class name cannot be empty');
    }

    const normalized = className.trim().toUpperCase().replace(/\s+/g, '_');

    if (normalized.length > 64) {
      throw new BadRequestException('Machine class name must be 64 characters or fewer');
    }

    try {
      const existing = await this.db
        .select()
        .from(schema.machineClasses)
        .where(sql`UPPER(${schema.machineClasses.class_name}) = ${normalized}`);

      if (existing.length > 0) {
        throw new ConflictException(`Machine class "${normalized}" already exists`);
      }

      const result = await this.db
        .insert(schema.machineClasses)
        .values({
          class_name: normalized,
        })
        .returning();

      if (userId) {
        try {
          await this.auditService.logTx(this.db as any, {
            userId,
            action: 'CREATE_MACHINE_CLASS',
            entityType: 'machine_classes',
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
        throw new ConflictException(`Machine class "${normalized}" already exists`);
      }
      throw error;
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
          status: createDto.status || 'IDLE',
          kanban_column_order: createDto.kanban_column_order !== undefined ? createDto.kanban_column_order : 0,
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
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Machine workstation_id already exists');
        }
        throw error;
      }
    });
  }

  async findAll(query?: PaginationQueryDto) {
    if (query?.all === 'true' || query?.all === true) {
      return this.db.select().from(schema.machines).orderBy(schema.machines.machine_name);
    }

    const { page, pageSize, offset } = getPaginationParams(query);
    const conditions: any[] = [];

    if (query?.status && query.status !== 'ALL') {
      conditions.push(eq(schema.machines.status, query.status));
    }

    if (query?.search && query.search.trim()) {
      const s = `%${query.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(${schema.machines.workstation_id}) LIKE ${s} OR
          LOWER(${schema.machines.machine_name}) LIKE ${s} OR
          LOWER(${schema.machines.machine_class}) LIKE ${s}
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.machines)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select()
      .from(schema.machines)
      .where(whereClause)
      .orderBy(desc(schema.machines.created_at), desc(schema.machines.id))
      .limit(pageSize)
      .offset(offset);

    return buildPaginatedResult(rows, total, page, pageSize);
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
        if (pgErrorCode(error) === '23505') {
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

      if (existing[0].status === 'RUNNING') {
        throw new ConflictException('Cannot deactivate machine while it is RUNNING an execution');
      }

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

  async reactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.machines).where(eq(schema.machines.id, id));
      if (existing.length === 0) throw new NotFoundException('Machine not found');

      const result = await tx.update(schema.machines)
        .set({
          is_operational: true,
          status: 'IDLE',
          version: existing[0].version + 1,
          updated_at: new Date(),
        })
        .where(eq(schema.machines.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'REACTIVATE_MACHINE',
        entityType: 'machines',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async remove(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.machines).where(eq(schema.machines.id, id));
      if (existing.length === 0) throw new NotFoundException('Machine not found');

      // Check references across process_executions and machine_breakdowns
      const [executions, breakdowns] = await Promise.all([
        tx.select({ id: executionSchema.process_executions.id }).from(executionSchema.process_executions).where(eq(executionSchema.process_executions.machine_id, id)),
        tx.select({ id: qcSchema.machine_breakdowns.id }).from(qcSchema.machine_breakdowns).where(or(
          eq(qcSchema.machine_breakdowns.machine_id, id),
          eq(qcSchema.machine_breakdowns.rerouted_to_machine_id, id)
        )),
      ]);

      const refCounts: string[] = [];
      if (executions.length > 0) refCounts.push(`${executions.length} process execution(s)`);
      if (breakdowns.length > 0) refCounts.push(`${breakdowns.length} breakdown record(s)`);

      if (refCounts.length > 0) {
        throw new ConflictException(
          `Cannot delete machine because it is referenced by ${refCounts.join(', ')}. Set its status to INACTIVE instead.`
        );
      }

      const result = await tx.delete(schema.machines).where(eq(schema.machines.id, id)).returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DELETE_MACHINE',
        entityType: 'machines',
        entityId: id,
        oldData: existing[0],
        newData: null,
      });

      return { success: true, message: 'Machine deleted successfully', deleted: result[0] };
    });
  }
}
