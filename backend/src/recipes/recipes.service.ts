import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as labSchema from '../drizzle/schema/lab.schema';
import { eq, and, sql, inArray } from 'drizzle-orm';
import { ApproveTrialDto } from './dto/approve-trial.dto';
import { RejectTrialDto } from './dto/reject-trial.dto';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class RecipesService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof recipesSchema & typeof labSchema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS recipe_id_seq START WITH 1 INCREMENT BY 1;`);
    } catch (err) {
      console.error('Failed to initialize recipe sequence:', err);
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
    return await this.db.transaction(async (tx) => {
      // 1. Fetch lab trial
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

      if (!trial.customer_id || !trial.weaver_id || !trial.quality_id || !trial.color_id) {
        throw new BadRequestException('Lab trial is missing required customer, weaver, quality, or color binding');
      }

      const customerId = trial.customer_id;
      const weaverId = trial.weaver_id;
      const qualityId = trial.quality_id;
      const colorId = trial.color_id;

      // 2. Verify no active recipe exists for this composite key
      const existingRecipe = await tx
        .select()
        .from(recipesSchema.recipes)
        .where(
          and(
            eq(recipesSchema.recipes.customer_id, customerId),
            eq(recipesSchema.recipes.weaver_id, weaverId),
            eq(recipesSchema.recipes.quality_id, qualityId),
            eq(recipesSchema.recipes.color_id, colorId),
            eq(recipesSchema.recipes.status, 'ACTIVE')
          )
        );

      if (existingRecipe.length > 0) {
        throw new ConflictException('An active master recipe already exists for this Customer + Weaver + Quality + Color combination');
      }

      // 3. Generate recipe_id
      const dateStr = this.formatDatePrefix();
      const seqResult = await tx.execute(sql`SELECT 'REC-' || ${dateStr} || '-' || lpad(nextval('recipe_id_seq')::text, 4, '0') as code`);
      const firstRow = (seqResult && seqResult[0]) ? (seqResult[0] as any) : null;
      const generatedRecipeId = firstRow?.code || `REC-${dateStr}-0001`;

      const approvalTimestamp = new Date();

      // 4. Create Master Recipe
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

      // 5. Fetch original trial steps
      const trialSteps = await tx
        .select()
        .from(recipesSchema.recipe_steps)
        .where(eq(recipesSchema.recipe_steps.lab_trial_id, trialId));

      // 6. Clone steps and chemicals for the new recipe
      for (const step of trialSteps) {
        const stepPayload = {
          recipe_id: newRecipe.id,
          revision_no: 1,
          sequence_no: step.sequence_no,
          process_id: step.process_id,
          temperature_target: step.temperature_target,
          ramp_rate: step.ramp_rate,
          dwell_time: step.dwell_time,
          lab_trial_id: null, // Keep cloned steps attached to recipe_id only
        };

        const clonedStepResult = await tx.insert(recipesSchema.recipe_steps).values(stepPayload as any).returning();
        const clonedStep = clonedStepResult[0];

        // Fetch chemicals for original step
        const originalChemicals = await tx
          .select()
          .from(recipesSchema.recipe_chemicals)
          .where(eq(recipesSchema.recipe_chemicals.recipe_step_id, step.id));

        for (const chem of originalChemicals) {
          const chemPayload = {
            recipe_step_id: clonedStep.id,
            chemical_id: chem.chemical_id,
            dosage: chem.dosage,
            unit: chem.unit,
          };
          await tx.insert(recipesSchema.recipe_chemicals).values(chemPayload as any);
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

      // 8. Transactional Audit Logging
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

      return newRecipe;
    });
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

      await this.auditService.logTx(tx, {
        userId,
        action: 'LAB_TRIAL_REJECTED',
        entityType: 'lab_trials',
        entityId: trialId,
        oldData: trial,
        newData: updatedTrialResult[0],
      });

      return updatedTrialResult[0];
    });
  }

  async findAllRecipes() {
    return this.db.select().from(recipesSchema.recipes);
  }

  async findOneRecipe(id: string) {
    const recipeResult = await this.db
      .select()
      .from(recipesSchema.recipes)
      .where(eq(recipesSchema.recipes.id, id));

    if (recipeResult.length === 0) {
      throw new NotFoundException('Recipe not found');
    }

    const steps = await this.db
      .select()
      .from(recipesSchema.recipe_steps)
      .where(eq(recipesSchema.recipe_steps.recipe_id, id));

    if (steps.length === 0) {
      return {
        ...recipeResult[0],
        steps: [],
      };
    }

    const stepIds = steps.map((s) => s.id);
    const chemicals = await this.db
      .select()
      .from(recipesSchema.recipe_chemicals)
      .where(inArray(recipesSchema.recipe_chemicals.recipe_step_id, stepIds));

    return {
      ...recipeResult[0],
      steps: steps.map((step) => ({
        ...step,
        chemicals: chemicals.filter((c) => c.recipe_step_id === step.id),
      })),
    };
  }
}
