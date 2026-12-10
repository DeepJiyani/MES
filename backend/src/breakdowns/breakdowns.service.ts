import { Injectable, Inject, NotFoundException, ConflictException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { eq, and, inArray, sql, desc, asc } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import * as programsSchema from '../drizzle/schema/programs.schema';
import * as qcSchema from '../drizzle/schema/qc.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import * as executionSchema from '../drizzle/schema/execution.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as inwardSchema from '../drizzle/schema/inward.schema';
import * as labSchema from '../drizzle/schema/lab.schema';
import { ReportBreakdownDto, RerouteDto } from './dto/breakdowns.dto';
import { BreakdownsQueryDto } from './dto/breakdowns-query.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';
import { pgErrorCode } from '../common/utils/pg-error';

type Schema = typeof programsSchema & typeof qcSchema & typeof mastersSchema & typeof executionSchema & typeof recipesSchema & typeof inwardSchema & typeof labSchema;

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
        newData: {
          programId,
          programStepId: dto.program_step_id,
          machineId: machine.id,
          breakdownType: dto.breakdown_type,
          description: dto.description,
        },
      });

      return { breakdownId, machineId: machine.id, programId, programStepId: dto.program_step_id };
    }).then((res) => {
      this.planningGateway.emitToRoom('planning', 'BREAKDOWN_REPORTED', res);
      return res;
    }).catch(err => {
      if (pgErrorCode(err) === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async reroute(id: string, dto: RerouteDto, userId: string) {
    const isWholeProcess = dto.reroute_type === 'WHOLE_PROCESS';

    if (isWholeProcess && !dto.new_recipe_id) {
      throw new BadRequestException('new_recipe_id is required for WHOLE_PROCESS reroute');
    }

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

      const programRows = await tx.select().from(programsSchema.programs)
        .where(eq(programsSchema.programs.id, step.program_id!))
        .for('update', { noWait: true });
      if (programRows.length === 0) throw new NotFoundException('Program not found');
      const program = programRows[0];

      let targetMachineClass = step.required_machine_class;
      let newRecipe: any = null;
      let newRecipeStep: any = null;

      if (isWholeProcess) {
        // 4. Whole Process: Find & validate new recipe
        const recipeRows = await tx.select().from(recipesSchema.recipes)
          .where(eq(recipesSchema.recipes.id, dto.new_recipe_id!));
        
        if (recipeRows.length === 0) {
          // Also check lab trials table
          const trialRows = await tx.select().from(labSchema.lab_trials)
            .where(eq(labSchema.lab_trials.id, dto.new_recipe_id!));
          if (trialRows.length === 0) {
            throw new NotFoundException('Recipe or Lab Trial not found');
          }
          const trial = trialRows[0];
          if (trial.status !== 'APPROVED') {
            throw new ConflictException('RECIPE_PENDING_APPROVAL');
          }
          throw new ConflictException('RECIPE_PENDING_APPROVAL');
        }

        newRecipe = recipeRows[0];

        // Validate approval status
        if (newRecipe.status !== 'ACTIVE' && newRecipe.status !== 'APPROVED') {
          throw new ConflictException('RECIPE_PENDING_APPROVAL');
        }

        // Validate compatibility with lot and shade split
        if (program.lot_id) {
          const lotRows = await tx.select().from(inwardSchema.inward_lots)
            .where(eq(inwardSchema.inward_lots.id, program.lot_id));
          if (lotRows.length > 0) {
            const lot = lotRows[0];
            if (
              (newRecipe.customer_id && lot.customer_id && newRecipe.customer_id !== lot.customer_id) ||
              (newRecipe.weaver_id && lot.weaver_id && newRecipe.weaver_id !== lot.weaver_id) ||
              (newRecipe.quality_id && lot.quality_id && newRecipe.quality_id !== lot.quality_id)
            ) {
              throw new ConflictException('INCOMPATIBLE_RECIPE');
            }
          }
        }

        if (program.shade_split_id) {
          const splitRows = await tx.select().from(inwardSchema.shade_splits)
            .where(eq(inwardSchema.shade_splits.id, program.shade_split_id));
          if (splitRows.length > 0) {
            const split = splitRows[0];
            if (newRecipe.color_id && split.color_id && newRecipe.color_id !== split.color_id) {
              throw new ConflictException('INCOMPATIBLE_RECIPE');
            }
          }
        }

        // Fetch steps of the new recipe (support v2 recipe_processes -> v1 recipe_steps)
        let newSteps: {
          sequence_no: number;
          process_id: string;
          required_machine_class: string | null;
        }[] = await tx
          .select({
            sequence_no: recipesSchema.recipe_processes.sequence_no,
            process_id: recipesSchema.recipe_processes.process_id,
            required_machine_class: mastersSchema.processes.required_machine_class,
          })
          .from(recipesSchema.recipe_processes)
          .innerJoin(mastersSchema.processes, eq(recipesSchema.recipe_processes.process_id, mastersSchema.processes.id))
          .where(eq(recipesSchema.recipe_processes.recipe_id, newRecipe.id))
          .orderBy(asc(recipesSchema.recipe_processes.sequence_no));

        if (newSteps.length === 0) {
          const v1Steps = await tx
            .select({
              sequence_no: recipesSchema.recipe_steps.sequence_no,
              process_id: recipesSchema.recipe_steps.process_id,
              required_machine_class: mastersSchema.processes.required_machine_class,
            })
            .from(recipesSchema.recipe_steps)
            .innerJoin(mastersSchema.processes, eq(recipesSchema.recipe_steps.process_id, mastersSchema.processes.id))
            .where(eq(recipesSchema.recipe_steps.recipe_id, newRecipe.id))
            .orderBy(asc(recipesSchema.recipe_steps.sequence_no));
          newSteps = v1Steps.filter((s): s is { sequence_no: number; process_id: string; required_machine_class: string | null } => Boolean(s.process_id));
        }

        if (newSteps.length === 0) {
          throw new ConflictException('Recipe has no steps');
        }

        // Select the step corresponding to sequence or the first step
        newRecipeStep = newSteps.find(s => s.sequence_no === step.sequence_no) || newSteps[0];
        targetMachineClass = newRecipeStep.required_machine_class;
      }

      // 5. Validate backup machine
      const machineRows = await tx.select().from(mastersSchema.machines)
        .where(eq(mastersSchema.machines.id, dto.backup_machine_id))
        .for('update', { noWait: true });
      if (machineRows.length === 0) throw new NotFoundException('Backup machine not found');
      const machine = machineRows[0];

      if (!machine.is_operational || machine.status !== 'IDLE') {
        throw new ConflictException('MACHINE_UNAVAILABLE');
      }
      if (machine.machine_class !== targetMachineClass) {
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

      // 6. Perform redefinition (if Whole Process) and allocation
      if (isWholeProcess && newRecipeStep && newRecipe) {
        await tx.update(programsSchema.program_steps)
          .set({
            process_id: newRecipeStep.process_id,
            required_machine_class: newRecipeStep.required_machine_class,
            recipe_revision_no: newRecipe.revision_no,
            status: 'ALLOCATED',
          })
          .where(eq(programsSchema.program_steps.id, step.id));

        await tx.update(programsSchema.programs)
          .set({
            recipe_id: newRecipe.id,
            status: 'ALLOCATED',
            version: program.version! + 1,
            updated_at: new Date(),
          })
          .where(eq(programsSchema.programs.id, program.id));
      } else {
        await tx.update(programsSchema.program_steps)
          .set({ status: 'ALLOCATED' })
          .where(eq(programsSchema.program_steps.id, step.id));

        await tx.update(programsSchema.programs)
          .set({
            status: 'ALLOCATED',
            version: program.version! + 1,
            updated_at: new Date(),
          })
          .where(eq(programsSchema.programs.id, program.id));
      }

      // 7a. Close the execution that was paused on the broken machine. Work continues on the backup
      // machine, so the old execution must not stay PAUSED (it would linger on the Kanban board and
      // could later be resumed, reopening a step that already finished elsewhere).
      await tx.update(executionSchema.process_executions)
        .set({
          status: 'CANCELLED',
          completed_at: new Date(),
          notes: sql`concat_ws(' | ', ${executionSchema.process_executions.notes}, ${`Rerouted to ${machine.machine_name} after breakdown`}::text)`,
        })
        .where(and(
          eq(executionSchema.process_executions.program_step_id, step.id),
          inArray(executionSchema.process_executions.status, ['PAUSED', 'ALLOCATED', 'IN_PROGRESS']),
        ));

      // 7. Insert new process execution on the backup machine
      const insertedExecution = await tx.insert(executionSchema.process_executions).values({
        machine_id: machine.id,
        program_step_id: step.id,
        status: 'ALLOCATED',
      }).returning();
      const newExecutionId = insertedExecution[0].id;

      // 8. Update breakdown record
      await tx.update(qcSchema.machine_breakdowns)
        .set({ rerouted_to_machine_id: machine.id })
        .where(eq(qcSchema.machine_breakdowns.id, breakdown.id));

      // 9. Write audit log
      await this.auditService.logTx(tx, {
        userId,
        action: 'MACHINE_REROUTED',
        entityType: 'machine_breakdowns',
        entityId: breakdown.id,
        newData: {
          rerouteType: isWholeProcess ? 'WHOLE_PROCESS' : 'MACHINE_ONLY',
          originalMachineId: breakdown.machine_id,
          backupMachineId: machine.id,
          newExecutionId,
          programId: program.id,
          ...(isWholeProcess ? { oldRecipeId: program.recipe_id, newRecipeId: newRecipe.id } : {}),
        },
      });

      return {
        breakdownId: breakdown.id,
        newExecutionId,
        backupMachineId: machine.id,
        programId: program.id,
        rerouteType: isWholeProcess ? 'WHOLE_PROCESS' : 'MACHINE_ONLY',
        ...(isWholeProcess ? { newRecipeId: newRecipe?.id } : {}),
      };
    }).then((res) => {
      this.planningGateway.emitToRoom('planning', 'PROGRAM_REROUTED', res);
      return res;
    }).catch(err => {
      if (pgErrorCode(err) === '55P03') throw new ConflictException('LOCK_CONTENTION');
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
      if (pgErrorCode(err) === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async listBreakdowns(filters?: BreakdownsQueryDto) {
    if (filters?.all === 'true' || filters?.all === true) {
      const conditions: any[] = [];
      if (filters?.machine_id) {
        conditions.push(eq(qcSchema.machine_breakdowns.machine_id, filters.machine_id));
      }
      if (filters?.status && filters.status !== 'ALL') {
        conditions.push(eq(qcSchema.machine_breakdowns.status, filters.status));
      }
      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      return this.db.select().from(qcSchema.machine_breakdowns).where(whereClause).orderBy(desc(qcSchema.machine_breakdowns.started_at));
    }

    const { page, pageSize, offset } = getPaginationParams(filters);
    const conditions: any[] = [];

    if (filters?.machine_id) {
      conditions.push(eq(qcSchema.machine_breakdowns.machine_id, filters.machine_id));
    }
    if (filters?.status && filters.status !== 'ALL') {
      conditions.push(eq(qcSchema.machine_breakdowns.status, filters.status));
    }
    if (filters?.search && filters.search.trim()) {
      const s = `%${filters.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(${qcSchema.machine_breakdowns.breakdown_type}) LIKE ${s} OR
          LOWER(COALESCE(${qcSchema.machine_breakdowns.description}, '')) LIKE ${s} OR
          ${qcSchema.machine_breakdowns.id}::text LIKE ${s}
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(qcSchema.machine_breakdowns)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select()
      .from(qcSchema.machine_breakdowns)
      .where(whereClause)
      .orderBy(desc(qcSchema.machine_breakdowns.started_at), desc(qcSchema.machine_breakdowns.id))
      .limit(pageSize)
      .offset(offset);

    return buildPaginatedResult(rows, total, page, pageSize);
  }
}
