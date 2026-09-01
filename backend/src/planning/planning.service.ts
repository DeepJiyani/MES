import { Injectable, Inject, NotFoundException, ConflictException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { eq, and, inArray, asc } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import * as programsSchema from '../drizzle/schema/programs.schema';
import * as executionSchema from '../drizzle/schema/execution.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import { AllocateMachineDto } from './dto/allocate-machine.dto';
import { DeallocateMachineDto } from './dto/deallocate-machine.dto';
import * as inwardSchema from '../drizzle/schema/inward.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as qcSchema from '../drizzle/schema/qc.schema';
import * as chemicalsSchema from '../drizzle/schema/chemicals.schema';

type Schema = typeof programsSchema & typeof executionSchema & typeof mastersSchema & typeof inwardSchema & typeof recipesSchema & typeof qcSchema & typeof chemicalsSchema;

@Injectable()
export class PlanningService {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
    private planningGateway: PlanningGateway,
  ) {}

  async getKanbanState() {
    // 1. Get all machines
    const machines = await this.db.select().from(mastersSchema.machines).orderBy(asc(mastersSchema.machines.kanban_column_order));

    // 2. Get active executions for these machines
    const activeExecutions = await this.db.select({
      execution: executionSchema.process_executions,
      step: programsSchema.program_steps,
      program: programsSchema.programs,
      process: mastersSchema.processes,
      shadeSplit: inwardSchema.shade_splits,
      lot: inwardSchema.inward_lots,
      customer: mastersSchema.customers,
      weaver: mastersSchema.weavers,
      quality: mastersSchema.qualities,
      color: mastersSchema.colors,
      recipe: recipesSchema.recipes,
    })
    .from(executionSchema.process_executions)
    .innerJoin(programsSchema.program_steps, eq(executionSchema.process_executions.program_step_id, programsSchema.program_steps.id))
    .innerJoin(programsSchema.programs, eq(programsSchema.program_steps.program_id, programsSchema.programs.id))
    .innerJoin(mastersSchema.processes, eq(programsSchema.program_steps.process_id, mastersSchema.processes.id))
    .leftJoin(inwardSchema.shade_splits, eq(programsSchema.programs.shade_split_id, inwardSchema.shade_splits.id))
    .leftJoin(inwardSchema.inward_lots, eq(programsSchema.programs.lot_id, inwardSchema.inward_lots.id))
    .leftJoin(mastersSchema.customers, eq(inwardSchema.inward_lots.customer_id, mastersSchema.customers.id))
    .leftJoin(mastersSchema.weavers, eq(inwardSchema.inward_lots.weaver_id, mastersSchema.weavers.id))
    .leftJoin(mastersSchema.qualities, eq(inwardSchema.inward_lots.quality_id, mastersSchema.qualities.id))
    .leftJoin(mastersSchema.colors, eq(inwardSchema.shade_splits.color_id, mastersSchema.colors.id))
    .leftJoin(recipesSchema.recipes, eq(programsSchema.programs.recipe_id, recipesSchema.recipes.id))
    .where(inArray(executionSchema.process_executions.status, ['ALLOCATED', 'IN_PROGRESS', 'PAUSED']));

    // 3. Get pending queue
    const pendingSteps = await this.db.select({
      step: programsSchema.program_steps,
      program: programsSchema.programs,
      process: mastersSchema.processes,
      shadeSplit: inwardSchema.shade_splits,
      lot: inwardSchema.inward_lots,
      customer: mastersSchema.customers,
      weaver: mastersSchema.weavers,
      quality: mastersSchema.qualities,
      color: mastersSchema.colors,
      recipe: recipesSchema.recipes,
    })
    .from(programsSchema.program_steps)
    .innerJoin(programsSchema.programs, eq(programsSchema.program_steps.program_id, programsSchema.programs.id))
    .innerJoin(mastersSchema.processes, eq(programsSchema.program_steps.process_id, mastersSchema.processes.id))
    .leftJoin(inwardSchema.shade_splits, eq(programsSchema.programs.shade_split_id, inwardSchema.shade_splits.id))
    .leftJoin(inwardSchema.inward_lots, eq(programsSchema.programs.lot_id, inwardSchema.inward_lots.id))
    .leftJoin(mastersSchema.customers, eq(inwardSchema.inward_lots.customer_id, mastersSchema.customers.id))
    .leftJoin(mastersSchema.weavers, eq(inwardSchema.inward_lots.weaver_id, mastersSchema.weavers.id))
    .leftJoin(mastersSchema.qualities, eq(inwardSchema.inward_lots.quality_id, mastersSchema.qualities.id))
    .leftJoin(mastersSchema.colors, eq(inwardSchema.shade_splits.color_id, mastersSchema.colors.id))
    .leftJoin(recipesSchema.recipes, eq(programsSchema.programs.recipe_id, recipesSchema.recipes.id))
    .where(inArray(programsSchema.program_steps.status, ['PENDING_ALLOTMENT', 'PENDING_RECIPE_APPROVAL']))
    .orderBy(asc(programsSchema.programs.priority), asc(programsSchema.programs.created_at));

    // 4. Fetch recipe steps and chemicals for all relevant recipes
    const recipeIds = Array.from(
      new Set(
        [
          ...activeExecutions.map((e) => e.program.recipe_id),
          ...pendingSteps.map((p) => p.program.recipe_id),
        ].filter(Boolean)
      )
    ) as string[];

    const recipeStepsMap = new Map<string, any>();
    if (recipeIds.length > 0) {
      const rSteps = await this.db
        .select({
          id: recipesSchema.recipe_steps.id,
          recipe_id: recipesSchema.recipe_steps.recipe_id,
          sequence_no: recipesSchema.recipe_steps.sequence_no,
          process_id: recipesSchema.recipe_steps.process_id,
          temperature_target: recipesSchema.recipe_steps.temperature_target,
          ramp_rate: recipesSchema.recipe_steps.ramp_rate,
          dwell_time: recipesSchema.recipe_steps.dwell_time,
        })
        .from(recipesSchema.recipe_steps)
        .where(inArray(recipesSchema.recipe_steps.recipe_id, recipeIds));

      const rStepIds = rSteps.map((s) => s.id);
      const [rChems, rColors] =
        rStepIds.length > 0
          ? await Promise.all([
              this.db
                .select({
                  id: recipesSchema.recipe_chemicals.id,
                  recipe_step_id: recipesSchema.recipe_chemicals.recipe_step_id,
                  chemical_id: recipesSchema.recipe_chemicals.chemical_id,
                  dosage: recipesSchema.recipe_chemicals.dosage,
                  unit: recipesSchema.recipe_chemicals.unit,
                  chemical_name: chemicalsSchema.chemicals.chemical_name,
                  chemical_code: chemicalsSchema.chemicals.chemical_code,
                })
                .from(recipesSchema.recipe_chemicals)
                .leftJoin(
                  chemicalsSchema.chemicals,
                  eq(recipesSchema.recipe_chemicals.chemical_id, chemicalsSchema.chemicals.id)
                )
                .where(inArray(recipesSchema.recipe_chemicals.recipe_step_id, rStepIds)),
              this.db
                .select({
                  id: recipesSchema.recipe_colors.id,
                  recipe_step_id: recipesSchema.recipe_colors.recipe_step_id,
                  color_id: recipesSchema.recipe_colors.color_id,
                  dosage: recipesSchema.recipe_colors.dosage,
                  unit: recipesSchema.recipe_colors.unit,
                  color_name: mastersSchema.colors.color_name,
                  color_code: mastersSchema.colors.color_code,
                })
                .from(recipesSchema.recipe_colors)
                .leftJoin(
                  mastersSchema.colors,
                  eq(recipesSchema.recipe_colors.color_id, mastersSchema.colors.id)
                )
                .where(inArray(recipesSchema.recipe_colors.recipe_step_id, rStepIds)),
            ])
          : [[], []];

      for (const s of rSteps) {
        const key = `${s.recipe_id}_${s.sequence_no}`;
        recipeStepsMap.set(key, {
          ...s,
          chemicals: rChems.filter((c) => c.recipe_step_id === s.id),
          colors: rColors.filter((c) => c.recipe_step_id === s.id),
        });
      }
    }

    const enrichItem = (item: any) => {
      const key = `${item.program.recipe_id}_${item.step.sequence_no}`;
      return {
        ...item,
        recipeStep: recipeStepsMap.get(key) || null,
      };
    };

    const enrichedActiveExecutions = activeExecutions.map(enrichItem);
    const enrichedPendingSteps = pendingSteps.map(enrichItem);

    // Get breakdown records for machines
    const machineIds = machines.map((m) => m.id);
    const breakdownRecords =
      machineIds.length > 0
        ? await this.db
            .select()
            .from(qcSchema.machine_breakdowns)
            .where(inArray(qcSchema.machine_breakdowns.machine_id, machineIds))
        : [];

    const machineColumns = machines.map((m) => {
      const exec = enrichedActiveExecutions.find((e) => e.execution.machine_id === m.id);
      let breakdown: any = null;
      if (exec) {
        breakdown =
          breakdownRecords.filter((b) => b.program_step_id === exec.step.id).pop() ||
          breakdownRecords.filter((b) => b.machine_id === m.id).pop() ||
          null;
      } else {
        breakdown =
          breakdownRecords.filter((b) => b.machine_id === m.id && b.status === 'OPEN').pop() || null;
      }

      return {
        machine: m,
        activeExecution: exec ? { ...exec, breakdown } : null,
      };
    });

    const allProcesses = await this.db
      .select()
      .from(mastersSchema.processes)
      .where(eq(mastersSchema.processes.is_active, true))
      .orderBy(asc(mastersSchema.processes.process_code), asc(mastersSchema.processes.process_name));

    return {
      pendingQueue: enrichedPendingSteps,
      machines: machineColumns,
      processes: allProcesses,
    };
  }

  async allocateMachine(dto: AllocateMachineDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      // 1. SELECT program_steps FOR UPDATE
      const stepRows = await tx.select().from(programsSchema.program_steps).where(eq(programsSchema.program_steps.id, dto.program_step_id)).for('update');
      if (stepRows.length === 0) throw new NotFoundException('Program step not found');
      const step = stepRows[0];

      if (step.status === 'PENDING') throw new ConflictException('Step is not the active step (status: PENDING)');
      if (step.status === 'ALLOCATED') throw new ConflictException('Step has already been allocated');
      if (step.status !== 'PENDING_ALLOTMENT') throw new ConflictException(`Step status is ${step.status}`);

      // 2. SELECT machine FOR UPDATE
      const machineRows = await tx.select().from(mastersSchema.machines).where(eq(mastersSchema.machines.id, dto.machine_id)).for('update');
      if (machineRows.length === 0) throw new NotFoundException('Machine not found');
      const machine = machineRows[0];

      if (!machine.is_operational || machine.status !== 'IDLE') throw new ConflictException('MACHINE_UNAVAILABLE');
      if (machine.machine_class !== step.required_machine_class) throw new ConflictException('MACHINE_CLASS_MISMATCH');

      // 3. Check for active executions
      const activeExecutions = await tx.select().from(executionSchema.process_executions)
        .where(
          and(
            eq(executionSchema.process_executions.machine_id, dto.machine_id),
            inArray(executionSchema.process_executions.status, ['ALLOCATED', 'IN_PROGRESS'])
          )
        )
        .limit(1);
      
      if (activeExecutions.length > 0) throw new ConflictException('MACHINE_HAS_ACTIVE_EXECUTION');

      // 4. SELECT program FOR RECIPE APPROVAL & OPTIMISTIC LOCKING
      const programRows = await tx.select().from(programsSchema.programs).where(eq(programsSchema.programs.id, step.program_id!));
      if (programRows.length === 0) throw new NotFoundException('Program not found');
      const program = programRows[0];

      if (program.status === 'PENDING_RECIPE_APPROVAL' || program.status === 'BLOCKED') {
        throw new ConflictException('RECIPE_PENDING_APPROVAL');
      }

      if (program.recipe_id) {
        const recipeRows = await tx.select().from(recipesSchema.recipes).where(eq(recipesSchema.recipes.id, program.recipe_id));
        if (recipeRows.length > 0 && recipeRows[0].status !== 'ACTIVE' && recipeRows[0].status !== 'APPROVED') {
          throw new ConflictException('RECIPE_PENDING_APPROVAL');
        }
      }

      // 5. INSERT process_executions
      const insertedExecutions = await tx.insert(executionSchema.process_executions).values({
        program_step_id: step.id,
        machine_id: machine.id,
        status: 'ALLOCATED',
      }).returning();
      const newExecution = insertedExecutions[0];

      // 6. UPDATE program_steps
      const updatedSteps = await tx.update(programsSchema.program_steps)
        .set({ status: 'ALLOCATED' })
        .where(eq(programsSchema.program_steps.id, step.id)).returning();

      // 7. UPDATE programs (Optimistic Locking)
      const updateResult = await tx.update(programsSchema.programs)
        .set({
          status: 'ALLOCATED',
          version: program.version + 1,
          updated_at: new Date(),
        })
        .where(
          and(
            eq(programsSchema.programs.id, program.id),
            eq(programsSchema.programs.version, program.version)
          )
        )
        .returning();

      if (updateResult.length === 0) throw new ConflictException('CONCURRENT_MODIFICATION');

      // 7. Audit log
      await this.auditService.logTx(tx, {
        userId,
        action: 'MACHINE_ALLOCATED',
        entityType: 'process_executions',
        entityId: newExecution.id,
        newData: { ...newExecution, programStepId: step.id, machineId: machine.id },
        result: 'SUCCESS',
      });

      return { execution: newExecution, programStep: updatedSteps[0], program: updateResult[0] };
    }).then((res) => {
      // 8. Emit event
      this.planningGateway.emitToRoom('planning', 'MACHINE_ALLOCATED', {
        executionId: res.execution.id,
        programStepId: res.execution.program_step_id,
        machineId: res.execution.machine_id,
        programId: res.programStep.program_id,
      });
      return res;
    });
  }

  async deallocateMachine(dto: DeallocateMachineDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      // 1. SELECT FOR UPDATE
      const executionRows = await tx.select().from(executionSchema.process_executions).where(eq(executionSchema.process_executions.id, dto.execution_id)).for('update');
      if (executionRows.length === 0) throw new NotFoundException('Execution not found');
      const execution = executionRows[0];

      if (execution.status !== 'ALLOCATED') {
        throw new ConflictException(`Cannot deallocate an ${execution.status} execution`);
      }

      const oldSnapshot = { ...execution };

      // 3. UPDATE process_executions
      const updatedExecutions = await tx.update(executionSchema.process_executions)
        .set({ status: 'CANCELLED', completed_at: new Date() })
        .where(eq(executionSchema.process_executions.id, execution.id)).returning();

      // 4. SELECT program_steps FOR UPDATE
      const stepRows = await tx.select().from(programsSchema.program_steps).where(eq(programsSchema.program_steps.id, execution.program_step_id!)).for('update');
      if (stepRows.length === 0) throw new NotFoundException('Program step not found');
      const step = stepRows[0];

      // 5. UPDATE program_steps
      const updatedSteps = await tx.update(programsSchema.program_steps)
        .set({ status: 'PENDING_ALLOTMENT' })
        .where(eq(programsSchema.program_steps.id, step.id)).returning();

      // 6. UPDATE programs (with Optimistic Locking)
      const programRows = await tx.select().from(programsSchema.programs).where(eq(programsSchema.programs.id, step.program_id!));
      if (programRows.length === 0) throw new NotFoundException('Program not found');
      const program = programRows[0];
      const updatedPrograms = await tx.update(programsSchema.programs)
        .set({
          status: 'PENDING_ALLOTMENT',
          version: program.version + 1,
          updated_at: new Date(),
        })
        .where(
          and(
            eq(programsSchema.programs.id, program.id),
            eq(programsSchema.programs.version, program.version)
          )
        ).returning();

      if (updatedPrograms.length === 0) throw new ConflictException('CONCURRENT_MODIFICATION');

      // 7. Audit log
      await this.auditService.logTx(tx, {
        userId,
        action: 'MACHINE_DEALLOCATED',
        entityType: 'process_executions',
        entityId: execution.id,
        oldData: oldSnapshot,
        newData: { status: 'CANCELLED', completed_at: updatedExecutions[0].completed_at },
        result: 'SUCCESS',
      });

      return { execution: updatedExecutions[0], programStep: updatedSteps[0], program: updatedPrograms[0] };
    }).then((res) => {
      // 8. Emit event
      this.planningGateway.emitToRoom('planning', 'MACHINE_DEALLOCATED', {
        executionId: res.execution.id,
        programStepId: res.execution.program_step_id,
        machineId: res.execution.machine_id,
        programId: res.programStep.program_id,
      });
      return res;
    });
  }
}
