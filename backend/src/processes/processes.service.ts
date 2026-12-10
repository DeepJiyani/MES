import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/masters.schema';
import { eq, sql, and, desc } from 'drizzle-orm';
import { CreateProcessDto } from './dto/create-process.dto';
import { UpdateProcessDto } from './dto/update-process.dto';
import { CreateParameterDto } from './dto/create-parameter.dto';
import { CreateSubProcessDto } from './dto/create-sub-process.dto';
import { AuditService } from '../audit/audit.service';
import { PROCESS_PARAMETER_CATALOG } from './process-parameters.catalog';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as programsSchema from '../drizzle/schema/programs.schema';
import { pgErrorCode } from '../common/utils/pg-error';

@Injectable()
export class ProcesssService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema & typeof recipesSchema & typeof programsSchema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS process_code_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS sub_process_code_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`ALTER TABLE "processes" ADD COLUMN IF NOT EXISTS "applicable_parameters" jsonb DEFAULT '[]'::jsonb;`);
      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS technical_parameters (
          id varchar(64) PRIMARY KEY,
          name varchar(128) NOT NULL UNIQUE,
          unit varchar(32) NOT NULL,
          data_type varchar(32) DEFAULT 'DECIMAL',
          category varchar(32) DEFAULT 'MECHANICAL',
          description text,
          is_custom boolean DEFAULT false,
          is_active boolean DEFAULT true,
          created_at timestamptz NOT NULL DEFAULT now()
        );
      `);

      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS sub_processes (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          sub_process_code varchar(32) NOT NULL UNIQUE,
          sub_process_name varchar(128) NOT NULL UNIQUE,
          description text,
          is_active boolean DEFAULT true,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );
      `);

      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS recipe_step_sub_processes (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          recipe_step_id uuid NOT NULL REFERENCES recipe_steps(id) ON DELETE CASCADE,
          sub_process_id uuid REFERENCES sub_processes(id),
          sub_process_name varchar(128) NOT NULL,
          sequence_no integer NOT NULL,
          temperature_target numeric(8, 2),
          dwell_time numeric(10, 2),
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );
      `);

      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS recipe_step_sub_process_chemicals (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          sub_process_step_id uuid NOT NULL REFERENCES recipe_step_sub_processes(id) ON DELETE CASCADE,
          chemical_id uuid NOT NULL REFERENCES chemicals(id) ON DELETE CASCADE,
          dosage numeric(12, 3) NOT NULL,
          unit varchar(32) NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now()
        );
      `);

      for (const p of PROCESS_PARAMETER_CATALOG) {
        await this.db.execute(sql`
          INSERT INTO technical_parameters (id, name, unit, data_type, category, description, is_custom)
          VALUES (${p.id}, ${p.name}, ${p.unit}, ${p.dataType}, ${p.category}, ${p.description || ''}, false)
          ON CONFLICT (id) DO NOTHING;
        `);
      }

      const defaultSubProcesses = ['Cold Wash', 'Hot Wash', 'Neutralization'];
      for (const spName of defaultSubProcesses) {
        const seqResult = await this.db.execute(sql`SELECT 'SP-' || lpad(nextval('sub_process_code_seq')::text, 4, '0') as code`);
        const code = (seqResult && seqResult[0] && (seqResult[0] as any).code) || `SP-${Date.now()}`;
        await this.db.execute(sql`
          INSERT INTO sub_processes (sub_process_code, sub_process_name, description, is_active)
          VALUES (${code}, ${spName}, ${'Standard ' + spName}, true)
          ON CONFLICT (sub_process_name) DO NOTHING;
        `);
      }
    } catch (err) {
      console.error('Failed to initialize processes / sub_processes / technical_parameters:', err);
    }
  }

  async getParameterCatalog() {
    try {
      const dbParams = await this.db
        .select()
        .from(schema.technicalParameters)
        .where(eq(schema.technicalParameters.is_active, true))
        .orderBy(schema.technicalParameters.created_at);

      if (dbParams && dbParams.length > 0) {
        return dbParams.map((p) => ({
          id: p.id,
          name: p.name,
          unit: p.unit,
          dataType: p.data_type || 'DECIMAL',
          category: p.category || 'MECHANICAL',
          description: p.description || '',
          is_custom: p.is_custom,
        }));
      }
      return PROCESS_PARAMETER_CATALOG;
    } catch (err) {
      return PROCESS_PARAMETER_CATALOG;
    }
  }

  async createParameter(dto: CreateParameterDto, userId?: string) {
    const name = (dto.name || '').trim();
    const unit = (dto.unit || '').trim();

    if (!name) {
      throw new BadRequestException('Parameter name cannot be empty');
    }
    if (!unit) {
      throw new BadRequestException('Parameter unit cannot be empty');
    }

    const normalizedName = name.replace(/\s+/g, ' ');
    let paramId = normalizedName.toUpperCase().replace(/[^A-Z0-9]/g, '_').replace(/_+/g, '_');
    if (paramId.startsWith('_')) paramId = paramId.substring(1);
    if (paramId.endsWith('_')) paramId = paramId.substring(0, paramId.length - 1);
    if (!paramId) paramId = 'CUSTOM_PARAM_' + Date.now();

    try {
      const existing = await this.db
        .select()
        .from(schema.technicalParameters)
        .where(sql`LOWER(${schema.technicalParameters.name}) = LOWER(${normalizedName}) OR ${schema.technicalParameters.id} = ${paramId}`);

      if (existing.length > 0) {
        throw new ConflictException(`Technical parameter "${normalizedName}" already exists`);
      }

      const result = await this.db
        .insert(schema.technicalParameters)
        .values({
          id: paramId,
          name: normalizedName,
          unit: unit,
          data_type: dto.dataType || 'DECIMAL',
          category: dto.category || 'MECHANICAL',
          description: dto.description || '',
          is_custom: true,
          is_active: true,
        })
        .returning();

      const created = result[0];
      if (userId) {
        try {
          await this.auditService.logTx(this.db as any, {
            userId,
            action: 'CREATE_TECHNICAL_PARAMETER',
            entityType: 'technical_parameters',
            entityId: created.id,
            newData: created,
          });
        } catch {}
      }

      return {
        id: created.id,
        name: created.name,
        unit: created.unit,
        dataType: created.data_type,
        category: created.category,
        description: created.description,
        is_custom: created.is_custom,
      };
    } catch (error: any) {
      if (error instanceof ConflictException || error instanceof BadRequestException) {
        throw error;
      }
      if (pgErrorCode(error) === '23505') {
        throw new ConflictException(`Technical parameter "${normalizedName}" already exists`);
      }
      throw error;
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
          applicable_parameters: createDto.applicable_parameters || [],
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
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Process code/id already exists');
        }
        throw error;
      }
    });
  }

  async findAll(query?: PaginationQueryDto) {
    if (query?.all === 'true' || query?.all === true) {
      return this.db.select().from(schema.processes).orderBy(schema.processes.process_name);
    }

    const { page, pageSize, offset } = getPaginationParams(query);
    const conditions: any[] = [];

    if (query?.status === 'ACTIVE') {
      conditions.push(eq(schema.processes.is_active, true));
    } else if (query?.status === 'DEACTIVATED') {
      conditions.push(eq(schema.processes.is_active, false));
    }

    if (query?.search && query.search.trim()) {
      const s = `%${query.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(${schema.processes.process_code}) LIKE ${s} OR
          LOWER(${schema.processes.process_name}) LIKE ${s} OR
          LOWER(COALESCE(${schema.processes.required_machine_class}, '')) LIKE ${s}
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.processes)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select()
      .from(schema.processes)
      .where(whereClause)
      .orderBy(desc(schema.processes.id))
      .limit(pageSize)
      .offset(offset);

    return buildPaginatedResult(rows, total, page, pageSize);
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
        if (pgErrorCode(error) === '23505') {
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

  async reactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.processes).where(eq(schema.processes.id, id));
      if (existing.length === 0) throw new NotFoundException('Process not found');

      const updateData: any = { is_active: true };

      const result = await tx.update(schema.processes)
        .set(updateData)
        .where(eq(schema.processes.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'REACTIVATE_PROCESS',
        entityType: 'processes',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async remove(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.processes).where(eq(schema.processes.id, id));
      if (existing.length === 0) throw new NotFoundException('Process not found');

      // Check references across recipe_steps, program_steps
      const [recipeSteps, programSteps] = await Promise.all([
        tx.select({ id: recipesSchema.recipe_steps.id }).from(recipesSchema.recipe_steps).where(eq(recipesSchema.recipe_steps.process_id, id)),
        tx.select({ id: programsSchema.program_steps.id }).from(programsSchema.program_steps).where(eq(programsSchema.program_steps.process_id, id)),
      ]);

      const refCounts: string[] = [];
      if (recipeSteps.length > 0) refCounts.push(`${recipeSteps.length} recipe step(s)`);
      if (programSteps.length > 0) refCounts.push(`${programSteps.length} program step(s)`);

      if (refCounts.length > 0) {
        throw new ConflictException(
          `Cannot delete process because it is referenced by ${refCounts.join(', ')}. Deactivate it instead.`
        );
      }

      const result = await tx.delete(schema.processes).where(eq(schema.processes.id, id)).returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DELETE_PROCESS',
        entityType: 'processes',
        entityId: id,
        oldData: existing[0],
        newData: null,
      });

      return { success: true, message: 'Process deleted successfully', deleted: result[0] };
    });
  }

  async findAllSubProcesses(query?: PaginationQueryDto) {
    try {
      if (query?.all === 'true' || query?.all === true) {
        return await this.db
          .select()
          .from(schema.sub_processes)
          .where(eq(schema.sub_processes.is_active, true))
          .orderBy(schema.sub_processes.sub_process_name);
      }

      const { page, pageSize, offset } = getPaginationParams(query);
      const conditions: any[] = [eq(schema.sub_processes.is_active, true)];

      if (query?.search && query.search.trim()) {
        const s = `%${query.search.trim().toLowerCase()}%`;
        conditions.push(sql`LOWER(${schema.sub_processes.sub_process_name}) LIKE ${s}`);
      }

      const whereClause = and(...conditions);

      const [countRes] = await this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.sub_processes)
        .where(whereClause);
      const total = Number(countRes?.count || 0);

      const items = await this.db
        .select()
        .from(schema.sub_processes)
        .where(whereClause)
        .orderBy(desc(schema.sub_processes.created_at), desc(schema.sub_processes.id))
        .limit(pageSize)
        .offset(offset);

      return buildPaginatedResult(items, total, page, pageSize);
    } catch (err) {
      console.error('Failed to fetch sub_processes:', err);
      return query?.all === 'true' || query?.all === true
        ? []
        : buildPaginatedResult([], 0, 1, 25);
    }
  }

  async createSubProcess(dto: CreateSubProcessDto, userId?: string) {
    const name = (dto.sub_process_name || '').trim();
    if (!name) {
      throw new BadRequestException('Sub-process name cannot be empty');
    }

    try {
      const existing = await this.db
        .select()
        .from(schema.sub_processes)
        .where(sql`LOWER(${schema.sub_processes.sub_process_name}) = LOWER(${name})`);

      if (existing.length > 0) {
        throw new ConflictException(`Sub-process "${name}" already exists`);
      }

      const seqResult = await this.db.execute(sql`SELECT 'SP-' || lpad(nextval('sub_process_code_seq')::text, 4, '0') as code`);
      const code = (seqResult && seqResult[0] && (seqResult[0] as any).code) || `SP-${Date.now()}`;

      const result = await this.db
        .insert(schema.sub_processes)
        .values({
          sub_process_code: code,
          sub_process_name: name,
          description: dto.description?.trim() || `Standard ${name}`,
          is_active: true,
        })
        .returning();

      const created = result[0];

      if (userId) {
        try {
          await this.auditService.logTx(this.db as any, {
            userId,
            action: 'CREATE_SUB_PROCESS',
            entityType: 'sub_processes',
            entityId: created.id,
            newData: created,
          });
        } catch {}
      }

      return created;
    } catch (error: any) {
      if (error instanceof ConflictException || error instanceof BadRequestException) {
        throw error;
      }
      if (pgErrorCode(error) === '23505') {
        throw new ConflictException(`Sub-process "${name}" already exists`);
      }
      throw error;
    }
  }
}

