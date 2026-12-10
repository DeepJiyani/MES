import { Injectable, Inject, NotFoundException, ConflictException, UnprocessableEntityException, BadRequestException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { eq, inArray, and } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import * as programsSchema from '../drizzle/schema/programs.schema';
import * as qcSchema from '../drizzle/schema/qc.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import { CreateReworkDto, ApproveReworkDto } from './dto/rework.dto';
import { pgErrorCode } from '../common/utils/pg-error';

type Schema = typeof programsSchema & typeof qcSchema & typeof mastersSchema;

@Injectable()
export class ReworkService {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
    private planningGateway: PlanningGateway,
  ) {}

  async createReworkRequest(dto: CreateReworkDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const programRows = await tx.select().from(programsSchema.programs)
        .where(eq(programsSchema.programs.id, dto.program_id))
        .for('update', { noWait: true });
      if (programRows.length === 0) throw new NotFoundException('Program not found');
      const program = programRows[0];

      if (program.status !== 'QC_HOLD') {
        throw new ConflictException('PROGRAM_NOT_QC_HOLD');
      }

      const qcRows = await tx.select().from(qcSchema.qc_records)
        .where(eq(qcSchema.qc_records.id, dto.qc_record_id));
      if (qcRows.length === 0) throw new NotFoundException('QC record not found');
      const qcRecord = qcRows[0];

      if (qcRecord.status !== 'HOLD' && qcRecord.status !== 'FAIL') {
        throw new ConflictException('INVALID_QC_STATUS');
      }

      const existingReworks = await tx.select().from(qcSchema.rework_requests)
        .where(eq(qcSchema.rework_requests.program_id, dto.program_id));
      if (existingReworks.some(r => r.status === 'PENDING_APPROVAL')) {
        throw new ConflictException('REWORK_ALREADY_PENDING');
      }

      const insertedRework = await tx.insert(qcSchema.rework_requests).values({
        program_id: dto.program_id,
        qc_record_id: dto.qc_record_id,
        rework_type: dto.rework_type,
        reason: dto.reason,
        requested_by: userId,
        status: 'PENDING_APPROVAL',
      }).returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'REWORK_REQUESTED',
        entityType: 'rework_requests',
        entityId: insertedRework[0].id,
      });

      return insertedRework[0];
    }).then((res) => {
      this.planningGateway.emitToRoom('planning', 'REWORK_REQUESTED', { reworkId: res.id, programId: res.program_id });
      return res;
    }).catch(err => {
      if (pgErrorCode(err) === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async approveRework(id: string, dto: ApproveReworkDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      if (!dto.corrective_process_ids || dto.corrective_process_ids.length === 0) {
        throw new BadRequestException('corrective_process_ids is required and must not be empty');
      }

      const reworkRows = await tx.select().from(qcSchema.rework_requests)
        .where(eq(qcSchema.rework_requests.id, id))
        .for('update', { noWait: true });
      if (reworkRows.length === 0) throw new NotFoundException('Rework request not found');
      const rework = reworkRows[0];

      if (rework.status !== 'PENDING_APPROVAL') {
        throw new ConflictException('REWORK_NOT_PENDING_APPROVAL');
      }

      const programRows = await tx.select().from(programsSchema.programs)
        .where(eq(programsSchema.programs.id, rework.program_id!))
        .for('update', { noWait: true });
      if (programRows.length === 0) throw new NotFoundException('Program not found');
      const program = programRows[0];

      if (program.status !== 'QC_HOLD') {
        throw new ConflictException('PROGRAM_NOT_QC_HOLD');
      }

      // Validate processes
      const processes = await tx.select().from(mastersSchema.processes)
        .where(inArray(mastersSchema.processes.id, dto.corrective_process_ids));
      if (processes.length !== dto.corrective_process_ids.length) {
        throw new UnprocessableEntityException('One or more process_ids are invalid');
      }
      if (processes.some(p => !p.is_active)) {
        throw new UnprocessableEntityException('One or more processes are inactive');
      }

      const allSteps = await tx.select().from(programsSchema.program_steps)
        .where(eq(programsSchema.program_steps.program_id, program.id));
      const maxSeq = allSteps.length > 0 ? Math.max(...allSteps.map(s => s.sequence_no!)) : 0;

      const newStepIds: string[] = [];
      for (let i = 0; i < dto.corrective_process_ids.length; i++) {
        const processId = dto.corrective_process_ids[i];
        const processInfo = processes.find(p => p.id === processId);
        const insertedStep = await tx.insert(programsSchema.program_steps).values({
          program_id: program.id,
          sequence_no: maxSeq + 1 + i,
          process_id: processId,
          required_machine_class: processInfo!.required_machine_class,
          status: i === 0 ? 'PENDING_ALLOTMENT' : 'PENDING',
          recipe_revision_no: dto.recipe_revision_no ?? 1,
        }).returning();
        newStepIds.push(insertedStep[0].id);
      }

      await tx.update(qcSchema.rework_requests)
        .set({ status: 'APPROVED', approved_by: userId, completed_at: new Date() })
        .where(eq(qcSchema.rework_requests.id, id));

      await tx.update(programsSchema.programs)
        .set({ status: 'REWORK', version: program.version! + 1, updated_at: new Date() })
        .where(eq(programsSchema.programs.id, program.id));

      await this.auditService.logTx(tx, {
        userId,
        action: 'REWORK_APPROVED',
        entityType: 'rework_requests',
        entityId: id,
        newData: { new_step_ids: newStepIds, program_status: 'REWORK' },
      });

      return { reworkId: id, programId: program.id, newStepIds };
    }).then((res) => {
      this.planningGateway.emitToRoom('planning', 'REWORK_APPROVED', res);
      return res;
    }).catch(err => {
      if (pgErrorCode(err) === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async rejectRework(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const reworkRows = await tx.select().from(qcSchema.rework_requests)
        .where(eq(qcSchema.rework_requests.id, id))
        .for('update', { noWait: true });
      if (reworkRows.length === 0) throw new NotFoundException('Rework request not found');
      const rework = reworkRows[0];

      if (rework.status !== 'PENDING_APPROVAL') {
        throw new ConflictException('REWORK_NOT_PENDING_APPROVAL');
      }

      await tx.update(qcSchema.rework_requests)
        .set({ status: 'REJECTED', completed_at: new Date() })
        .where(eq(qcSchema.rework_requests.id, id));

      await this.auditService.logTx(tx, {
        userId,
        action: 'REWORK_REJECTED',
        entityType: 'rework_requests',
        entityId: id,
      });

      return rework;
    }).catch(err => {
      if (pgErrorCode(err) === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async listReworkRequests(filters?: { program_id?: string; status?: string }) {
    const conditions: any[] = [];
    if (filters?.program_id) {
      conditions.push(eq(qcSchema.rework_requests.program_id, filters.program_id));
    }
    if (filters?.status) {
      conditions.push(eq(qcSchema.rework_requests.status, filters.status));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    return this.db.select().from(qcSchema.rework_requests).where(whereClause);
  }
}
