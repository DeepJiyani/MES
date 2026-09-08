import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as labSchema from '../drizzle/schema/lab.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import * as chemicalsSchema from '../drizzle/schema/chemicals.schema';
import * as programsSchema from '../drizzle/schema/programs.schema';
import * as inwardSchema from '../drizzle/schema/inward.schema';
import { eq, and, or, sql, inArray, asc } from 'drizzle-orm';
import { ApproveTrialDto } from './dto/approve-trial.dto';
import { RejectTrialDto } from './dto/reject-trial.dto';
import { DuplicateRecipeDto } from './dto/duplicate-recipe.dto';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

@Injectable()
export class RecipesService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof recipesSchema & typeof labSchema & typeof mastersSchema & typeof chemicalsSchema & typeof programsSchema & typeof inwardSchema>,
    private auditService: AuditService,
    private planningGateway: PlanningGateway,
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS recipe_id_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS lab_process_id_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS recipe_colors (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          recipe_step_id uuid REFERENCES recipe_steps(id) ON DELETE CASCADE,
          color_id uuid REFERENCES colors(id),
          dosage numeric(12, 3) NOT NULL,
          unit varchar(32) NOT NULL
        );
      `);
      
      // Auto-sync only approved lab trials to recipes table if missing
      const trials = await this.db.select().from(labSchema.lab_trials).where(eq(labSchema.lab_trials.status, 'APPROVED'));
      if (Array.isArray(trials)) {
        for (const t of trials) {
          if (!t.quality_id) continue;

          const existing = await this.db
            .select()
            .from(recipesSchema.recipes)
            .where(eq(recipesSchema.recipes.id, t.id));
          if (Array.isArray(existing) && existing.length === 0) {
            await this.db.insert(recipesSchema.recipes).values({
              id: t.id,
              recipe_id: t.lab_process_id,
              customer_id: t.customer_id || null,
              weaver_id: t.weaver_id || null,
              quality_id: t.quality_id,
              color_id: t.color_id || null,
              revision_no: 1,
              status: 'ACTIVE',
              approved_by: t.approved_by,
              approved_at: t.approved_at,
            } as any);

            await this.db
              .update(recipesSchema.recipe_steps)
              .set({ recipe_id: t.id })
              .where(
                and(
                  eq(recipesSchema.recipe_steps.lab_trial_id, t.id),
                  sql`${recipesSchema.recipe_steps.recipe_id} IS NULL`
                )
              );
          }
        }
      }
    } catch (err) {
      console.error('Failed to initialize recipe sequence/sync:', err);
    }
  }

  private formatDatePrefix(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
  }

  async approveTrial(trialId: string, dto: ApproveTrialDto, userId: string) {
    const result = await this.db.transaction(async (tx) => {
      // 1. Fetch lab trial
      const trialResult = await tx
        .select()
        .from(labSchema.lab_trials)
        .where(eq(labSchema.lab_trials.id, trialId));

      if (trialResult.length === 0) {
        throw new NotFoundException('Lab trial not found');
      }

      const trial = trialResult[0];

      if (trial.status === 'APPROVED') {
        throw new ConflictException('Lab trial is already approved');
      }

      if (!trial.quality_id) {
        throw new BadRequestException('Lab trial is missing required fabric quality');
      }

      const customerId = trial.customer_id || null;
      const weaverId = trial.weaver_id || null;
      const qualityId = trial.quality_id;
      const colorId = trial.color_id || null;

      // 2. Verify no active recipe exists for this combination if color is specified
      if (qualityId && colorId) {
        const conditions = [
          customerId ? eq(recipesSchema.recipes.customer_id, customerId) : sql`${recipesSchema.recipes.customer_id} IS NULL`,
          weaverId ? eq(recipesSchema.recipes.weaver_id, weaverId) : sql`${recipesSchema.recipes.weaver_id} IS NULL`,
          eq(recipesSchema.recipes.quality_id, qualityId),
          eq(recipesSchema.recipes.color_id, colorId),
          eq(recipesSchema.recipes.status, 'ACTIVE'),
        ];

        const existingRecipe = await tx
          .select()
          .from(recipesSchema.recipes)
          .where(and(...conditions));

        if (existingRecipe.length > 0 && existingRecipe[0].id !== trialId) {
          throw new ConflictException('An active master recipe already exists for this Customer + Weaver + Quality + Color combination');
        }
      }

      const isV2 = trial.structure_version === 'v2';
      let v2Processes: any[] = [];
      let trialSteps: any[] = [];

      if (isV2) {
        v2Processes = await tx
          .select()
          .from(labSchema.lab_trial_processes)
          .where(eq(labSchema.lab_trial_processes.trial_id, trialId))
          .orderBy(asc(labSchema.lab_trial_processes.sequence_no));

        if (v2Processes.length === 0) {
          throw new BadRequestException('Lab trial must have at least one main process before approval');
        }
      } else {
        // 3. Fetch original trial steps
        trialSteps = await tx
          .select()
          .from(recipesSchema.recipe_steps)
          .where(eq(recipesSchema.recipe_steps.lab_trial_id, trialId));

        if (trialSteps.length === 0) {
          throw new BadRequestException('Lab trial must have at least one process step before approval');
        }
      }

      // 4. Generate recipe_id
      const dateStr = this.formatDatePrefix();
      const seqResult = await tx.execute(sql`SELECT 'REC-' || ${dateStr} || '-' || lpad(nextval('recipe_id_seq')::text, 4, '0') as code`);
      const firstRow = (seqResult && seqResult[0]) ? (seqResult[0] as any) : null;
      const generatedRecipeId = firstRow?.code || `REC-${dateStr}-0001`;

      const approvalTimestamp = new Date();

      // 5. Create Master Recipe
      const recipePayload = {
        recipe_id: generatedRecipeId,
        customer_id: customerId,
        weaver_id: weaverId,
        quality_id: qualityId,
        color_id: colorId,
        revision_no: 1,
        status: 'ACTIVE',
        approved_by: userId,
        approved_at: approvalTimestamp,
      };

      const recipeResult = await tx.insert(recipesSchema.recipes).values(recipePayload as any).returning();
      const newRecipe = recipeResult[0];

      if (isV2) {
        // 6. Clone v2 hierarchy into recipe_processes -> recipe_operations -> recipe_instructions
        for (const tp of v2Processes) {
          const [clonedProc] = await tx
            .insert(recipesSchema.recipe_processes)
            .values({
              recipe_id: newRecipe.id,
              source_process_id: tp.id,
              process_id: tp.process_id,
              sequence_no: tp.sequence_no,
              notes: tp.notes,
            })
            .returning();

          const operations = await tx
            .select()
            .from(labSchema.lab_trial_operations)
            .where(eq(labSchema.lab_trial_operations.trial_process_id, tp.id))
            .orderBy(asc(labSchema.lab_trial_operations.sequence_no));

          for (const op of operations) {
            const [clonedOp] = await tx
              .insert(recipesSchema.recipe_operations)
              .values({
                recipe_process_id: clonedProc.id,
                source_operation_id: op.id,
                operation_name: op.operation_name,
                operation_type_id: op.operation_type_id,
                sequence_no: op.sequence_no,
                notes: op.notes,
              })
              .returning();

            const instructions = await tx
              .select()
              .from(labSchema.lab_trial_instructions)
              .where(eq(labSchema.lab_trial_instructions.operation_id, op.id))
              .orderBy(asc(labSchema.lab_trial_instructions.sequence_no));

            for (const inst of instructions) {
              await tx.insert(recipesSchema.recipe_instructions).values({
                operation_id: clonedOp.id,
                source_instruction_id: inst.id,
                instruction_type: inst.instruction_type,
                sequence_no: inst.sequence_no,
                params: inst.params,
                chemical_id: inst.chemical_id,
                color_id: inst.color_id,
                notes: inst.notes,
              });
            }
          }
        }
      } else {
        // 6. Clone steps and chemicals for the new recipe (with lab_trial_id null)
        for (const step of trialSteps) {
          const stepPayload = {
            recipe_id: newRecipe.id,
            revision_no: 1,
            sequence_no: step.sequence_no,
            process_id: step.process_id,
            temperature_target: step.temperature_target,
            ramp_rate: step.ramp_rate,
            dwell_time: step.dwell_time,
            technical_parameters: step.technical_parameters || [],
            lab_trial_id: null,
          };

          const clonedStepResult = await tx.insert(recipesSchema.recipe_steps).values(stepPayload as any).returning();
          const clonedStep = clonedStepResult[0];

          const originalChemicals = await tx
            .select()
            .from(recipesSchema.recipe_chemicals)
            .where(eq(recipesSchema.recipe_chemicals.recipe_step_id, step.id));

          for (const chem of (originalChemicals || [])) {
            const chemPayload = {
              recipe_step_id: clonedStep.id,
              chemical_id: chem.chemical_id,
              dosage: chem.dosage,
              unit: chem.unit,
            };
            await tx.insert(recipesSchema.recipe_chemicals).values(chemPayload as any);
          }

          const originalColors = await tx
            .select()
            .from(recipesSchema.recipe_colors)
            .where(eq(recipesSchema.recipe_colors.recipe_step_id, step.id));

          for (const col of (originalColors || [])) {
            const colPayload = {
              recipe_step_id: clonedStep.id,
              color_id: col.color_id,
              dosage: col.dosage,
              unit: col.unit,
            };
            await tx.insert(recipesSchema.recipe_colors).values(colPayload as any);
          }

          const originalSubProcsQuery = tx
            .select()
            .from(recipesSchema.recipe_step_sub_processes)
            .where(eq(recipesSchema.recipe_step_sub_processes.recipe_step_id, step.id));
          const originalSubProcs = await (originalSubProcsQuery.orderBy
            ? originalSubProcsQuery.orderBy(sql`${recipesSchema.recipe_step_sub_processes.sequence_no} ASC`)
            : originalSubProcsQuery);

          for (const sp of (originalSubProcs || [])) {
            const spPayload = {
              recipe_step_id: clonedStep.id,
              sub_process_id: sp.sub_process_id || null,
              sub_process_name: sp.sub_process_name,
              sequence_no: sp.sequence_no,
              temperature_target: sp.temperature_target,
              dwell_time: sp.dwell_time,
            };
            const clonedSpRes = await tx.insert(recipesSchema.recipe_step_sub_processes).values(spPayload as any).returning();
            const clonedSp = clonedSpRes[0];

            const originalSpChems = await tx
              .select()
              .from(recipesSchema.recipe_step_sub_process_chemicals)
              .where(eq(recipesSchema.recipe_step_sub_process_chemicals.sub_process_step_id, sp.id));

            for (const spc of (originalSpChems || [])) {
              await tx.insert(recipesSchema.recipe_step_sub_process_chemicals).values({
                sub_process_step_id: clonedSp.id,
                chemical_id: spc.chemical_id,
                dosage: spc.dosage,
                unit: spc.unit,
              } as any);
            }
          }
        }
      }


      // 7. Update Lab Trial status to APPROVED
      const updatedTrialResult = await tx
        .update(labSchema.lab_trials)
        .set({
          status: 'APPROVED',
          approved_by: userId,
          approved_at: approvalTimestamp,
          updated_at: new Date(),
        })
        .where(eq(labSchema.lab_trials.id, trialId))
        .returning();

      // 8. Auto-transition any programs created using this recipe/trial that are pending recipe approval / blocked
      const affectedPrograms = await tx
        .select()
        .from(programsSchema.programs)
        .where(
          and(
            or(
              eq(programsSchema.programs.recipe_id, newRecipe.id),
              eq(programsSchema.programs.recipe_id, trialId)
            ),
            inArray(programsSchema.programs.status, ['PENDING_RECIPE_APPROVAL', 'BLOCKED'])
          )
        );

      if (affectedPrograms.length > 0) {
        await tx
          .update(programsSchema.programs)
          .set({
            recipe_id: newRecipe.id,
            status: 'PENDING_ALLOTMENT',
            updated_at: new Date(),
          })
          .where(
            and(
              or(
                eq(programsSchema.programs.recipe_id, newRecipe.id),
                eq(programsSchema.programs.recipe_id, trialId)
              ),
              inArray(programsSchema.programs.status, ['PENDING_RECIPE_APPROVAL', 'BLOCKED'])
            )
          );

        for (const prog of affectedPrograms) {
          await tx
            .update(programsSchema.program_steps)
            .set({ status: 'PENDING_ALLOTMENT' })
            .where(
              and(
                eq(programsSchema.program_steps.program_id, prog.id),
                eq(programsSchema.program_steps.sequence_no, 1),
                inArray(programsSchema.program_steps.status, ['PENDING_RECIPE_APPROVAL', 'BLOCKED'])
              )
            );
        }
      }

      // 9. Transactional Audit Logging
      await this.auditService.logTx(tx, {
        userId,
        action: 'LAB_TRIAL_APPROVED',
        entityType: 'lab_trials',
        entityId: trialId,
        oldData: trial,
        newData: updatedTrialResult[0],
      });

      await this.auditService.logTx(tx, {
        userId,
        action: 'RECIPE_CREATED',
        entityType: 'recipes',
        entityId: newRecipe.id,
        newData: newRecipe,
      });

      return { newRecipe, affectedPrograms };
    });

    // Emit event for transitioned programs
    if (result.affectedPrograms && result.affectedPrograms.length > 0) {
      for (const p of result.affectedPrograms) {
        this.planningGateway.emitToRoom('planning', 'PROGRAM_CREATED', {
          programId: p.id,
          programCode: p.program_id,
          shadeSplitId: p.shade_split_id,
          status: 'PENDING_ALLOTMENT',
        });
      }
    }

    return result.newRecipe;
  }

  async rejectTrial(trialId: string, dto: RejectTrialDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const trialResult = await tx
        .select()
        .from(labSchema.lab_trials)
        .where(eq(labSchema.lab_trials.id, trialId));

      if (trialResult.length === 0) {
        throw new NotFoundException('Lab trial not found');
      }

      const trial = trialResult[0];

      if (trial.status !== 'PENDING') {
        throw new ConflictException('Lab trial is not in PENDING status');
      }

      const updatedTrialResult = await tx
        .update(labSchema.lab_trials)
        .set({
          status: 'REJECTED',
          updated_at: new Date(),
        })
        .where(eq(labSchema.lab_trials.id, trialId))
        .returning();

      // Update recipe status to REJECTED
      await tx
        .update(recipesSchema.recipes)
        .set({
          status: 'REJECTED',
          updated_at: new Date(),
        })
        .where(eq(recipesSchema.recipes.id, trialId));

      // Block any associated programs
      await tx
        .update(programsSchema.programs)
        .set({
          status: 'BLOCKED',
          updated_at: new Date(),
        })
        .where(
          and(
            eq(programsSchema.programs.recipe_id, trialId),
            eq(programsSchema.programs.status, 'PENDING_RECIPE_APPROVAL')
          )
        );

      await this.auditService.logTx(tx, {
        userId,
        action: 'LAB_TRIAL_REJECTED',
        entityType: 'lab_trials',
        entityId: trialId,
        oldData: trial,
        newData: { ...updatedTrialResult[0], rejection_reason: dto.reason },
      });

      return updatedTrialResult[0];
    });
  }

  async duplicateRecipe(recipeId: string, dto: DuplicateRecipeDto, userId: string) {
    const sourceRecipe = await this.findOneRecipe(recipeId);
    const sourceSteps = sourceRecipe.steps || [];

    const customerId = dto.customer_id !== undefined ? (dto.customer_id || null) : sourceRecipe.customer_id;
    const weaverId = dto.weaver_id !== undefined ? (dto.weaver_id || null) : sourceRecipe.weaver_id;
    const qualityId = dto.quality_id || sourceRecipe.quality_id;
    const colorId = dto.color_id || sourceRecipe.color_id;
    const targetColor = dto.target_color || `Duplicate of ${sourceRecipe.recipe_id}`;
    const colorDensityPercent = dto.color_density_percent || '0.00';

    if (!qualityId || !colorId) {
      throw new BadRequestException('Duplicate recipe requires quality and color binding');
    }

    const conditions = [
      customerId ? eq(recipesSchema.recipes.customer_id, customerId) : sql`${recipesSchema.recipes.customer_id} IS NULL`,
      weaverId ? eq(recipesSchema.recipes.weaver_id, weaverId) : sql`${recipesSchema.recipes.weaver_id} IS NULL`,
      eq(recipesSchema.recipes.quality_id, qualityId),
      eq(recipesSchema.recipes.color_id, colorId),
      eq(recipesSchema.recipes.status, 'ACTIVE'),
    ];

    const existingRecipe = await this.db
      .select()
      .from(recipesSchema.recipes)
      .where(and(...conditions));

    if (existingRecipe.length > 0) {
      throw new ConflictException('An active master recipe already exists for this Customer + Weaver + Quality + Color combination');
    }

    const procQuery = this.db
      .select()
      .from(recipesSchema.recipe_processes)
      .where(eq(recipesSchema.recipe_processes.recipe_id, recipeId));
    const sourceProcesses = await (procQuery.orderBy
      ? procQuery.orderBy(asc(recipesSchema.recipe_processes.sequence_no))
      : procQuery);

    const isV2 = Array.isArray(sourceProcesses) && sourceProcesses.length > 0;

    return await this.db.transaction(async (tx) => {

      const dateStr = this.formatDatePrefix();
      const seqResult = await tx.execute(sql`SELECT 'LAB-' || ${dateStr} || '-' || lpad(nextval('lab_process_id_seq')::text, 4, '0') as code`);
      const firstRow = (seqResult && seqResult[0]) ? (seqResult[0] as any) : null;
      const generatedLabProcessId = firstRow?.code || `LAB-${dateStr}-0001`;

      const trialPayload = {
        lab_process_id: generatedLabProcessId,
        customer_id: customerId,
        weaver_id: weaverId,
        quality_id: qualityId,
        color_id: colorId,
        target_color: targetColor,
        color_density_percent: colorDensityPercent,
        structure_version: isV2 ? 'v2' : 'v1',
        lab_assistant_id: userId,
        status: 'PENDING',
      };

      const newTrialRes = await tx.insert(labSchema.lab_trials).values(trialPayload as any).returning();
      const newTrial = newTrialRes[0];

      // Also create pending recipe record
      await tx.insert(recipesSchema.recipes).values({
        id: newTrial.id,
        recipe_id: generatedLabProcessId,
        customer_id: customerId,
        weaver_id: weaverId,
        quality_id: qualityId,
        color_id: colorId,
        revision_no: 1,
        status: 'PENDING',
      } as any);

      if (isV2) {
        for (const sp of sourceProcesses) {
          const [clonedTrialProc] = await tx
            .insert(labSchema.lab_trial_processes)
            .values({
              trial_id: newTrial.id,
              process_id: sp.process_id,
              sequence_no: sp.sequence_no,
              notes: sp.notes,
            })
            .returning();

          const [clonedRecipeProc] = await tx
            .insert(recipesSchema.recipe_processes)
            .values({
              recipe_id: newTrial.id,
              source_process_id: clonedTrialProc.id,
              process_id: sp.process_id,
              sequence_no: sp.sequence_no,
              notes: sp.notes,
            })
            .returning();

          const sourceOperations = await tx
            .select()
            .from(recipesSchema.recipe_operations)
            .where(eq(recipesSchema.recipe_operations.recipe_process_id, sp.id))
            .orderBy(asc(recipesSchema.recipe_operations.sequence_no));

          for (const so of sourceOperations) {
            const [clonedTrialOp] = await tx
              .insert(labSchema.lab_trial_operations)
              .values({
                trial_process_id: clonedTrialProc.id,
                operation_name: so.operation_name,
                operation_type_id: so.operation_type_id,
                sequence_no: so.sequence_no,
                notes: so.notes,
              })
              .returning();

            const [clonedRecipeOp] = await tx
              .insert(recipesSchema.recipe_operations)
              .values({
                recipe_process_id: clonedRecipeProc.id,
                source_operation_id: clonedTrialOp.id,
                operation_name: so.operation_name,
                operation_type_id: so.operation_type_id,
                sequence_no: so.sequence_no,
                notes: so.notes,
              })
              .returning();

            const sourceInstructions = await tx
              .select()
              .from(recipesSchema.recipe_instructions)
              .where(eq(recipesSchema.recipe_instructions.operation_id, so.id))
              .orderBy(asc(recipesSchema.recipe_instructions.sequence_no));

            for (const si of sourceInstructions) {
              const [clonedTrialInst] = await tx
                .insert(labSchema.lab_trial_instructions)
                .values({
                  operation_id: clonedTrialOp.id,
                  instruction_type: si.instruction_type,
                  sequence_no: si.sequence_no,
                  params: si.params,
                  chemical_id: si.chemical_id,
                  color_id: si.color_id,
                  notes: si.notes,
                })
                .returning();

              await tx.insert(recipesSchema.recipe_instructions).values({
                operation_id: clonedRecipeOp.id,
                source_instruction_id: clonedTrialInst.id,
                instruction_type: si.instruction_type,
                sequence_no: si.sequence_no,
                params: si.params,
                chemical_id: si.chemical_id,
                color_id: si.color_id,
                notes: si.notes,
              });
            }
          }
        }

        await this.auditService.logTx(tx, {
          userId,
          action: 'LAB_TRIAL_CREATED',
          entityType: 'lab_trials',
          entityId: newTrial.id,
          newData: {
            ...newTrial,
            duplicated_from_recipe_id: sourceRecipe.recipe_id,
          },
        });

        return newTrial;
      }

      const clonedSteps: any[] = [];
      for (const step of sourceSteps) {
        const stepPayload = {
          lab_trial_id: newTrial.id,
          recipe_id: newTrial.id,
          revision_no: 1,
          sequence_no: step.sequence_no,
          process_id: step.process_id,
          temperature_target: step.temperature_target,
          ramp_rate: step.ramp_rate,
          dwell_time: step.dwell_time,
        };

        const clonedStepRes = await tx.insert(recipesSchema.recipe_steps).values(stepPayload as any).returning();
        const clonedStep = clonedStepRes[0];

        const clonedChems: any[] = [];
        if (step.chemicals && Array.isArray(step.chemicals)) {
          for (const chem of step.chemicals) {
            const chemRes = await tx.insert(recipesSchema.recipe_chemicals).values({
              recipe_step_id: clonedStep.id,
              chemical_id: chem.chemical_id,
              dosage: chem.dosage,
              unit: chem.unit,
            } as any).returning();
            clonedChems.push(chemRes[0]);
          }
        }

        const clonedColors: any[] = [];
        if (step.colors && Array.isArray(step.colors)) {
          for (const col of step.colors) {
            const colRes = await tx.insert(recipesSchema.recipe_colors).values({
              recipe_step_id: clonedStep.id,
              color_id: col.color_id,
              dosage: col.dosage,
              unit: col.unit,
            } as any).returning();
            clonedColors.push(colRes[0]);
          }
        }

        clonedSteps.push({ ...clonedStep, chemicals: clonedChems, colors: clonedColors });
      }

      await this.auditService.logTx(tx, {
        userId,
        action: 'LAB_TRIAL_CREATED',
        entityType: 'lab_trials',
        entityId: newTrial.id,
        newData: {
          ...newTrial,
          steps: clonedSteps,
          duplicated_from_recipe_id: sourceRecipe.recipe_id,
        },
      });

      return {
        ...newTrial,
        steps: clonedSteps,
      };
    });
  }

  async findAllRecipes(query?: any) {
    const customerId = query?.customer_id;
    const qualityId = query?.quality_id;
    const weaverId = query?.weaver_id;
    const includeDraft = query?.include_draft === 'true' || query?.include_draft === true;

    const recipeConditions: any[] = [];
    if (customerId) {
      recipeConditions.push(
        or(
          eq(recipesSchema.recipes.customer_id, customerId),
          sql`${recipesSchema.recipes.customer_id} IS NULL`
        )
      );
    }
    if (qualityId) {
      recipeConditions.push(eq(recipesSchema.recipes.quality_id, qualityId));
    }
    if (weaverId) {
      recipeConditions.push(
        or(
          eq(recipesSchema.recipes.weaver_id, weaverId),
          sql`${recipesSchema.recipes.weaver_id} IS NULL`
        )
      );
    }

    let recipeQuery = this.db
      .select({
        id: recipesSchema.recipes.id,
        recipe_id: recipesSchema.recipes.recipe_id,
        customer_id: recipesSchema.recipes.customer_id,
        weaver_id: recipesSchema.recipes.weaver_id,
        quality_id: recipesSchema.recipes.quality_id,
        color_id: recipesSchema.recipes.color_id,
        revision_no: recipesSchema.recipes.revision_no,
        status: recipesSchema.recipes.status,
        approved_by: recipesSchema.recipes.approved_by,
        approved_at: recipesSchema.recipes.approved_at,
        created_at: recipesSchema.recipes.created_at,
        customer_name: mastersSchema.customers.company_name,
        customer_code: mastersSchema.customers.customer_code,
        weaver_name: mastersSchema.weavers.weaver_name,
        weaver_code: mastersSchema.weavers.weaver_code,
        quality_name: mastersSchema.qualities.quality_name,
        quality_code: mastersSchema.qualities.quality_code,
        color_name: mastersSchema.colors.color_name,
        color_code: mastersSchema.colors.color_code,
      })
      .from(recipesSchema.recipes)
      .leftJoin(mastersSchema.customers, eq(recipesSchema.recipes.customer_id, mastersSchema.customers.id))
      .leftJoin(mastersSchema.weavers, eq(recipesSchema.recipes.weaver_id, mastersSchema.weavers.id))
      .leftJoin(mastersSchema.qualities, eq(recipesSchema.recipes.quality_id, mastersSchema.qualities.id))
      .leftJoin(mastersSchema.colors, eq(recipesSchema.recipes.color_id, mastersSchema.colors.id));

    if (recipeConditions.length > 0) {
      recipeQuery = recipeQuery.where(and(...recipeConditions)) as any;
    }

    const allRecipes = await recipeQuery.orderBy(sql`${recipesSchema.recipes.created_at} DESC`);

    const trialConditions: any[] = [];
    if (customerId) {
      trialConditions.push(
        or(
          eq(labSchema.lab_trials.customer_id, customerId),
          sql`${labSchema.lab_trials.customer_id} IS NULL`
        )
      );
    }
    if (qualityId) {
      trialConditions.push(eq(labSchema.lab_trials.quality_id, qualityId));
    }
    if (weaverId) {
      trialConditions.push(
        or(
          eq(labSchema.lab_trials.weaver_id, weaverId),
          sql`${labSchema.lab_trials.weaver_id} IS NULL`
        )
      );
    }
    const shouldDeduplicate = query?.deduplicate === 'true' || query?.deduplicate === true || (Boolean(customerId) && Boolean(qualityId));

    if (!includeDraft && query?.status !== 'DRAFT' && query?.status !== 'ALL') {
      trialConditions.push(sql`${labSchema.lab_trials.status} != 'DRAFT'`);
    }
    if (shouldDeduplicate) {
      trialConditions.push(sql`${labSchema.lab_trials.status} != 'REJECTED'`);
    }

    let trialQuery = this.db
      .select({
        id: labSchema.lab_trials.id,
        recipe_id: labSchema.lab_trials.lab_process_id,
        customer_id: labSchema.lab_trials.customer_id,
        weaver_id: labSchema.lab_trials.weaver_id,
        quality_id: labSchema.lab_trials.quality_id,
        color_id: labSchema.lab_trials.color_id,
        target_color: labSchema.lab_trials.target_color,
        revision_no: sql<number>`1`,
        status: labSchema.lab_trials.status,
        approved_by: labSchema.lab_trials.approved_by,
        approved_at: labSchema.lab_trials.approved_at,
        created_at: labSchema.lab_trials.created_at,
        customer_name: mastersSchema.customers.company_name,
        customer_code: mastersSchema.customers.customer_code,
        weaver_name: mastersSchema.weavers.weaver_name,
        weaver_code: mastersSchema.weavers.weaver_code,
        quality_name: mastersSchema.qualities.quality_name,
        quality_code: mastersSchema.qualities.quality_code,
        color_name: mastersSchema.colors.color_name,
        color_code: mastersSchema.colors.color_code,
      })
      .from(labSchema.lab_trials)
      .leftJoin(mastersSchema.customers, eq(labSchema.lab_trials.customer_id, mastersSchema.customers.id))
      .leftJoin(mastersSchema.weavers, eq(labSchema.lab_trials.weaver_id, mastersSchema.weavers.id))
      .leftJoin(mastersSchema.qualities, eq(labSchema.lab_trials.quality_id, mastersSchema.qualities.id))
      .leftJoin(mastersSchema.colors, eq(labSchema.lab_trials.color_id, mastersSchema.colors.id));

    if (trialConditions.length > 0) {
      trialQuery = trialQuery.where(and(...trialConditions)) as any;
    }

    const allTrials = await trialQuery.orderBy(sql`${labSchema.lab_trials.created_at} DESC`);

    let linkedApprovedTrialIds = new Set<string>();
    if (shouldDeduplicate) {
      try {
        const linked = await this.db
          .select({ trial_id: labSchema.lab_trial_processes.trial_id })
          .from(recipesSchema.recipe_processes)
          .innerJoin(labSchema.lab_trial_processes, eq(recipesSchema.recipe_processes.source_process_id, labSchema.lab_trial_processes.id));
        linkedApprovedTrialIds = new Set(linked.map(l => l.trial_id).filter(Boolean));
      } catch {
        // ignore if empty or schema not ready
      }
    }

    const itemsMap = new Map<string, any>();
    const approvedCombinations = new Set<string>();

    // 1. Add all recipes from recipes table
    for (const r of (allRecipes || [])) {
      itemsMap.set(r.id, r);
      const isApproved = r.status === 'ACTIVE' || r.status === 'APPROVED';
      if (isApproved) {
        const comboKey = `${r.customer_id || 'null'}_${r.quality_id || 'null'}_${r.color_id || 'null'}_${r.weaver_id || 'null'}`;
        approvedCombinations.add(comboKey);
      }
    }

    // 2. Add lab trials
    for (const t of (allTrials || [])) {
      if (shouldDeduplicate) {
        if (t.status === 'APPROVED') continue;
        if (itemsMap.has(t.id)) continue;
        if (linkedApprovedTrialIds.has(t.id)) continue;

        const comboKey = `${t.customer_id || 'null'}_${t.quality_id || 'null'}_${t.color_id || 'null'}_${t.weaver_id || 'null'}`;
        if (t.color_id && approvedCombinations.has(comboKey)) {
          continue;
        }

        itemsMap.set(t.id, {
          ...t,
          target_shade: t.target_color || t.color_name,
        });
      } else {
        if (!itemsMap.has(t.id)) {
          itemsMap.set(t.id, {
            ...t,
            target_shade: t.target_color || t.color_name,
          });
        } else {
          const existing = itemsMap.get(t.id);
          itemsMap.set(t.id, {
            ...t,
            ...existing,
            color_name: existing.color_name || t.color_name,
            color_code: existing.color_code || t.color_code,
            customer_name: existing.customer_name || t.customer_name,
            quality_name: existing.quality_name || t.quality_name,
            weaver_name: existing.weaver_name || t.weaver_name,
            target_shade: existing.target_shade || t.target_color || t.color_name,
          });
        }
      }
    }

    let unifiedList = Array.from(itemsMap.values());
    unifiedList.sort((a, b) => {
      const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return dateB - dateA;
    });

    if (!query || query?.all === 'true' || query?.all === true) {
      return unifiedList;
    }

    if (query?.status && query.status !== 'ALL') {
      unifiedList = unifiedList.filter((item) => item.status === query.status);
    }

    if (query?.search && query.search.trim()) {
      const s = query.search.trim().toLowerCase();
      unifiedList = unifiedList.filter((item) => {
        const recipeVal = (item.recipe_id || '').toLowerCase();
        const custVal = (item.customer_name || item.customer_code || '').toLowerCase();
        const qualVal = (item.quality_name || item.quality_code || '').toLowerCase();
        const colorVal = (item.color_name || '').toLowerCase();
        const weaverVal = (item.weaver_name || item.weaver_code || '').toLowerCase();
        return recipeVal.includes(s) || custVal.includes(s) || qualVal.includes(s) || colorVal.includes(s) || weaverVal.includes(s);
      });
    }

    const total = unifiedList.length;
    const { page, pageSize, offset } = getPaginationParams(query);
    const rows = unifiedList.slice(offset, offset + pageSize);

    return buildPaginatedResult(rows, total, page, pageSize);
  }

  async findOneRecipe(id: string) {
    let recipeRecord: any = null;
    let isLabTrial = false;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

    const recipeResult = await this.db
      .select({
        id: recipesSchema.recipes.id,
        recipe_id: recipesSchema.recipes.recipe_id,
        customer_id: recipesSchema.recipes.customer_id,
        weaver_id: recipesSchema.recipes.weaver_id,
        quality_id: recipesSchema.recipes.quality_id,
        color_id: recipesSchema.recipes.color_id,
        revision_no: recipesSchema.recipes.revision_no,
        status: recipesSchema.recipes.status,
        approved_by: recipesSchema.recipes.approved_by,
        approved_at: recipesSchema.recipes.approved_at,
        created_at: recipesSchema.recipes.created_at,
        customer_name: mastersSchema.customers.company_name,
        customer_code: mastersSchema.customers.customer_code,
        weaver_name: mastersSchema.weavers.weaver_name,
        weaver_code: mastersSchema.weavers.weaver_code,
        quality_name: mastersSchema.qualities.quality_name,
        quality_code: mastersSchema.qualities.quality_code,
        color_name: mastersSchema.colors.color_name,
        color_code: mastersSchema.colors.color_code,
      })
      .from(recipesSchema.recipes)
      .leftJoin(mastersSchema.customers, eq(recipesSchema.recipes.customer_id, mastersSchema.customers.id))
      .leftJoin(mastersSchema.weavers, eq(recipesSchema.recipes.weaver_id, mastersSchema.weavers.id))
      .leftJoin(mastersSchema.qualities, eq(recipesSchema.recipes.quality_id, mastersSchema.qualities.id))
      .leftJoin(mastersSchema.colors, eq(recipesSchema.recipes.color_id, mastersSchema.colors.id))
      .where(isUuid ? eq(recipesSchema.recipes.id, id) : eq(recipesSchema.recipes.recipe_id, id));

    if (recipeResult.length > 0) {
      recipeRecord = recipeResult[0];
    } else {
      const trialQuery = this.db
        .select({
          id: labSchema.lab_trials.id,
          recipe_id: labSchema.lab_trials.lab_process_id,
          customer_id: labSchema.lab_trials.customer_id,
          weaver_id: labSchema.lab_trials.weaver_id,
          quality_id: labSchema.lab_trials.quality_id,
          color_id: labSchema.lab_trials.color_id,
          revision_no: sql<number>`1`,
          status: labSchema.lab_trials.status,
          approved_by: labSchema.lab_trials.approved_by,
          approved_at: labSchema.lab_trials.approved_at,
          created_at: labSchema.lab_trials.created_at,
          customer_name: mastersSchema.customers.company_name,
          customer_code: mastersSchema.customers.customer_code,
          weaver_name: mastersSchema.weavers.weaver_name,
          weaver_code: mastersSchema.weavers.weaver_code,
          quality_name: mastersSchema.qualities.quality_name,
          quality_code: mastersSchema.qualities.quality_code,
          color_name: mastersSchema.colors.color_name,
          color_code: mastersSchema.colors.color_code,
        })
        .from(labSchema.lab_trials)
        .leftJoin(mastersSchema.customers, eq(labSchema.lab_trials.customer_id, mastersSchema.customers.id))
        .leftJoin(mastersSchema.weavers, eq(labSchema.lab_trials.weaver_id, mastersSchema.weavers.id))
        .leftJoin(mastersSchema.qualities, eq(labSchema.lab_trials.quality_id, mastersSchema.qualities.id))
        .leftJoin(mastersSchema.colors, eq(labSchema.lab_trials.color_id, mastersSchema.colors.id));

      const trialResult = await (isUuid
        ? trialQuery.where(eq(labSchema.lab_trials.id, id))
        : trialQuery.where(eq(labSchema.lab_trials.lab_process_id, id)));

      if (trialResult.length === 0) {
        throw new NotFoundException('Recipe or Lab Trial not found');
      }
      recipeRecord = trialResult[0];
      isLabTrial = true;
    }

    return { ...recipeRecord, is_lab_trial: isLabTrial };
  }

  async findStepsForRecipe(id: string) {
    const recipeRecord = await this.findOneRecipe(id);
    const resolvedId = recipeRecord.id;
    const isLabTrial = recipeRecord.is_lab_trial;

    // 1. Check v2 recipe_processes first (Primary v2 architecture)
    let v2Processes: any[] = [];
    try {
      const procQuery = this.db
        .select({
          id: recipesSchema.recipe_processes.id,
          recipe_id: recipesSchema.recipe_processes.recipe_id,
          process_id: recipesSchema.recipe_processes.process_id,
          sequence_no: recipesSchema.recipe_processes.sequence_no,
          notes: recipesSchema.recipe_processes.notes,
          process_name: mastersSchema.processes.process_name,
          process_code: mastersSchema.processes.process_code,
          required_machine_class: mastersSchema.processes.required_machine_class,
        })
        .from(recipesSchema.recipe_processes)
        .leftJoin(mastersSchema.processes, eq(recipesSchema.recipe_processes.process_id, mastersSchema.processes.id))
        .where(eq(recipesSchema.recipe_processes.recipe_id, resolvedId));
      v2Processes = await (procQuery.orderBy ? procQuery.orderBy(asc(recipesSchema.recipe_processes.sequence_no)) : procQuery);
    } catch {
      v2Processes = [];
    }

    // 2. If no recipe_processes and this is a lab trial, check lab_trial_processes
    if (isLabTrial && (!v2Processes || v2Processes.length === 0)) {
      try {
        const trialProcQuery = this.db
          .select({
            id: labSchema.lab_trial_processes.id,
            recipe_id: labSchema.lab_trial_processes.trial_id,
            process_id: labSchema.lab_trial_processes.process_id,
            sequence_no: labSchema.lab_trial_processes.sequence_no,
            notes: labSchema.lab_trial_processes.notes,
            process_name: mastersSchema.processes.process_name,
            process_code: mastersSchema.processes.process_code,
            required_machine_class: mastersSchema.processes.required_machine_class,
          })
          .from(labSchema.lab_trial_processes)
          .leftJoin(mastersSchema.processes, eq(labSchema.lab_trial_processes.process_id, mastersSchema.processes.id))
          .where(eq(labSchema.lab_trial_processes.trial_id, resolvedId));
        const trialProcs = await (trialProcQuery.orderBy ? trialProcQuery.orderBy(asc(labSchema.lab_trial_processes.sequence_no)) : trialProcQuery);

        if (Array.isArray(trialProcs) && trialProcs.length > 0) {
          const procIds = trialProcs.map((p) => p.id);
          const trialOps = await this.db
            .select()
            .from(labSchema.lab_trial_operations)
            .where(inArray(labSchema.lab_trial_operations.trial_process_id, procIds))
            .orderBy(asc(labSchema.lab_trial_operations.sequence_no));

          const safeOps = Array.isArray(trialOps) ? trialOps : [];
          const opIds = safeOps.map((o) => o.id);
          let trialInsts: any[] = [];
          if (opIds.length > 0) {
            trialInsts = await this.db
              .select({
                id: labSchema.lab_trial_instructions.id,
                operation_id: labSchema.lab_trial_instructions.operation_id,
                instruction_type: labSchema.lab_trial_instructions.instruction_type,
                sequence_no: labSchema.lab_trial_instructions.sequence_no,
                params: labSchema.lab_trial_instructions.params,
                chemical_id: labSchema.lab_trial_instructions.chemical_id,
                color_id: labSchema.lab_trial_instructions.color_id,
                notes: labSchema.lab_trial_instructions.notes,
                chemical_name: chemicalsSchema.chemicals.chemical_name,
                chemical_code: chemicalsSchema.chemicals.chemical_code,
                color_name: mastersSchema.colors.color_name,
                color_code: mastersSchema.colors.color_code,
              })
              .from(labSchema.lab_trial_instructions)
              .leftJoin(chemicalsSchema.chemicals, eq(labSchema.lab_trial_instructions.chemical_id, chemicalsSchema.chemicals.id))
              .leftJoin(mastersSchema.colors, eq(labSchema.lab_trial_instructions.color_id, mastersSchema.colors.id))
              .where(inArray(labSchema.lab_trial_instructions.operation_id, opIds))
              .orderBy(asc(labSchema.lab_trial_instructions.sequence_no));
          }

          const nestedProcesses = trialProcs.map((p) => ({
            ...p,
            operations: safeOps
              .filter((o) => o.trial_process_id === p.id)
              .map((o) => ({
                ...o,
                instructions: (trialInsts || []).filter((i) => i.operation_id === o.id),
              })),
          }));

          return {
            ...recipeRecord,
            steps: [],
            processes: nestedProcesses,
          };
        }
      } catch {
        // continue to legacy steps
      }
    }

    // 3. If v2Processes found from recipe_processes, return full v2 hierarchy
    if (Array.isArray(v2Processes) && v2Processes.length > 0) {
      const procIds = v2Processes.map((p) => p.id);
      const opQuery = this.db
        .select()
        .from(recipesSchema.recipe_operations)
        .where(inArray(recipesSchema.recipe_operations.recipe_process_id, procIds));
      const operations = await (opQuery.orderBy ? opQuery.orderBy(asc(recipesSchema.recipe_operations.sequence_no)) : opQuery);

      const safeOps = Array.isArray(operations) ? operations : [];
      const opIds = safeOps.map((o) => o.id);
      let instructions: any[] = [];
      if (opIds.length > 0) {
        const instQuery = this.db
          .select({
            id: recipesSchema.recipe_instructions.id,
            operation_id: recipesSchema.recipe_instructions.operation_id,
            instruction_type: recipesSchema.recipe_instructions.instruction_type,
            sequence_no: recipesSchema.recipe_instructions.sequence_no,
            params: recipesSchema.recipe_instructions.params,
            chemical_id: recipesSchema.recipe_instructions.chemical_id,
            color_id: recipesSchema.recipe_instructions.color_id,
            notes: recipesSchema.recipe_instructions.notes,
            chemical_name: chemicalsSchema.chemicals.chemical_name,
            chemical_code: chemicalsSchema.chemicals.chemical_code,
            color_name: mastersSchema.colors.color_name,
            color_code: mastersSchema.colors.color_code,
          })
          .from(recipesSchema.recipe_instructions)
          .leftJoin(chemicalsSchema.chemicals, eq(recipesSchema.recipe_instructions.chemical_id, chemicalsSchema.chemicals.id))
          .leftJoin(mastersSchema.colors, eq(recipesSchema.recipe_instructions.color_id, mastersSchema.colors.id))
          .where(inArray(recipesSchema.recipe_instructions.operation_id, opIds));
        instructions = await (instQuery.orderBy ? instQuery.orderBy(asc(recipesSchema.recipe_instructions.sequence_no)) : instQuery);
      }

      const safeInsts = Array.isArray(instructions) ? instructions : [];
      const nestedProcesses = v2Processes.map((p) => ({
        ...p,
        operations: safeOps
          .filter((o) => o.recipe_process_id === p.id)
          .map((o) => ({
            ...o,
            instructions: safeInsts.filter((i) => i.operation_id === o.id),
          })),
      }));

      return {
        ...recipeRecord,
        steps: [],
        processes: nestedProcesses,
      };
    }

    // 4. Fallback to v1 legacy steps if no v2 processes exist
    const steps = await this.db
      .select({
        id: recipesSchema.recipe_steps.id,
        recipe_id: recipesSchema.recipe_steps.recipe_id,
        lab_trial_id: recipesSchema.recipe_steps.lab_trial_id,
        revision_no: recipesSchema.recipe_steps.revision_no,
        sequence_no: recipesSchema.recipe_steps.sequence_no,
        process_id: recipesSchema.recipe_steps.process_id,
        temperature_target: recipesSchema.recipe_steps.temperature_target,
        ramp_rate: recipesSchema.recipe_steps.ramp_rate,
        dwell_time: recipesSchema.recipe_steps.dwell_time,
        technical_parameters: recipesSchema.recipe_steps.technical_parameters,
        process_name: mastersSchema.processes.process_name,
        process_code: mastersSchema.processes.process_code,
        visual_icon: mastersSchema.processes.visual_icon,
        required_machine_class: mastersSchema.processes.required_machine_class,
        applicable_parameters: mastersSchema.processes.applicable_parameters,
      })
      .from(recipesSchema.recipe_steps)
      .leftJoin(mastersSchema.processes, eq(recipesSchema.recipe_steps.process_id, mastersSchema.processes.id))
      .where(
        isLabTrial
          ? or(eq(recipesSchema.recipe_steps.lab_trial_id, resolvedId), eq(recipesSchema.recipe_steps.recipe_id, resolvedId))
          : eq(recipesSchema.recipe_steps.recipe_id, resolvedId)
      )
      .orderBy(sql`${recipesSchema.recipe_steps.sequence_no} ASC`);

    if (steps.length === 0) {
      return {
        ...recipeRecord,
        steps: [],
        processes: [],
      };
    }

    const stepIds = steps.map((s) => s.id);
    const [chemicals, colors, subProcesses] = await Promise.all([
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
        .leftJoin(chemicalsSchema.chemicals, eq(recipesSchema.recipe_chemicals.chemical_id, chemicalsSchema.chemicals.id))
        .where(inArray(recipesSchema.recipe_chemicals.recipe_step_id, stepIds)),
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
        .leftJoin(mastersSchema.colors, eq(recipesSchema.recipe_colors.color_id, mastersSchema.colors.id))
        .where(inArray(recipesSchema.recipe_colors.recipe_step_id, stepIds)),
      this.db
        .select({
          id: recipesSchema.recipe_step_sub_processes.id,
          recipe_step_id: recipesSchema.recipe_step_sub_processes.recipe_step_id,
          sub_process_id: recipesSchema.recipe_step_sub_processes.sub_process_id,
          sub_process_name: recipesSchema.recipe_step_sub_processes.sub_process_name,
          sequence_no: recipesSchema.recipe_step_sub_processes.sequence_no,
          temperature_target: recipesSchema.recipe_step_sub_processes.temperature_target,
          dwell_time: recipesSchema.recipe_step_sub_processes.dwell_time,
          created_at: recipesSchema.recipe_step_sub_processes.created_at,
        })
        .from(recipesSchema.recipe_step_sub_processes)
        .where(inArray(recipesSchema.recipe_step_sub_processes.recipe_step_id, stepIds))
        .orderBy(sql`${recipesSchema.recipe_step_sub_processes.sequence_no} ASC`),
    ]);

    const safeChems = Array.isArray(chemicals) ? chemicals : [];
    const safeColors = Array.isArray(colors) ? colors : [];
    const safeSubProcs = Array.isArray(subProcesses) ? subProcesses : [];

    let subProcChems: any[] = [];
    if (safeSubProcs.length > 0) {
      const subProcIds = safeSubProcs.map((sp) => sp.id);
      subProcChems = await this.db
        .select({
          id: recipesSchema.recipe_step_sub_process_chemicals.id,
          sub_process_step_id: recipesSchema.recipe_step_sub_process_chemicals.sub_process_step_id,
          chemical_id: recipesSchema.recipe_step_sub_process_chemicals.chemical_id,
          dosage: recipesSchema.recipe_step_sub_process_chemicals.dosage,
          unit: recipesSchema.recipe_step_sub_process_chemicals.unit,
          chemical_name: chemicalsSchema.chemicals.chemical_name,
          chemical_code: chemicalsSchema.chemicals.chemical_code,
        })
        .from(recipesSchema.recipe_step_sub_process_chemicals)
        .leftJoin(chemicalsSchema.chemicals, eq(recipesSchema.recipe_step_sub_process_chemicals.chemical_id, chemicalsSchema.chemicals.id))
        .where(inArray(recipesSchema.recipe_step_sub_process_chemicals.sub_process_step_id, subProcIds));
    }

    const safeSpChems = Array.isArray(subProcChems) ? subProcChems : [];

    return {
      ...recipeRecord,
      steps: steps.map((step) => {
        const stepSubProcs = safeSubProcs
          .filter((sp) => sp.recipe_step_id === step.id)
          .map((sp) => ({
            ...sp,
            chemicals: safeSpChems.filter((c) => c.sub_process_step_id === sp.id),
          }));

        const rawTechParams = step.technical_parameters;
        const hasTechParams = Array.isArray(rawTechParams) && rawTechParams.length > 0;
        const technicalParameters = hasTechParams
          ? rawTechParams
          : (step.temperature_target || step.ramp_rate || step.dwell_time)
            ? [{
                ...(step.temperature_target ? { TEMP_TARGET: String(step.temperature_target) } : {}),
                ...(step.ramp_rate ? { RAMP_RATE: String(step.ramp_rate) } : {}),
                ...(step.dwell_time ? { DWELL_TIME: String(step.dwell_time) } : {}),
              }]
            : [];

        return {
          ...step,
          technical_parameters: technicalParameters,
          chemicals: safeChems.filter((c) => c.recipe_step_id === step.id),
          colors: safeColors.filter((c) => c.recipe_step_id === step.id),
          sub_processes: stepSubProcs,
        };
      }),
      processes: [],
    };
  }

  async deactivateRecipe(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(recipesSchema.recipes).where(eq(recipesSchema.recipes.id, id));
      if (existing.length === 0) throw new NotFoundException('Recipe not found');

      const recipe = existing[0];
      if (recipe.status !== 'ACTIVE') {
        throw new BadRequestException('Only ACTIVE recipes can be deactivated');
      }

      const result = await tx.update(recipesSchema.recipes)
        .set({ status: 'INACTIVE', updated_at: new Date() })
        .where(eq(recipesSchema.recipes.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DEACTIVATE_RECIPE',
        entityType: 'recipes',
        entityId: id,
        oldData: recipe,
        newData: result[0],
      });

      return result[0];
    });
  }

  async reactivateRecipe(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(recipesSchema.recipes).where(eq(recipesSchema.recipes.id, id));
      if (existing.length === 0) throw new NotFoundException('Recipe not found');

      const recipe = existing[0];
      if (recipe.status !== 'INACTIVE') {
        throw new BadRequestException('Only INACTIVE recipes can be reactivated');
      }

      const result = await tx.update(recipesSchema.recipes)
        .set({ status: 'ACTIVE', updated_at: new Date() })
        .where(eq(recipesSchema.recipes.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'REACTIVATE_RECIPE',
        entityType: 'recipes',
        entityId: id,
        oldData: recipe,
        newData: result[0],
      });

      return result[0];
    });
  }

  async removeRecipe(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(recipesSchema.recipes).where(eq(recipesSchema.recipes.id, id));
      if (existing.length === 0) throw new NotFoundException('Recipe not found');
      const recipe = existing[0];

      // Check references in programs
      const programsWithRecipe = await tx
        .select({ id: programsSchema.programs.id })
        .from(programsSchema.programs)
        .where(eq(programsSchema.programs.recipe_id, id));

      if (programsWithRecipe.length > 0) {
        throw new ConflictException(
          `Cannot delete recipe because it is referenced by ${programsWithRecipe.length} production program(s). Deactivate it instead.`
        );
      }

      // Find steps
      const steps = await tx.select({ id: recipesSchema.recipe_steps.id }).from(recipesSchema.recipe_steps).where(eq(recipesSchema.recipe_steps.recipe_id, id));
      for (const step of steps) {
        await tx.delete(recipesSchema.recipe_chemicals).where(eq(recipesSchema.recipe_chemicals.recipe_step_id, step.id));
      }
      await tx.delete(recipesSchema.recipe_steps).where(eq(recipesSchema.recipe_steps.recipe_id, id));

      const deleted = await tx.delete(recipesSchema.recipes).where(eq(recipesSchema.recipes.id, id)).returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DELETE_RECIPE',
        entityType: 'recipes',
        entityId: id,
        oldData: recipe,
        newData: null,
      });

      return { success: true, message: 'Recipe deleted successfully', deleted: deleted[0] };
    });
  }
}
