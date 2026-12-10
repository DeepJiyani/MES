import { Injectable, Inject, NotFoundException, ConflictException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { eq, and, gt, asc, inArray } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import * as programsSchema from '../drizzle/schema/programs.schema';
import * as executionSchema from '../drizzle/schema/execution.schema';
import * as inventorySchema from '../drizzle/schema/inventory.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import * as qcSchema from '../drizzle/schema/qc.schema';
import * as inwardSchema from '../drizzle/schema/inward.schema';
import { CompleteExecutionDto } from './dto/complete-execution.dto';
import { pgErrorCode } from '../common/utils/pg-error';

type Schema = typeof programsSchema & typeof executionSchema & typeof inventorySchema & typeof mastersSchema & typeof qcSchema & typeof inwardSchema;

@Injectable()
export class ExecutionService {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
    private planningGateway: PlanningGateway,
  ) {}

  async resumeStep(id: string, userId: string, roleCode: string) {
    return await this.db.transaction(async (tx) => {
      // 1. Lock and fetch execution
      const executionRows = await tx.select().from(executionSchema.process_executions)
        .where(eq(executionSchema.process_executions.id, id))
        .for('update', { noWait: true });

      if (executionRows.length === 0) throw new NotFoundException('Execution not found');
      const execution = executionRows[0];

      if (execution.status !== 'PAUSED') {
        throw new ConflictException('INVALID_STATE');
      }

      if (roleCode === 'MACHINE_OPERATOR' && execution.operator_id && execution.operator_id !== userId) {
        throw new ForbiddenException('NOT_YOUR_EXECUTION');
      }

      if (!execution.machine_id) {
        throw new BadRequestException('EXECUTION_NO_MACHINE');
      }

      // 2. Lock and verify machine
      const machineRows = await tx.select().from(mastersSchema.machines)
        .where(eq(mastersSchema.machines.id, execution.machine_id))
        .for('update', { noWait: true });

      if (machineRows.length === 0) throw new NotFoundException('Machine not found');
      const machine = machineRows[0];

      if (!machine.is_operational || machine.status !== 'IDLE') {
        throw new ConflictException('MACHINE_NOT_IDLE');
      }

      // 3. Verify no active/open breakdown on this machine
      const openBreakdowns = await tx.select().from(qcSchema.machine_breakdowns)
        .where(and(
          eq(qcSchema.machine_breakdowns.machine_id, execution.machine_id),
          eq(qcSchema.machine_breakdowns.status, 'OPEN')
        ));
      if (openBreakdowns.length > 0) {
        throw new ConflictException('BREAKDOWN_STILL_ACTIVE');
      }

      // 4. Verify no conflicting active execution on this machine
      const conflictingExecutions = await tx.select().from(executionSchema.process_executions)
        .where(and(
          eq(executionSchema.process_executions.machine_id, machine.id),
          inArray(executionSchema.process_executions.status, ['ALLOCATED', 'IN_PROGRESS'])
        ));
      if (conflictingExecutions.length > 0) {
        throw new ConflictException('MACHINE_HAS_ACTIVE_EXECUTION');
      }

      // 5. Lock and update step & program
      const stepRows = await tx.select().from(programsSchema.program_steps)
        .where(eq(programsSchema.program_steps.id, execution.program_step_id!))
        .for('update', { noWait: true });
      if (stepRows.length === 0) throw new NotFoundException('Program step not found');
      const step = stepRows[0];

      // Only a step that is still paused by its breakdown can be resumed. Once the step was rerouted
      // to a backup machine (or completed there), resuming this old execution would reopen finished work.
      if (step.status !== 'BREAKDOWN') {
        throw new ConflictException('STEP_NOT_IN_BREAKDOWN');
      }

      const programRows = await tx.select().from(programsSchema.programs)
        .where(eq(programsSchema.programs.id, step.program_id!))
        .for('update', { noWait: true });
      if (programRows.length === 0) throw new NotFoundException('Program not found');
      const program = programRows[0];

      // Update execution
      const updatedExec = await tx.update(executionSchema.process_executions)
        .set({ status: 'IN_PROGRESS', operator_id: execution.operator_id || userId })
        .where(eq(executionSchema.process_executions.id, id))
        .returning();

      // Update step
      await tx.update(programsSchema.program_steps)
        .set({ status: 'IN_PROGRESS' })
        .where(eq(programsSchema.program_steps.id, step.id));

      // Update program
      const updatedProgram = await tx.update(programsSchema.programs)
        .set({ status: 'IN_PROGRESS', version: program.version! + 1, updated_at: new Date() })
        .where(and(
          eq(programsSchema.programs.id, program.id),
          eq(programsSchema.programs.version, program.version!)
        ))
        .returning();

      if (updatedProgram.length === 0) {
        throw new ConflictException('CONCURRENT_MODIFICATION');
      }

      // Update machine
      await tx.update(mastersSchema.machines)
        .set({ status: 'RUNNING', version: machine.version! + 1, updated_at: new Date() })
        .where(eq(mastersSchema.machines.id, machine.id));

      // Audit log
      await this.auditService.logTx(tx, {
        userId,
        action: 'EXECUTION_RESUMED',
        entityType: 'process_executions',
        entityId: id,
      });

      return { execution: updatedExec[0], step, program: updatedProgram[0] };
    }).then((res) => {
      if (res.step && res.program) {
        this.planningGateway.emitToRoom('planning', 'PROCESS_STARTED', {
          executionId: id,
          programStepId: res.step.id,
          machineId: res.execution.machine_id,
          programId: res.program.id,
        });
      }
      return res.execution;
    }).catch(err => {
      if (pgErrorCode(err) === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async startStep(id: string, userId: string, roleCode: string) {
    return await this.db.transaction(async (tx) => {
      const executionRows = await tx.select().from(executionSchema.process_executions)
        .where(eq(executionSchema.process_executions.id, id))
        .for('update', { noWait: true });

      if (executionRows.length === 0) throw new NotFoundException('Execution not found');
      const execution = executionRows[0];

      if (execution.status === 'IN_PROGRESS' && execution.operator_id === userId) {
        return { execution }; // Idempotent retry
      }
      if (execution.status === 'IN_PROGRESS' && execution.operator_id !== userId) {
        throw new ConflictException('ALREADY_STARTED_BY_OTHER');
      }
      if (execution.status !== 'ALLOCATED') {
        throw new ConflictException('INVALID_STATE');
      }

      const stepRows = await tx.select().from(programsSchema.program_steps)
        .where(eq(programsSchema.program_steps.id, execution.program_step_id!));
      const step = stepRows[0];

      const programRows = await tx.select().from(programsSchema.programs)
        .where(eq(programsSchema.programs.id, step.program_id!))
        .for('update', { noWait: true });
      const program = programRows[0];

      if (program.status !== 'ALLOCATED') {
        throw new ConflictException('PROGRAM_INVALID_STATE');
      }

      const updatedExec = await tx.update(executionSchema.process_executions)
        .set({ status: 'IN_PROGRESS', started_at: new Date(), operator_id: userId })
        .where(eq(executionSchema.process_executions.id, id))
        .returning();

      await tx.update(programsSchema.program_steps)
        .set({ status: 'IN_PROGRESS', started_at: new Date() })
        .where(eq(programsSchema.program_steps.id, step.id));

      const updatedProgram = await tx.update(programsSchema.programs)
        .set({ status: 'IN_PROGRESS', version: program.version! + 1, updated_at: new Date() })
        .where(and(
          eq(programsSchema.programs.id, program.id),
          eq(programsSchema.programs.version, program.version!)
        ))
        .returning();

      if (updatedProgram.length === 0) {
        throw new ConflictException('CONCURRENT_MODIFICATION');
      }

      if (execution.machine_id) {
        await tx.update(mastersSchema.machines)
          .set({ status: 'RUNNING', updated_at: new Date() })
          .where(eq(mastersSchema.machines.id, execution.machine_id));
      }

      await this.auditService.logTx(tx, {
        userId,
        action: 'EXECUTION_STARTED',
        entityType: 'process_executions',
        entityId: id,
      });

      return { execution: updatedExec[0], step, program: updatedProgram[0] };
    }).then((res) => {
      if (res.step && res.program) {
        this.planningGateway.emitToRoom('planning', 'PROCESS_STARTED', {
          executionId: id,
          programStepId: res.step.id,
          machineId: res.execution.machine_id,
          programId: res.program.id,
        });
      }
      return res.execution;
    }).catch(err => {
      if (pgErrorCode(err) === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async completeStep(id: string, userId: string, roleCode: string, dto: CompleteExecutionDto) {
    return await this.db.transaction(async (tx) => {
      const executionRows = await tx.select().from(executionSchema.process_executions)
        .where(eq(executionSchema.process_executions.id, id))
        .for('update', { noWait: true });

      if (executionRows.length === 0) throw new NotFoundException('Execution not found');
      const execution = executionRows[0];

      if (execution.status === 'COMPLETED' && execution.operator_id === userId) {
        return { execution }; // Idempotent retry
      }
      if (execution.status !== 'IN_PROGRESS') {
        throw new ConflictException('INVALID_STATE');
      }

      if (execution.operator_id !== userId && roleCode !== 'MILL_MASTER') {
        throw new ForbiddenException('You are not assigned to this execution');
      }

      const stepRows = await tx.select().from(programsSchema.program_steps)
        .where(eq(programsSchema.program_steps.id, execution.program_step_id!));
      const step = stepRows[0];

      const programRows = await tx.select().from(programsSchema.programs)
        .where(eq(programsSchema.programs.id, step.program_id!))
        .for('update', { noWait: true });
      const program = programRows[0];

      // Validations
      if (dto.output_meters !== undefined && dto.input_meters !== undefined && dto.output_meters > dto.input_meters) {
        throw new BadRequestException('OUTPUT_EXCEEDS_INPUT');
      }
      if (dto.input_meters !== undefined && program.assigned_shade_meters && dto.input_meters > parseFloat(program.assigned_shade_meters as any)) {
        throw new BadRequestException('INPUT_EXCEEDS_ASSIGNED');
      }

      const updatedExec = await tx.update(executionSchema.process_executions)
        .set({
          status: 'COMPLETED',
          completed_at: new Date(),
          actual_temperature: dto.actual_temperature !== undefined && dto.actual_temperature !== null ? dto.actual_temperature.toString() : null,
          actual_speed: dto.actual_speed !== undefined && dto.actual_speed !== null ? dto.actual_speed.toString() : null,
          input_meters: dto.input_meters !== undefined && dto.input_meters !== null ? dto.input_meters.toString() : null,
          output_meters: dto.output_meters !== undefined && dto.output_meters !== null ? dto.output_meters.toString() : null,
          notes: dto.notes || null,
        })
        .where(eq(executionSchema.process_executions.id, id))
        .returning();

      await tx.update(programsSchema.program_steps)
        .set({ status: 'COMPLETED', completed_at: new Date() })
        .where(eq(programsSchema.program_steps.id, step.id));

      // Find next step in sequence
      const nextSteps = await tx.select().from(programsSchema.program_steps)
        .where(and(
          eq(programsSchema.program_steps.program_id, program.id),
          gt(programsSchema.program_steps.sequence_no, step.sequence_no!)
        ))
        .orderBy(asc(programsSchema.program_steps.sequence_no))
        .limit(1);

      let newProgramStatus: string;
      let nextStepId: string | null = null;
      let auditProgramAction: string;

      if (nextSteps.length > 0) {
        nextStepId = nextSteps[0].id;
        newProgramStatus = 'PENDING_ALLOTMENT';
        auditProgramAction = 'PROGRAM_ADVANCED_TO_NEXT_STEP';
        await tx.update(programsSchema.program_steps)
          .set({ status: 'PENDING_ALLOTMENT' })
          .where(eq(programsSchema.program_steps.id, nextStepId));
      } else {
        newProgramStatus = 'COMPLETED';
        auditProgramAction = 'PROGRAM_COMPLETED';

        // Direct production completion: Mark corresponding production/child lot as COMPLETED
        if (program.lot_id) {
          await tx.update(inwardSchema.inward_lots)
            .set({ status: 'COMPLETED', updated_at: new Date() })
            .where(eq(inwardSchema.inward_lots.id, program.lot_id));

          // If this child lot has a parent, and all sibling child lots are completed, mark parent completed
          const childLotRows = await tx.select({ parent_lot_id: inwardSchema.inward_lots.parent_lot_id })
            .from(inwardSchema.inward_lots)
            .where(eq(inwardSchema.inward_lots.id, program.lot_id));
          const parentId = childLotRows[0]?.parent_lot_id;
          if (parentId) {
            const siblings = await tx.select({ status: inwardSchema.inward_lots.status })
              .from(inwardSchema.inward_lots)
              .where(eq(inwardSchema.inward_lots.parent_lot_id, parentId));
            if (siblings.length > 0 && siblings.every((s) => s.status === 'COMPLETED')) {
              await tx.update(inwardSchema.inward_lots)
                .set({ status: 'COMPLETED', updated_at: new Date() })
                .where(eq(inwardSchema.inward_lots.id, parentId));
            }
          }
        }

        // If shade split exists, mark shade split as COMPLETED
        if (program.shade_split_id) {
          await tx.update(inwardSchema.shade_splits)
            .set({ status: 'COMPLETED', updated_at: new Date() })
            .where(eq(inwardSchema.shade_splits.id, program.shade_split_id));
        }
      }

      const updatedProgram = await tx.update(programsSchema.programs)
        .set({ status: newProgramStatus, version: program.version! + 1, updated_at: new Date() })
        .where(and(
          eq(programsSchema.programs.id, program.id),
          eq(programsSchema.programs.version, program.version!)
        ))
        .returning();

      if (updatedProgram.length === 0) {
        throw new ConflictException('CONCURRENT_MODIFICATION');
      }

      if (execution.machine_id) {
        await tx.update(mastersSchema.machines)
          .set({ status: 'IDLE', updated_at: new Date() })
          .where(eq(mastersSchema.machines.id, execution.machine_id));
      }

      if (dto.output_meters !== undefined && dto.output_meters !== null) {
        await tx.insert(inventorySchema.inventory_movements).values({
          movement_type: 'PROCESSING_OUTPUT',
          quantity_meters: dto.output_meters.toString(),
          program_id: program.id,
          reference_type: 'process_execution',
          reference_id: id,
          created_by: userId,
        });
      }

      await this.auditService.logTx(tx, {
        userId,
        action: 'EXECUTION_COMPLETED',
        entityType: 'process_executions',
        entityId: id,
        newData: { input_meters: dto.input_meters, output_meters: dto.output_meters },
      });
      await this.auditService.logTx(tx, {
        userId,
        action: auditProgramAction,
        entityType: 'programs',
        entityId: program.id,
        newData: { status: newProgramStatus, next_step_id: nextStepId },
      });

      return { execution: updatedExec[0], program: updatedProgram[0], nextStepId };
    }).then((res) => {
      if (res.program) {
        this.planningGateway.emitToRoom('planning', 'PROCESS_COMPLETED', {
          executionId: id,
          programId: res.program.id,
          programStatus: res.program.status,
          nextStepId: res.nextStepId,
        });
        if (res.nextStepId) {
          this.planningGateway.emitToRoom('planning', 'PROGRAM_READY_FOR_NEXT_STEP', {
            programId: res.program.id,
            nextStepId: res.nextStepId,
          });
        } else {
          this.planningGateway.emitToRoom('planning', 'PROGRAM_COMPLETED', {
            programId: res.program.id,
          });
        }
      }
      return res.execution;
    }).catch(err => {
      if (pgErrorCode(err) === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async listExecutions(filters?: { program_step_id?: string; status?: string }) {
    const conditions: any[] = [];
    if (filters?.program_step_id) {
      conditions.push(eq(executionSchema.process_executions.program_step_id, filters.program_step_id));
    }
    if (filters?.status) {
      conditions.push(eq(executionSchema.process_executions.status, filters.status));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    return this.db.select().from(executionSchema.process_executions).where(whereClause);
  }

  async getExecution(id: string) {
    const rows = await this.db.select().from(executionSchema.process_executions)
      .where(eq(executionSchema.process_executions.id, id));
    if (rows.length === 0) throw new NotFoundException('Execution not found');
    return rows[0];
  }
}
