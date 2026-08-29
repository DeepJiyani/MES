import { Injectable, Inject, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { eq, and, inArray } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import * as programsSchema from '../drizzle/schema/programs.schema';
import * as qcSchema from '../drizzle/schema/qc.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import * as executionSchema from '../drizzle/schema/execution.schema';
import { ReportBreakdownDto, RerouteDto } from './dto/breakdowns.dto';

type Schema = typeof programsSchema & typeof qcSchema & typeof mastersSchema & typeof executionSchema;

@Injectable()
export class BreakdownsService {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
    private planningGateway: PlanningGateway,
  ) {}

  async reportBreakdown(dto: ReportBreakdownDto, userId: string, roleCode: string) {
    return await this.db.transaction(async (tx) => {
      const machineRows = await tx.select().from(mastersSchema.machines)
        .where(eq(mastersSchema.machines.id, dto.machine_id))
        .for('update', { noWait: true });
      if (machineRows.length === 0) throw new NotFoundException('Machine not found');
      const machine = machineRows[0];

      if (!machine.is_operational || machine.status === 'MAINTENANCE' || machine.status === 'DOWN' || machine.status === 'INACTIVE') {
        throw new ConflictException('MACHINE_ALREADY_DOWN');
      }

      const executionRows = await tx.select().from(executionSchema.process_executions)
        .where(and(
          eq(executionSchema.process_executions.program_step_id, dto.program_step_id),
          inArray(executionSchema.process_executions.status, ['ALLOCATED', 'IN_PROGRESS'])
        ))
        .for('update', { noWait: true });

      let programId: string | undefined;

      if (executionRows.length > 0) {
        const execution = executionRows[0];

        if (execution.machine_id !== dto.machine_id) {
          throw new ConflictException('EXECUTION_MACHINE_MISMATCH');
        }
        if (execution.program_step_id !== dto.program_step_id) {
          throw new ConflictException('EXECUTION_STEP_MISMATCH');
        }

        if (roleCode === 'MACHINE_OPERATOR' && execution.status === 'IN_PROGRESS') {
          if (execution.operator_id !== userId) {
            throw new ForbiddenException('NOT_YOUR_EXECUTION');
          }
        }

        await tx.update(executionSchema.process_executions)
          .set({ status: 'PAUSED' })
          .where(eq(executionSchema.process_executions.id, execution.id));

        await tx.update(programsSchema.program_steps)
          .set({ status: 'BREAKDOWN' })
          .where(eq(programsSchema.program_steps.id, execution.program_step_id!));

        const stepRows = await tx.select().from(programsSchema.program_steps)
          .where(eq(programsSchema.program_steps.id, execution.program_step_id!));
        programId = stepRows[0].program_id!;

        const programRows = await tx.select().from(programsSchema.programs)
          .where(eq(programsSchema.programs.id, programId))
          .for('update', { noWait: true });
        
        const program = programRows[0];
        const updatedProgram = await tx.update(programsSchema.programs)
          .set({ status: 'BREAKDOWN', version: program.version! + 1, updated_at: new Date() })
          .where(and(eq(programsSchema.programs.id, program.id), eq(programsSchema.programs.version, program.version!)))
          .returning();
        if (updatedProgram.length === 0) throw new ConflictException('CONCURRENT_MODIFICATION');
      }

      const updatedMachine = await tx.update(mastersSchema.machines)
        .set({ status: 'MAINTENANCE', is_operational: false, version: machine.version! + 1, updated_at: new Date() })
        .where(eq(mastersSchema.machines.id, machine.id))
        .returning();

      const insertedBreakdown = await tx.insert(qcSchema.machine_breakdowns).values({
        machine_id: machine.id,
        program_step_id: dto.program_step_id, // keep it even if execution not found
        breakdown_type: dto.breakdown_type,
        description: dto.description,
        status: 'OPEN',
        started_at: new Date(),
        reported_by: userId,
      }).returning();
      const breakdownId = insertedBreakdown[0].id;

      await this.auditService.logTx(tx, {
        userId,
        action: 'MACHINE_BREAKDOWN_REPORTED',
        entityType: 'machine_breakdowns',
        entityId: breakdownId,
      });

      return { breakdownId, machineId: machine.id, programId, programStepId: dto.program_step_id };
    }).then((res) => {
      this.planningGateway.emitToRoom('planning', 'BREAKDOWN_REPORTED', res);
      return res;
    }).catch(err => {
      if (err.code === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async reroute(id: string, dto: RerouteDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const breakdownRows = await tx.select().from(qcSchema.machine_breakdowns)
        .where(eq(qcSchema.machine_breakdowns.id, id))
        .for('update', { noWait: true });
      if (breakdownRows.length === 0) throw new NotFoundException('Breakdown not found');
      const breakdown = breakdownRows[0];

      if (breakdown.status !== 'OPEN') throw new ConflictException('BREAKDOWN_NOT_OPEN');

      const stepRows = await tx.select().from(programsSchema.program_steps)
        .where(eq(programsSchema.program_steps.id, breakdown.program_step_id!))
        .for('update', { noWait: true });
      if (stepRows.length === 0) throw new NotFoundException('Program step not found');
      const step = stepRows[0];

      if (step.status !== 'BREAKDOWN') throw new ConflictException('STEP_NOT_BREAKDOWN');

      const machineRows = await tx.select().from(mastersSchema.machines)
        .where(eq(mastersSchema.machines.id, dto.backup_machine_id))
        .for('update', { noWait: true });
      if (machineRows.length === 0) throw new NotFoundException('Backup machine not found');
      const machine = machineRows[0];

      if (!machine.is_operational || machine.status !== 'IDLE') {
        throw new ConflictException('MACHINE_UNAVAILABLE');
      }
      if (machine.machine_class !== step.required_machine_class) {
        throw new ConflictException('MACHINE_CLASS_MISMATCH');
      }

      const activeExecutions = await tx.select().from(executionSchema.process_executions)
        .where(and(
          eq(executionSchema.process_executions.machine_id, machine.id),
          inArray(executionSchema.process_executions.status, ['ALLOCATED', 'IN_PROGRESS'])
        ));
      if (activeExecutions.length > 0) {
        throw new ConflictException('MACHINE_HAS_ACTIVE_EXECUTION');
      }

      const programRows = await tx.select().from(programsSchema.programs)
        .where(eq(programsSchema.programs.id, step.program_id!))
        .for('update', { noWait: true });
      const program = programRows[0];

      const insertedExecution = await tx.insert(executionSchema.process_executions).values({
        machine_id: machine.id,
        program_step_id: step.id,
        status: 'ALLOCATED',
      }).returning();
      const newExecutionId = insertedExecution[0].id;

      await tx.update(programsSchema.program_steps)
        .set({ status: 'ALLOCATED' })
        .where(eq(programsSchema.program_steps.id, step.id));

      const updatedProgram = await tx.update(programsSchema.programs)
        .set({ status: 'ALLOCATED', version: program.version! + 1, updated_at: new Date() })
        .where(eq(programsSchema.programs.id, program.id));

      await tx.update(qcSchema.machine_breakdowns)
        .set({ rerouted_to_machine_id: machine.id })
        .where(eq(qcSchema.machine_breakdowns.id, breakdown.id));

      await this.auditService.logTx(tx, {
        userId,
        action: 'MACHINE_REROUTED',
        entityType: 'machine_breakdowns',
        entityId: breakdown.id,
        newData: { originalMachineId: breakdown.machine_id, backupMachineId: machine.id, newExecutionId },
      });

      return { breakdownId: breakdown.id, newExecutionId, backupMachineId: machine.id, programId: program.id };
    }).then((res) => {
      this.planningGateway.emitToRoom('planning', 'PROGRAM_REROUTED', res);
      return res;
    }).catch(err => {
      if (err.code === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async resolve(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const breakdownRows = await tx.select().from(qcSchema.machine_breakdowns)
        .where(eq(qcSchema.machine_breakdowns.id, id))
        .for('update', { noWait: true });
      if (breakdownRows.length === 0) throw new NotFoundException('Breakdown not found');
      const breakdown = breakdownRows[0];

      if (breakdown.status !== 'OPEN') throw new ConflictException('BREAKDOWN_NOT_OPEN');

      const machineRows = await tx.select().from(mastersSchema.machines)
        .where(eq(mastersSchema.machines.id, breakdown.machine_id!))
        .for('update', { noWait: true });
      const machine = machineRows[0];

      await tx.update(qcSchema.machine_breakdowns)
        .set({ status: 'RESOLVED', resolved_at: new Date() })
        .where(eq(qcSchema.machine_breakdowns.id, id));

      await tx.update(mastersSchema.machines)
        .set({ status: 'IDLE', is_operational: true, version: machine.version! + 1, updated_at: new Date() })
        .where(eq(mastersSchema.machines.id, machine.id));

      await this.auditService.logTx(tx, {
        userId,
        action: 'MACHINE_BREAKDOWN_RESOLVED',
        entityType: 'machine_breakdowns',
        entityId: id,
      });

      return { breakdownId: id, machineId: machine.id };
    }).then((res) => {
      this.planningGateway.emitToRoom('planning', 'MACHINE_RESOLVED', res);
      return res;
    }).catch(err => {
      if (err.code === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async listBreakdowns(filters?: { machine_id?: string; status?: string }) {
    const conditions: any[] = [];
    if (filters?.machine_id) {
      conditions.push(eq(qcSchema.machine_breakdowns.machine_id, filters.machine_id));
    }
    if (filters?.status) {
      conditions.push(eq(qcSchema.machine_breakdowns.status, filters.status));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    return this.db.select().from(qcSchema.machine_breakdowns).where(whereClause);
  }
}
