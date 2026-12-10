import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, UnprocessableEntityException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { eq, and, gt, sql, desc } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import * as programsSchema from '../drizzle/schema/programs.schema';
import * as executionSchema from '../drizzle/schema/execution.schema';
import * as qcSchema from '../drizzle/schema/qc.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import { CreateQcDto, QcStatus } from './dto/create-qc.dto';
import { QcQueryDto } from './dto/qc-query.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';
import { pgErrorCode } from '../common/utils/pg-error';

type Schema = typeof programsSchema & typeof executionSchema & typeof qcSchema & typeof mastersSchema;

@Injectable()
export class QcService {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
    private planningGateway: PlanningGateway,
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS defect_types (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          type_name varchar(128) NOT NULL UNIQUE,
          description text,
          is_active boolean DEFAULT true,
          created_at timestamptz NOT NULL DEFAULT now()
        );
      `);

      const defaultDefects = [
        'STAIN',
        'SHADE_VARIATION',
        'TEAR',
        'TENSION_PULL',
        'OVER_DRYING',
        'OTHER',
      ];

      for (const dt of defaultDefects) {
        await this.db.execute(sql`
          INSERT INTO defect_types (type_name)
          VALUES (${dt})
          ON CONFLICT (type_name) DO NOTHING;
        `);
      }
    } catch (err) {
      console.error('Failed to initialize defect_types:', err);
    }
  }

  async findAllDefectTypes() {
    const defaultList = [
      { id: '1', type_name: 'STAIN' },
      { id: '2', type_name: 'SHADE_VARIATION' },
      { id: '3', type_name: 'TEAR' },
      { id: '4', type_name: 'TENSION_PULL' },
      { id: '5', type_name: 'OVER_DRYING' },
      { id: '6', type_name: 'OTHER' },
    ];

    try {
      const records = await this.db
        .select()
        .from(mastersSchema.defectTypes)
        .where(eq(mastersSchema.defectTypes.is_active, true))
        .orderBy(mastersSchema.defectTypes.type_name);

      if (!records || records.length === 0) {
        return defaultList;
      }
      return records;
    } catch (err) {
      return defaultList;
    }
  }

  async createDefectType(typeName: string, userId?: string) {
    if (!typeName || !typeName.trim()) {
      throw new BadRequestException('Defect type name cannot be empty');
    }

    const trimmed = typeName.trim();
    if (trimmed.length > 128) {
      throw new BadRequestException('Defect type name must be 128 characters or fewer');
    }

    try {
      const existing = await this.db
        .select()
        .from(mastersSchema.defectTypes)
        .where(sql`LOWER(${mastersSchema.defectTypes.type_name}) = LOWER(${trimmed})`);

      if (existing.length > 0) {
        throw new ConflictException(`Defect type "${existing[0].type_name}" already exists`);
      }

      const result = await this.db
        .insert(mastersSchema.defectTypes)
        .values({
          type_name: trimmed,
        })
        .returning();

      if (userId) {
        try {
          await this.auditService.logTx(this.db as any, {
            userId,
            action: 'CREATE_DEFECT_TYPE',
            entityType: 'defect_types',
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
        throw new ConflictException(`Defect type "${trimmed}" already exists`);
      }
      throw new BadRequestException('Failed to create defect type');
    }
  }

  async createQcRecord(dto: CreateQcDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      // 1. SELECT programs FOR UPDATE
      const programRows = await tx.select().from(programsSchema.programs)
        .where(eq(programsSchema.programs.id, dto.program_id))
        .for('update', { noWait: true });
      if (programRows.length === 0) throw new NotFoundException('Program not found');
      const program = programRows[0];

      if (program.status !== 'PENDING_QC' && program.status !== 'FINAL_INSPECTION') {
        throw new ConflictException('PROGRAM_NOT_PENDING_QC');
      }

      // 2. Validate execution context
      const executionRows = await tx.select().from(executionSchema.process_executions)
        .where(eq(executionSchema.process_executions.id, dto.process_execution_id));
      if (executionRows.length === 0) throw new NotFoundException('Execution not found');
      const execution = executionRows[0];

      if (execution.status !== 'COMPLETED') {
        throw new ConflictException('EXECUTION_NOT_COMPLETED');
      }
      
      const stepRows = await tx.select().from(programsSchema.program_steps)
        .where(eq(programsSchema.program_steps.id, execution.program_step_id!));
      const step = stepRows[0];

      if (step.program_id !== program.id) {
        throw new UnprocessableEntityException('EXECUTION_PROGRAM_MISMATCH');
      }

      // FAIL Validations
      if (dto.qc_status === QcStatus.FAIL) {
        if (!dto.defect_type) throw new BadRequestException('defect_type is required for FAIL');
        if (!dto.damaged_meters || dto.damaged_meters <= 0) throw new BadRequestException('damaged_meters must be > 0 for FAIL');
        if (dto.damaged_meters > parseFloat(execution.output_meters as any)) {
          throw new BadRequestException('damaged_meters cannot exceed output_meters');
        }
      }

      // 3. INSERT qc_records
      const insertedQc = await tx.insert(qcSchema.qc_records).values({
        program_id: program.id,
        process_execution_id: execution.id,
        inspector_id: userId,
        status: dto.qc_status,
        defect_type: dto.qc_status === QcStatus.FAIL ? dto.defect_type : null,
        damaged_meters: dto.qc_status === QcStatus.FAIL ? dto.damaged_meters?.toString() : null,
        remarks: dto.remarks,
      }).returning();
      const qcRecord = insertedQc[0];

      let newProgramStatus = program.status;
      let nextStepId: string | null = null;
      let auditProgramAction = '';

      if (dto.qc_status === QcStatus.PASS) {
        const nextSteps = await tx.select().from(programsSchema.program_steps)
          .where(and(
             eq(programsSchema.program_steps.program_id, program.id),
             gt(programsSchema.program_steps.sequence_no, step.sequence_no!)
          ))
          .orderBy(programsSchema.program_steps.sequence_no)
          .limit(1);

        if (nextSteps.length > 0) {
          nextStepId = nextSteps[0].id;
          newProgramStatus = 'PENDING_ALLOTMENT';
          await tx.update(programsSchema.program_steps)
            .set({ status: 'PENDING_ALLOTMENT' })
            .where(eq(programsSchema.program_steps.id, nextStepId));
          auditProgramAction = 'PROGRAM_ADVANCED_TO_NEXT_STEP';
        } else {
          newProgramStatus = 'FINAL_INSPECTION';
          auditProgramAction = 'PROGRAM_FINAL_INSPECTION';
        }
      } else {
        // HOLD or FAIL
        newProgramStatus = 'QC_HOLD';
      }

      // Update program
      if (newProgramStatus !== program.status) {
        const updatedProgram = await tx.update(programsSchema.programs)
          .set({ status: newProgramStatus, version: program.version! + 1, updated_at: new Date() })
          .where(and(eq(programsSchema.programs.id, program.id), eq(programsSchema.programs.version, program.version!)))
          .returning();
        if (updatedProgram.length === 0) throw new ConflictException('CONCURRENT_MODIFICATION');
      }

      // Audits
      if (dto.qc_status === QcStatus.PASS) {
        await this.auditService.logTx(tx, {
          userId,
          action: 'QC_PASS_RECORDED',
          entityType: 'qc_records',
          entityId: qcRecord.id,
        });
        await this.auditService.logTx(tx, {
          userId,
          action: auditProgramAction,
          entityType: 'programs',
          entityId: program.id,
        });
      } else if (dto.qc_status === QcStatus.HOLD) {
        await this.auditService.logTx(tx, {
          userId,
          action: 'QC_HOLD_PLACED',
          entityType: 'qc_records',
          entityId: qcRecord.id,
        });
      } else if (dto.qc_status === QcStatus.FAIL) {
        await this.auditService.logTx(tx, {
          userId,
          action: 'QC_FAIL_RECORDED',
          entityType: 'qc_records',
          entityId: qcRecord.id,
          newData: { defect_type: dto.defect_type, damaged_meters: dto.damaged_meters },
        });
      }

      return { qcRecord, newProgramStatus, nextStepId };
    }).then((res) => {
      if (dto.qc_status === QcStatus.PASS) {
        this.planningGateway.emitToRoom('planning', 'QC_PASS_RECORDED', { qcRecordId: res.qcRecord.id, programId: dto.program_id, newProgramStatus: res.newProgramStatus });
        if (res.newProgramStatus === 'PENDING_ALLOTMENT') {
           this.planningGateway.emitToRoom('planning', 'PROGRAM_READY_FOR_NEXT_STEP', { programId: dto.program_id, nextStepId: res.nextStepId });
        } else {
           this.planningGateway.emitToRoom('planning', 'PROGRAM_FINAL_INSPECTION', { programId: dto.program_id });
        }
      } else {
        this.planningGateway.emitToRoom('planning', 'QC_HOLD', { qcRecordId: res.qcRecord.id, programId: dto.program_id, qcStatus: dto.qc_status });
      }
      return res;
    }).catch(err => {
      if (pgErrorCode(err) === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async releaseQcHold(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const qcRows = await tx.select().from(qcSchema.qc_records)
        .where(eq(qcSchema.qc_records.id, id))
        .for('update', { noWait: true });
      if (qcRows.length === 0) throw new NotFoundException('QC Record not found');
      const qcRecord = qcRows[0];

      if (qcRecord.status === 'FAIL') {
        throw new ConflictException('FAIL_REQUIRES_REWORK_WORKFLOW');
      }
      if (qcRecord.status === 'PASS') {
        throw new ConflictException('QC_RECORD_NOT_ON_HOLD');
      }
      if (qcRecord.status === 'RELEASED') {
        throw new ConflictException('ALREADY_RELEASED');
      }

      const programRows = await tx.select().from(programsSchema.programs)
        .where(eq(programsSchema.programs.id, qcRecord.program_id!))
        .for('update', { noWait: true });
      const program = programRows[0];

      if (program.status !== 'QC_HOLD') {
        throw new ConflictException('PROGRAM_NOT_QC_HOLD');
      }

      await tx.update(qcSchema.qc_records)
        .set({ status: 'RELEASED' })
        .where(eq(qcSchema.qc_records.id, id));

      const executionRows = await tx.select().from(executionSchema.process_executions).where(eq(executionSchema.process_executions.id, qcRecord.process_execution_id!));
      const completedStepRows = await tx.select().from(programsSchema.program_steps).where(eq(programsSchema.program_steps.id, executionRows[0].program_step_id!));
      const completedStep = completedStepRows[0];

      const nextSteps = await tx.select().from(programsSchema.program_steps)
        .where(and(
          eq(programsSchema.program_steps.program_id, program.id),
          gt(programsSchema.program_steps.sequence_no, completedStep.sequence_no!)
        ))
        .orderBy(programsSchema.program_steps.sequence_no)
        .limit(1);

      let newProgramStatus = 'FINAL_INSPECTION';
      let auditProgramAction = 'PROGRAM_FINAL_INSPECTION';

      if (nextSteps.length > 0) {
        newProgramStatus = 'PENDING_ALLOTMENT';
        auditProgramAction = 'PROGRAM_ADVANCED_TO_NEXT_STEP';
        await tx.update(programsSchema.program_steps)
          .set({ status: 'PENDING_ALLOTMENT' })
          .where(eq(programsSchema.program_steps.id, nextSteps[0].id));
      }

      const updatedProgram = await tx.update(programsSchema.programs)
        .set({ status: newProgramStatus, version: program.version! + 1, updated_at: new Date() })
        .where(and(eq(programsSchema.programs.id, program.id), eq(programsSchema.programs.version, program.version!)))
        .returning();
      if (updatedProgram.length === 0) throw new ConflictException('CONCURRENT_MODIFICATION');

      await this.auditService.logTx(tx, {
        userId,
        action: 'QC_HOLD_RELEASED',
        entityType: 'qc_records',
        entityId: id,
      });
      await this.auditService.logTx(tx, {
        userId,
        action: auditProgramAction,
        entityType: 'programs',
        entityId: program.id,
      });

      return { qcRecordId: id, programId: program.id, newProgramStatus };
    }).then((res) => {
      this.planningGateway.emitToRoom('planning', 'QC_RELEASED', res);
      return res;
    }).catch(err => {
      if (pgErrorCode(err) === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async listQcRecords(filters?: QcQueryDto) {
    if (filters?.all === 'true' || filters?.all === true) {
      const conditions: any[] = [];
      if (filters?.program_id) {
        conditions.push(eq(qcSchema.qc_records.program_id, filters.program_id));
      }
      if (filters?.status && filters.status !== 'ALL') {
        conditions.push(eq(qcSchema.qc_records.status, filters.status));
      }
      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      return this.db.select().from(qcSchema.qc_records).where(whereClause).orderBy(desc(qcSchema.qc_records.created_at));
    }

    const { page, pageSize, offset } = getPaginationParams(filters);
    const conditions: any[] = [];

    if (filters?.program_id) {
      conditions.push(eq(qcSchema.qc_records.program_id, filters.program_id));
    }
    if (filters?.status && filters.status !== 'ALL') {
      conditions.push(eq(qcSchema.qc_records.status, filters.status));
    }
    if (filters?.search && filters.search.trim()) {
      const s = `%${filters.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(COALESCE(${qcSchema.qc_records.defect_type}, '')) LIKE ${s} OR
          LOWER(COALESCE(${qcSchema.qc_records.remarks}, '')) LIKE ${s} OR
          ${qcSchema.qc_records.id}::text LIKE ${s}
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(qcSchema.qc_records)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select()
      .from(qcSchema.qc_records)
      .where(whereClause)
      .orderBy(desc(qcSchema.qc_records.created_at), desc(qcSchema.qc_records.id))
      .limit(pageSize)
      .offset(offset);

    return buildPaginatedResult(rows, total, page, pageSize);
  }

  async getQcRecord(id: string) {
    const rows = await this.db.select().from(qcSchema.qc_records)
      .where(eq(qcSchema.qc_records.id, id));
    if (rows.length === 0) throw new NotFoundException('QC Record not found');
    return rows[0];
  }
}
