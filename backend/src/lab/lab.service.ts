import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as labSchema from '../drizzle/schema/lab.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import * as chemicalsSchema from '../drizzle/schema/chemicals.schema';
import { eq, and, sql, inArray } from 'drizzle-orm';
import { CreateLabTrialDto } from './dto/create-lab-trial.dto';
import { UpdateLabTrialDto } from './dto/update-lab-trial.dto';
import { CreateTrialStepDto } from './dto/create-trial-step.dto';
import { CreateStepChemicalDto } from './dto/create-step-chemical.dto';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class LabService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof labSchema & typeof recipesSchema & typeof mastersSchema & typeof chemicalsSchema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS lab_process_id_seq START WITH 1 INCREMENT BY 1;`);
    } catch (err) {
      console.error('Failed to initialize lab sequence:', err);
    }
  }

  private formatDatePrefix(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
  }

  async createTrial(createDto: CreateLabTrialDto, userId: string) {
    const density = parseFloat(createDto.color_density_percent);
    if (isNaN(density) || density < 0 || density > 100) {
      throw new BadRequestException('Color density percent must be between 0 and 100');
    }

    // Check if an approved recipe already exists for this composite key
    const existingRecipe = await this.db
      .select()
      .from(recipesSchema.recipes)
      .where(
        and(
          eq(recipesSchema.recipes.customer_id, createDto.customer_id),
          eq(recipesSchema.recipes.weaver_id, createDto.weaver_id),
          eq(recipesSchema.recipes.quality_id, createDto.quality_id),
          eq(recipesSchema.recipes.color_id, createDto.color_id),
          eq(recipesSchema.recipes.status, 'ACTIVE')
        )
      );

    if (existingRecipe.length > 0) {
      throw new ConflictException('An approved master recipe already exists for this Customer + Weaver + Quality + Color combination');
    }

    return await this.db.transaction(async (tx) => {
      try {
        const dateStr = this.formatDatePrefix();
        const seqResult = await tx.execute(sql`SELECT 'LAB-' || ${dateStr} || '-' || lpad(nextval('lab_process_id_seq')::text, 4, '0') as code`);
        const firstRow = (seqResult && seqResult[0]) ? (seqResult[0] as any) : null;
        const generatedLabProcessId = firstRow?.code || `LAB-${dateStr}-0001`;

        const trialPayload = {
          lab_process_id: generatedLabProcessId,
          customer_id: createDto.customer_id,
          weaver_id: createDto.weaver_id,
          quality_id: createDto.quality_id,
          color_id: createDto.color_id,
          target_color: createDto.target_color,
          color_density_percent: createDto.color_density_percent,
          lab_assistant_id: userId,
          status: 'PENDING',
        };

        const result = await tx.insert(labSchema.lab_trials).values(trialPayload as any).returning();
        const newTrial = result[0];

        await this.auditService.logTx(tx, {
          userId,
          action: 'LAB_TRIAL_CREATED',
          entityType: 'lab_trials',
          entityId: newTrial.id,
          newData: newTrial,
        });

        return newTrial;
      } catch (error: any) {
        if (error.code === '23505') {
          throw new ConflictException('Lab Process ID already exists');
        }
        throw error;
      }
    });
  }

  async findAllTrials() {
    return this.db.select().from(labSchema.lab_trials);
  }

  async findOneTrial(id: string) {
    const trialResult = await this.db.select().from(labSchema.lab_trials).where(eq(labSchema.lab_trials.id, id));
    if (trialResult.length === 0) {
      throw new NotFoundException('Lab trial not found');
    }

    const steps = await this.findStepsForTrial(id);

    return {
      ...trialResult[0],
      steps,
    };
  }

  async updateTrial(id: string, updateDto: UpdateLabTrialDto, userId: string) {
    const existing = await this.findOneTrial(id);
    if (existing.status !== 'PENDING') {
      throw new BadRequestException('Only PENDING lab trials can be updated');
    }

    if (updateDto.color_density_percent !== undefined) {
      const density = parseFloat(updateDto.color_density_percent);
      if (isNaN(density) || density < 0 || density > 100) {
        throw new BadRequestException('Color density percent must be between 0 and 100');
      }
    }

    return await this.db.transaction(async (tx) => {
      const updateData: any = { ...updateDto, updated_at: new Date() };
      const result = await tx
        .update(labSchema.lab_trials)
        .set(updateData)
        .where(eq(labSchema.lab_trials.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'LAB_TRIAL_UPDATED',
        entityType: 'lab_trials',
        entityId: id,
        oldData: existing,
        newData: result[0],
      });

      return result[0];
    });
  }

  async addStep(trialId: string, createDto: CreateTrialStepDto, userId: string) {
    const trial = await this.findOneTrial(trialId);
    if (trial.status !== 'PENDING') {
      throw new BadRequestException('Steps can only be added to PENDING lab trials');
    }

    const processResult = await this.db
      .select()
      .from(mastersSchema.processes)
      .where(eq(mastersSchema.processes.id, createDto.process_id));

    if (processResult.length === 0) {
      throw new NotFoundException('Process not found');
    }

    return await this.db.transaction(async (tx) => {
      const stepPayload = {
        lab_trial_id: trialId,
        recipe_id: null,
        revision_no: 1,
        sequence_no: createDto.sequence_no,
        process_id: createDto.process_id,
        temperature_target: createDto.temperature_target || null,
        ramp_rate: createDto.ramp_rate || null,
        dwell_time: createDto.dwell_time || null,
      };

      const result = await tx.insert(recipesSchema.recipe_steps).values(stepPayload as any).returning();
      const newStep = result[0];

      await this.auditService.logTx(tx, {
        userId,
        action: 'LAB_TRIAL_STEP_ADDED',
        entityType: 'recipe_steps',
        entityId: newStep.id,
        newData: newStep,
      });

      return newStep;
    });
  }

  async findStepsForTrial(trialId: string) {
    const steps = await this.db
      .select()
      .from(recipesSchema.recipe_steps)
      .where(eq(recipesSchema.recipe_steps.lab_trial_id, trialId));

    if (steps.length === 0) return [];

    const stepIds = steps.map((s) => s.id);
    const chemicals = await this.db
      .select()
      .from(recipesSchema.recipe_chemicals)
      .where(inArray(recipesSchema.recipe_chemicals.recipe_step_id, stepIds));

    return steps.map((step) => ({
      ...step,
      chemicals: chemicals.filter((c) => c.recipe_step_id === step.id),
    }));
  }

  async addChemicalToStep(trialId: string, stepId: string, createDto: CreateStepChemicalDto, userId: string) {
    const trial = await this.findOneTrial(trialId);
    if (trial.status !== 'PENDING') {
      throw new BadRequestException('Chemicals can only be added to PENDING lab trials');
    }

    const stepResult = await this.db
      .select()
      .from(recipesSchema.recipe_steps)
      .where(eq(recipesSchema.recipe_steps.id, stepId));

    if (stepResult.length === 0 || stepResult[0].lab_trial_id !== trialId) {
      throw new NotFoundException('Step not found on this lab trial');
    }

    const chemicalResult = await this.db
      .select()
      .from(chemicalsSchema.chemicals)
      .where(eq(chemicalsSchema.chemicals.id, createDto.chemical_id));

    if (chemicalResult.length === 0) {
      throw new NotFoundException('Chemical not found');
    }

    return await this.db.transaction(async (tx) => {
      const chemicalPayload = {
        recipe_step_id: stepId,
        chemical_id: createDto.chemical_id,
        dosage: createDto.dosage,
        unit: createDto.unit,
      };

      const result = await tx.insert(recipesSchema.recipe_chemicals).values(chemicalPayload as any).returning();
      const newChemical = result[0];

      await this.auditService.logTx(tx, {
        userId,
        action: 'RECIPE_CHEMICAL_ADDED',
        entityType: 'recipe_chemicals',
        entityId: newChemical.id,
        newData: newChemical,
      });

      return newChemical;
    });
  }

  async removeStep(trialId: string, stepId: string, userId: string) {
    const trial = await this.findOneTrial(trialId);
    if (trial.status !== 'PENDING') {
      throw new BadRequestException('Steps can only be removed from PENDING lab trials');
    }

    const stepResult = await this.db
      .select()
      .from(recipesSchema.recipe_steps)
      .where(eq(recipesSchema.recipe_steps.id, stepId));

    if (stepResult.length === 0 || stepResult[0].lab_trial_id !== trialId) {
      throw new NotFoundException('Step not found on this lab trial');
    }

    return await this.db.transaction(async (tx) => {
      await tx
        .delete(recipesSchema.recipe_chemicals)
        .where(eq(recipesSchema.recipe_chemicals.recipe_step_id, stepId));

      await tx
        .delete(recipesSchema.recipe_steps)
        .where(eq(recipesSchema.recipe_steps.id, stepId));

      await this.auditService.logTx(tx, {
        userId,
        action: 'LAB_TRIAL_STEP_REMOVED',
        entityType: 'recipe_steps',
        entityId: stepId,
        oldData: stepResult[0],
      });

      return { message: 'Step removed successfully' };
    });
  }
}
