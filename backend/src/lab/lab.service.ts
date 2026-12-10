import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as labSchema from '../drizzle/schema/lab.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import * as chemicalsSchema from '../drizzle/schema/chemicals.schema';
import * as auditSchema from '../drizzle/schema/audit.schema';
import { eq, and, or, sql, inArray, desc, asc } from 'drizzle-orm';
import { CreateLabTrialDto } from './dto/create-lab-trial.dto';
import { UpdateLabTrialDto } from './dto/update-lab-trial.dto';
import { CreateTrialStepDto } from './dto/create-trial-step.dto';
import { UpdateTrialStepDto } from './dto/update-trial-step.dto';
import { CreateStepChemicalDto } from './dto/create-step-chemical.dto';
import { CreateStepColorDto } from './dto/create-step-color.dto';
import { DuplicateTrialDto } from './dto/duplicate-trial.dto';
import { INSTRUCTION_TYPE_CATALOG } from './instruction-types.catalog';
import { AuditService } from '../audit/audit.service';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

import * as programsSchema from '../drizzle/schema/programs.schema';
import * as inwardSchema from '../drizzle/schema/inward.schema';
import { pgErrorCode } from '../common/utils/pg-error';

@Injectable()
export class LabService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof labSchema & typeof recipesSchema & typeof mastersSchema & typeof chemicalsSchema & typeof auditSchema & typeof programsSchema & typeof inwardSchema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS lab_process_id_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS sub_process_code_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS recipe_colors (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          recipe_step_id uuid REFERENCES recipe_steps(id) ON DELETE CASCADE,
          color_id uuid REFERENCES colors(id),
          dosage numeric(12, 3) NOT NULL,
          unit varchar(32) NOT NULL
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
      await this.db.execute(sql`
        ALTER TABLE lab_trials ADD COLUMN IF NOT EXISTS gsm numeric(10, 2);
        ALTER TABLE lab_trials ADD COLUMN IF NOT EXISTS glm numeric(10, 2);
        ALTER TABLE recipe_steps ADD COLUMN IF NOT EXISTS gsm numeric(10, 2);
        ALTER TABLE recipe_steps ADD COLUMN IF NOT EXISTS glm numeric(10, 2);
      `);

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
      console.error('Failed to initialize lab sequence or schema columns:', err);
    }
  }

  private formatDatePrefix(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
  }

  async createTrial(createDto: CreateLabTrialDto, userId: string, userRole?: string) {
    const densityStr = createDto.color_density_percent || '0.00';
    const density = parseFloat(densityStr);
    if (isNaN(density) || density < 0 || density > 100) {
      throw new BadRequestException('Color density percent must be between 0 and 100');
    }

    if (!createDto.quality_id) {
      throw new BadRequestException('Fabric Quality is required');
    }

    if (createDto.quality_id && createDto.color_id) {
      // Check if an approved recipe already exists for this combination
      const conditions = [
        createDto.customer_id ? eq(recipesSchema.recipes.customer_id, createDto.customer_id) : sql`${recipesSchema.recipes.customer_id} IS NULL`,
        createDto.weaver_id ? eq(recipesSchema.recipes.weaver_id, createDto.weaver_id) : sql`${recipesSchema.recipes.weaver_id} IS NULL`,
        eq(recipesSchema.recipes.quality_id, createDto.quality_id),
        eq(recipesSchema.recipes.color_id, createDto.color_id),
        eq(recipesSchema.recipes.status, 'ACTIVE'),
      ];

      const existingRecipe = await this.db
        .select()
        .from(recipesSchema.recipes)
        .where(and(...conditions));

      if (existingRecipe.length > 0) {
        throw new ConflictException('An approved master recipe already exists for this Customer + Weaver + Quality + Color combination');
      }
    }

    const targetColor = createDto.target_color && createDto.target_color.trim()
      ? createDto.target_color.trim()
      : null;

    return await this.db.transaction(async (tx) => {
      try {
        const dateStr = this.formatDatePrefix();
        const seqResult = await tx.execute(sql`SELECT 'LAB-' || ${dateStr} || '-' || lpad(nextval('lab_process_id_seq')::text, 4, '0') as code`);
        const firstRow = (seqResult && seqResult[0]) ? (seqResult[0] as any) : null;
        const generatedLabProcessId = firstRow?.code || `LAB-${dateStr}-0001`;

        const trialPayload = {
          lab_process_id: generatedLabProcessId,
          customer_id: createDto.customer_id || null,
          weaver_id: createDto.weaver_id || null,
          quality_id: createDto.quality_id || null,
          color_id: createDto.color_id || null,
          target_color: targetColor,
          color_density_percent: densityStr,
          gsm: createDto.gsm ? String(createDto.gsm) : null,
          glm: createDto.glm ? String(createDto.glm) : null,
          structure_version: 'v2',
          lab_assistant_id: userId,
          status: 'DRAFT',
          approved_by: null,
          approved_at: null,
        };

        const result = await tx.insert(labSchema.lab_trials).values(trialPayload as any).returning();
        const newTrial = result[0];

        // Insert initial steps if provided (attached to lab trial only, not recipe)
        const createdSteps: any[] = [];
        if (createDto.steps && Array.isArray(createDto.steps) && createDto.steps.length > 0) {
          for (let i = 0; i < createDto.steps.length; i++) {
            const stepDto = createDto.steps[i];
            const stepPayload = {
              lab_trial_id: newTrial.id,
              recipe_id: null,
              revision_no: 1,
              sequence_no: stepDto.sequence_no || (i + 1),
              process_id: stepDto.process_id,
              temperature_target: stepDto.temperature_target || null,
              ramp_rate: stepDto.ramp_rate || null,
              dwell_time: stepDto.dwell_time || null,
              gsm: stepDto.gsm ? String(stepDto.gsm) : null,
              glm: stepDto.glm ? String(stepDto.glm) : null,
              technical_parameters: stepDto.technical_parameters || [],
            };

            const stepRes = await tx.insert(recipesSchema.recipe_steps).values(stepPayload as any).returning();
            const createdStep = stepRes[0];

            const createdChems: any[] = [];
            if (stepDto.chemicals && Array.isArray(stepDto.chemicals) && stepDto.chemicals.length > 0) {
              for (const chem of stepDto.chemicals) {
                const chemRes = await tx.insert(recipesSchema.recipe_chemicals).values({
                  recipe_step_id: createdStep.id,
                  chemical_id: chem.chemical_id,
                  dosage: chem.dosage,
                  unit: chem.unit,
                } as any).returning();
                createdChems.push(chemRes[0]);
              }
            }

            const createdColors: any[] = [];
            if (stepDto.colors && Array.isArray(stepDto.colors) && stepDto.colors.length > 0) {
              for (const col of stepDto.colors) {
                const colRes = await tx.insert(recipesSchema.recipe_colors).values({
                  recipe_step_id: createdStep.id,
                  color_id: col.color_id,
                  dosage: col.dosage,
                  unit: col.unit,
                } as any).returning();
                createdColors.push(colRes[0]);
              }
            }

            const createdSubProcs: any[] = [];
            if (stepDto.sub_processes && Array.isArray(stepDto.sub_processes) && stepDto.sub_processes.length > 0) {
              for (let spIdx = 0; spIdx < stepDto.sub_processes.length; spIdx++) {
                const spDto = stepDto.sub_processes[spIdx];
                const spPayload = {
                  recipe_step_id: createdStep.id,
                  sub_process_id: spDto.sub_process_id || null,
                  sub_process_name: spDto.sub_process_name.trim(),
                  sequence_no: spDto.sequence_no || (spIdx + 1),
                  temperature_target: spDto.temperature_target || null,
                  dwell_time: spDto.dwell_time || null,
                };
                const spRes = await tx.insert(recipesSchema.recipe_step_sub_processes).values(spPayload as any).returning();
                const createdSp = spRes[0];

                const createdSpChems: any[] = [];
                if (spDto.chemicals && Array.isArray(spDto.chemicals) && spDto.chemicals.length > 0) {
                  for (const chem of spDto.chemicals) {
                    const chemRes = await tx.insert(recipesSchema.recipe_step_sub_process_chemicals).values({
                      sub_process_step_id: createdSp.id,
                      chemical_id: chem.chemical_id,
                      dosage: chem.dosage,
                      unit: chem.unit,
                    } as any).returning();
                    createdSpChems.push(chemRes[0]);
                  }
                }
                createdSubProcs.push({ ...createdSp, chemicals: createdSpChems });
              }
            }

            createdSteps.push({
              ...createdStep,
              chemicals: createdChems,
              colors: createdColors,
              sub_processes: createdSubProcs,
            });
          }
        }

        await this.auditService.logTx(tx, {
          userId,
          action: 'LAB_TRIAL_CREATED',
          entityType: 'lab_trials',
          entityId: newTrial.id,
          newData: { ...newTrial, steps: createdSteps },
        });

        return {
          ...newTrial,
          steps: createdSteps,
        };
      } catch (error: any) {
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Lab Process ID already exists');
        }
        throw error;
      }
    });
  }

  async findAllTrials(query?: PaginationQueryDto) {
    if (query?.all === 'true' || query?.all === true) {
      return this.db.select().from(labSchema.lab_trials).orderBy(desc(labSchema.lab_trials.created_at));
    }

    const { page, pageSize, offset } = getPaginationParams(query);
    const conditions: any[] = [];

    if (query?.status && query.status !== 'ALL') {
      conditions.push(eq(labSchema.lab_trials.status, query.status));
    }

    if (query?.search && query.search.trim()) {
      const s = `%${query.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(${labSchema.lab_trials.lab_process_id}) LIKE ${s} OR
          LOWER(COALESCE(${labSchema.lab_trials.target_color}, '')) LIKE ${s}
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(labSchema.lab_trials)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select()
      .from(labSchema.lab_trials)
      .where(whereClause)
      .orderBy(desc(labSchema.lab_trials.created_at), desc(labSchema.lab_trials.id))
      .limit(pageSize)
      .offset(offset);

    return buildPaginatedResult(rows, total, page, pageSize);
  }

  async findOneTrial(id: string) {
    const trialResult = await this.db.select().from(labSchema.lab_trials).where(eq(labSchema.lab_trials.id, id));
    if (trialResult.length === 0) {
      throw new NotFoundException('Lab trial not found');
    }

    const steps = await this.findStepsForTrial(id);

    // Retrieve latest rejection reason from audit logs
    const auditLogs = await this.db
      .select({
        action: auditSchema.audit_logs.action,
        created_at: auditSchema.audit_logs.created_at,
        new_data: auditSchema.audit_logs.new_data,
      })
      .from(auditSchema.audit_logs)
      .where(
        and(
          eq(auditSchema.audit_logs.entity_type, 'lab_trials'),
          eq(auditSchema.audit_logs.entity_id, id),
          eq(auditSchema.audit_logs.action, 'LAB_TRIAL_REJECTED')
        )
      )
      .orderBy(sql`${auditSchema.audit_logs.created_at} DESC`);

    const latestRejection = auditLogs.length > 0 ? auditLogs[0] : null;
    const latestRejectionReason = (latestRejection?.new_data as any)?.rejection_reason || null;

    return {
      ...trialResult[0],
      steps,
      latest_rejection_reason: latestRejectionReason,
      rejection_history: auditLogs,
    };
  }

  async updateTrial(id: string, updateDto: UpdateLabTrialDto, userId: string, userRole?: string) {
    const existing = await this.findOneTrial(id);
    if (existing.status === 'PENDING') {
      throw new BadRequestException('Pending lab trials are locked for review and cannot be edited');
    }
    if (existing.status === 'APPROVED') {
      throw new BadRequestException('Approved lab trials cannot be updated');
    }
    if (existing.status !== 'DRAFT' && existing.status !== 'REJECTED') {
      throw new BadRequestException('Only DRAFT or REJECTED lab trials can be updated');
    }

    if (updateDto.color_density_percent !== undefined) {
      const density = parseFloat(updateDto.color_density_percent);
      if (isNaN(density) || density < 0 || density > 100) {
        throw new BadRequestException('Color density percent must be between 0 and 100');
      }
    }

    return await this.db.transaction(async (tx) => {
      const updateData: any = { ...updateDto, updated_at: new Date() };
      if (updateDto.customer_id !== undefined) updateData.customer_id = updateDto.customer_id || null;
      if (updateDto.weaver_id !== undefined) updateData.weaver_id = updateDto.weaver_id || null;
      if (updateDto.color_id !== undefined) updateData.color_id = updateDto.color_id || null;
      if (updateDto.target_color !== undefined) updateData.target_color = updateDto.target_color ? updateDto.target_color.trim() : null;
      if (updateDto.gsm !== undefined) updateData.gsm = updateDto.gsm ? String(updateDto.gsm) : null;
      if (updateDto.glm !== undefined) updateData.glm = updateDto.glm ? String(updateDto.glm) : null;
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

  async submitForApproval(trialId: string, userId: string) {
    const trial = await this.findOneTrial(trialId);
    if (trial.status === 'APPROVED') {
      throw new BadRequestException('Approved lab trials cannot be submitted for approval');
    }
    if (trial.status === 'PENDING') {
      throw new BadRequestException('Lab trial is already pending approval');
    }
    if (trial.status !== 'DRAFT' && trial.status !== 'REJECTED') {
      throw new BadRequestException('Only DRAFT or REJECTED lab trials can be submitted for approval');
    }

    // Validation before submission
    const missing: string[] = [];
    if (!trial.quality_id) missing.push('Fabric Quality');

    if (trial.structure_version === 'v2') {
      const v2Processes = await this.db
        .select()
        .from(labSchema.lab_trial_processes)
        .where(eq(labSchema.lab_trial_processes.trial_id, trialId))
        .orderBy(asc(labSchema.lab_trial_processes.sequence_no));

      if (!v2Processes.length) {
        missing.push('At least one Main Process');
      } else {
        const processIds = v2Processes.map((p) => p.id);
        const operations = await this.db
          .select()
          .from(labSchema.lab_trial_operations)
          .where(inArray(labSchema.lab_trial_operations.trial_process_id, processIds))
          .orderBy(asc(labSchema.lab_trial_operations.sequence_no));

        for (let pIdx = 0; pIdx < v2Processes.length; pIdx++) {
          const proc = v2Processes[pIdx];
          const procOps = operations.filter((o) => o.trial_process_id === proc.id);
          if (!procOps.length) {
            missing.push(`At least one Operation in Main Process #${pIdx + 1}`);
          }
        }

        const operationIds = operations.map((o) => o.id);
        let instructions: any[] = [];
        if (operationIds.length) {
          instructions = await this.db
            .select()
            .from(labSchema.lab_trial_instructions)
            .where(inArray(labSchema.lab_trial_instructions.operation_id, operationIds))
            .orderBy(asc(labSchema.lab_trial_instructions.sequence_no));
        }

        for (const op of operations) {
          const opInsts = instructions.filter((i) => i.operation_id === op.id);
          if (!opInsts.length) {
            missing.push(`At least one Instruction in Operation "${op.operation_name}"`);
          } else {
            for (let iIdx = 0; iIdx < opInsts.length; iIdx++) {
              const inst = opInsts[iIdx];
              const def = INSTRUCTION_TYPE_CATALOG[inst.instruction_type];
              if (!def) {
                missing.push(`Valid instruction type on Operation "${op.operation_name}" instruction #${iIdx + 1}`);
              } else {
                const params = (inst.params as Record<string, any>) || {};
                for (const reqParam of def.requiredParams) {
                  if (params[reqParam] === undefined || params[reqParam] === null || String(params[reqParam]).trim() === '') {
                    missing.push(`Parameter "${reqParam}" on Operation "${op.operation_name}" instruction #${iIdx + 1}`);
                  }
                }
                if (def.requiresChemicalId && !inst.chemical_id) {
                  missing.push(`Chemical assignment on Operation "${op.operation_name}" instruction #${iIdx + 1}`);
                }
                if (def.requiresColorId && !inst.color_id) {
                  missing.push(`Color assignment on Operation "${op.operation_name}" instruction #${iIdx + 1}`);
                }
              }
            }
          }
        }
      }
    } else {
      if (!trial.steps || !Array.isArray(trial.steps) || trial.steps.length === 0) {
        missing.push('At least one Process Step');
      } else {
        for (let i = 0; i < trial.steps.length; i++) {
          const s = trial.steps[i];
          if (!s.process_id) {
            missing.push(`Process operation on Step #${i + 1}`);
          }
          if (s.chemicals && Array.isArray(s.chemicals)) {
            for (let j = 0; j < s.chemicals.length; j++) {
              const c = s.chemicals[j];
              const dosageNum = parseFloat(c.dosage);
              if (!c.chemical_id || isNaN(dosageNum) || dosageNum <= 0 || !c.unit) {
                missing.push(`Valid chemical and dosage on Step #${i + 1} chemical #${j + 1}`);
              }
            }
          }
          if (s.sub_processes && Array.isArray(s.sub_processes)) {
            for (let k = 0; k < s.sub_processes.length; k++) {
              const sp = s.sub_processes[k];
              if (!sp.sub_process_name || !sp.sub_process_name.trim()) {
                missing.push(`Sub-process name on Step #${i + 1} sub-process #${k + 1}`);
              }
              if (sp.chemicals && Array.isArray(sp.chemicals)) {
                for (let j = 0; j < sp.chemicals.length; j++) {
                  const c = sp.chemicals[j];
                  const dosageNum = parseFloat(c.dosage);
                  if (!c.chemical_id || isNaN(dosageNum) || dosageNum <= 0 || !c.unit) {
                    missing.push(`Valid chemical and dosage on Step #${i + 1} sub-process "${sp.sub_process_name}" chemical #${j + 1}`);
                  }
                }
              }
            }
          }
        }
      }
    }

    if (missing.length > 0) {
      throw new BadRequestException(`Validation failed before submission. Missing required information: ${missing.join(', ')}`);
    }

    // Check duplicate active recipe if both quality and color are specified
    if (trial.quality_id && trial.color_id) {
      const conditions = [
        trial.customer_id ? eq(recipesSchema.recipes.customer_id, trial.customer_id) : sql`${recipesSchema.recipes.customer_id} IS NULL`,
        trial.weaver_id ? eq(recipesSchema.recipes.weaver_id, trial.weaver_id) : sql`${recipesSchema.recipes.weaver_id} IS NULL`,
        eq(recipesSchema.recipes.quality_id, trial.quality_id as string),
        eq(recipesSchema.recipes.color_id, trial.color_id as string),
        eq(recipesSchema.recipes.status, 'ACTIVE'),
      ];

      const existingRecipe = await this.db
        .select()
        .from(recipesSchema.recipes)
        .where(and(...conditions));

      if (existingRecipe.length > 0 && existingRecipe[0].id !== trialId) {
        throw new ConflictException('An active master recipe already exists for this Customer + Weaver + Quality + Color combination');
      }
    }

    const wasRejected = trial.status === 'REJECTED';

    return await this.db.transaction(async (tx) => {
      const result = await tx
        .update(labSchema.lab_trials)
        .set({
          status: 'PENDING',
          updated_at: new Date(),
        })
        .where(eq(labSchema.lab_trials.id, trialId))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: wasRejected ? 'LAB_TRIAL_RESUBMITTED' : 'LAB_TRIAL_SUBMITTED_FOR_APPROVAL',
        entityType: 'lab_trials',
        entityId: trialId,
        oldData: trial,
        newData: result[0],
      });

      return result[0];
    });
  }

  async resubmitTrial(trialId: string, userId: string) {
    return this.submitForApproval(trialId, userId);
  }

  async duplicateTrial(trialId: string, dto: DuplicateTrialDto, userId: string) {
    const sourceTrial = await this.findOneTrial(trialId);
    const sourceSteps = await this.findStepsForTrial(trialId);

    const customerId = dto.customer_id !== undefined ? (dto.customer_id || null) : sourceTrial.customer_id;
    const weaverId = dto.weaver_id !== undefined ? (dto.weaver_id || null) : sourceTrial.weaver_id;
    const qualityId = dto.quality_id || sourceTrial.quality_id;
    const colorId = dto.color_id !== undefined ? (dto.color_id || null) : sourceTrial.color_id;
    const targetColor = dto.target_color !== undefined
      ? (dto.target_color ? dto.target_color.trim() : null)
      : (sourceTrial.target_color ? `${sourceTrial.target_color} (Copy)` : null);
    const colorDensityPercent = dto.color_density_percent || sourceTrial.color_density_percent || '0.00';
    const gsm = dto.gsm !== undefined ? (dto.gsm || null) : sourceTrial.gsm;
    const glm = dto.glm !== undefined ? (dto.glm || null) : sourceTrial.glm;

    if (!qualityId) {
      throw new BadRequestException('Duplicate trial requires fabric quality binding');
    }

    if (qualityId && colorId) {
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
    }

    return await this.db.transaction(async (tx) => {
      const dateStr = this.formatDatePrefix();
      const seqResult = await tx.execute(sql`SELECT 'LAB-' || ${dateStr} || '-' || lpad(nextval('lab_process_id_seq')::text, 4, '0') as code`);
      const firstRow = (seqResult && seqResult[0]) ? (seqResult[0] as any) : null;
      const generatedLabProcessId = firstRow?.code || `LAB-${dateStr}-0001`;

      const isV2 = sourceTrial.structure_version === 'v2';
      const trialPayload = {
        lab_process_id: generatedLabProcessId,
        customer_id: customerId,
        weaver_id: weaverId,
        quality_id: qualityId,
        color_id: colorId,
        target_color: targetColor,
        color_density_percent: colorDensityPercent,
        gsm,
        glm,
        structure_version: isV2 ? 'v2' : 'v1',
        lab_assistant_id: userId,
        status: 'DRAFT',
      };

      const newTrialRes = await tx.insert(labSchema.lab_trials).values(trialPayload as any).returning();
      const newTrial = newTrialRes[0];

      if (isV2) {
        const sourceProcesses = await tx
          .select()
          .from(labSchema.lab_trial_processes)
          .where(eq(labSchema.lab_trial_processes.trial_id, trialId))
          .orderBy(asc(labSchema.lab_trial_processes.sequence_no));

        for (const sp of sourceProcesses) {
          const [clonedProc] = await tx
            .insert(labSchema.lab_trial_processes)
            .values({
              trial_id: newTrial.id,
              process_id: sp.process_id,
              sequence_no: sp.sequence_no,
              notes: sp.notes,
            })
            .returning();

          const sourceOperations = await tx
            .select()
            .from(labSchema.lab_trial_operations)
            .where(eq(labSchema.lab_trial_operations.trial_process_id, sp.id))
            .orderBy(asc(labSchema.lab_trial_operations.sequence_no));

          for (const so of sourceOperations) {
            const [clonedOp] = await tx
              .insert(labSchema.lab_trial_operations)
              .values({
                trial_process_id: clonedProc.id,
                operation_name: so.operation_name,
                operation_type_id: so.operation_type_id,
                sequence_no: so.sequence_no,
                notes: so.notes,
              })
              .returning();

            const sourceInstructions = await tx
              .select()
              .from(labSchema.lab_trial_instructions)
              .where(eq(labSchema.lab_trial_instructions.operation_id, so.id))
              .orderBy(asc(labSchema.lab_trial_instructions.sequence_no));

            for (const si of sourceInstructions) {
              await tx.insert(labSchema.lab_trial_instructions).values({
                operation_id: clonedOp.id,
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
            duplicated_from_trial_id: sourceTrial.lab_process_id,
          },
        });

        return newTrial;
      }

      const clonedSteps: any[] = [];
      for (const step of sourceSteps) {
        const stepPayload = {
          lab_trial_id: newTrial.id,
          recipe_id: null,
          revision_no: 1,
          sequence_no: step.sequence_no,
          process_id: step.process_id,
          temperature_target: step.temperature_target,
          ramp_rate: step.ramp_rate,
          dwell_time: step.dwell_time,
          gsm: step.gsm ? String(step.gsm) : null,
          glm: step.glm ? String(step.glm) : null,
          technical_parameters: step.technical_parameters || [],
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

        const clonedSubProcs: any[] = [];
        if (step.sub_processes && Array.isArray(step.sub_processes)) {
          for (let spIdx = 0; spIdx < step.sub_processes.length; spIdx++) {
            const sp = step.sub_processes[spIdx];
            const spPayload = {
              recipe_step_id: clonedStep.id,
              sub_process_id: sp.sub_process_id || null,
              sub_process_name: sp.sub_process_name,
              sequence_no: sp.sequence_no || (spIdx + 1),
              temperature_target: sp.temperature_target || null,
              dwell_time: sp.dwell_time || null,
            };
            const clonedSpRes = await tx.insert(recipesSchema.recipe_step_sub_processes).values(spPayload as any).returning();
            const clonedSp = clonedSpRes[0];

            const clonedSpChems: any[] = [];
            if (sp.chemicals && Array.isArray(sp.chemicals)) {
              for (const chem of sp.chemicals) {
                const chemRes = await tx.insert(recipesSchema.recipe_step_sub_process_chemicals).values({
                  sub_process_step_id: clonedSp.id,
                  chemical_id: chem.chemical_id,
                  dosage: chem.dosage,
                  unit: chem.unit,
                } as any).returning();
                clonedSpChems.push(chemRes[0]);
              }
            }
            clonedSubProcs.push({ ...clonedSp, chemicals: clonedSpChems });
          }
        }

        clonedSteps.push({ ...clonedStep, chemicals: clonedChems, colors: clonedColors, sub_processes: clonedSubProcs });
      }

      await this.auditService.logTx(tx, {
        userId,
        action: 'LAB_TRIAL_CREATED',
        entityType: 'lab_trials',
        entityId: newTrial.id,
        newData: {
          ...newTrial,
          steps: clonedSteps,
          duplicated_from_trial_id: sourceTrial.lab_process_id,
        },
      });

      return {
        ...newTrial,
        steps: clonedSteps,
      };
    });
  }

  async addStep(trialId: string, createDto: CreateTrialStepDto, userId: string, userRole?: string) {
    const trial = await this.findOneTrial(trialId);
    if (trial.status === 'PENDING') {
      throw new BadRequestException('Pending lab trials are locked for review and cannot be modified');
    }
    if (trial.status === 'APPROVED') {
      throw new BadRequestException('Approved lab trials cannot be modified');
    }
    if (trial.status !== 'DRAFT' && trial.status !== 'REJECTED') {
      throw new BadRequestException('Steps can only be added to DRAFT or REJECTED lab trials');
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
        gsm: createDto.gsm ? String(createDto.gsm) : null,
        glm: createDto.glm ? String(createDto.glm) : null,
        technical_parameters: createDto.technical_parameters || [],
      };

      const result = await tx.insert(recipesSchema.recipe_steps).values(stepPayload as any).returning();
      const newStep = result[0];

      const createdChems: any[] = [];
      if (createDto.chemicals && Array.isArray(createDto.chemicals) && createDto.chemicals.length > 0) {
        for (const chem of createDto.chemicals) {
          const chemRes = await tx.insert(recipesSchema.recipe_chemicals).values({
            recipe_step_id: newStep.id,
            chemical_id: chem.chemical_id,
            dosage: chem.dosage,
            unit: chem.unit,
          } as any).returning();
          createdChems.push(chemRes[0]);
        }
      }

      const createdColors: any[] = [];
      if (createDto.colors && Array.isArray(createDto.colors) && createDto.colors.length > 0) {
        for (const col of createDto.colors) {
          const colRes = await tx.insert(recipesSchema.recipe_colors).values({
            recipe_step_id: newStep.id,
            color_id: col.color_id,
            dosage: col.dosage,
            unit: col.unit,
          } as any).returning();
          createdColors.push(colRes[0]);
        }
      }

      const createdSubProcs: any[] = [];
      if (createDto.sub_processes && Array.isArray(createDto.sub_processes) && createDto.sub_processes.length > 0) {
        for (let spIdx = 0; spIdx < createDto.sub_processes.length; spIdx++) {
          const spDto = createDto.sub_processes[spIdx];
          const spPayload = {
            recipe_step_id: newStep.id,
            sub_process_id: spDto.sub_process_id || null,
            sub_process_name: spDto.sub_process_name.trim(),
            sequence_no: spDto.sequence_no || (spIdx + 1),
            temperature_target: spDto.temperature_target || null,
            dwell_time: spDto.dwell_time || null,
          };
          const spRes = await tx.insert(recipesSchema.recipe_step_sub_processes).values(spPayload as any).returning();
          const createdSp = spRes[0];

          const createdSpChems: any[] = [];
          if (spDto.chemicals && Array.isArray(spDto.chemicals) && spDto.chemicals.length > 0) {
            for (const chem of spDto.chemicals) {
              const chemRes = await tx.insert(recipesSchema.recipe_step_sub_process_chemicals).values({
                sub_process_step_id: createdSp.id,
                chemical_id: chem.chemical_id,
                dosage: chem.dosage,
                unit: chem.unit,
              } as any).returning();
              createdSpChems.push(chemRes[0]);
            }
          }
          createdSubProcs.push({ ...createdSp, chemicals: createdSpChems });
        }
      }

      await this.auditService.logTx(tx, {
        userId,
        action: 'LAB_TRIAL_STEP_ADDED',
        entityType: 'recipe_steps',
        entityId: newStep.id,
        newData: { ...newStep, chemicals: createdChems, colors: createdColors, sub_processes: createdSubProcs },
      });

      return { ...newStep, chemicals: createdChems, colors: createdColors, sub_processes: createdSubProcs };
    });
  }

  async updateStep(trialId: string, stepId: string, updateDto: UpdateTrialStepDto, userId: string, userRole?: string) {
    const trial = await this.findOneTrial(trialId);
    if (trial.status === 'PENDING') {
      throw new BadRequestException('Pending lab trials are locked for review and cannot be modified');
    }
    if (trial.status === 'APPROVED') {
      throw new BadRequestException('Approved lab trials cannot be modified');
    }
    if (trial.status !== 'DRAFT' && trial.status !== 'REJECTED') {
      throw new BadRequestException('Steps can only be updated on DRAFT or REJECTED lab trials');
    }

    const stepResult = await this.db
      .select()
      .from(recipesSchema.recipe_steps)
      .where(eq(recipesSchema.recipe_steps.id, stepId));

    if (stepResult.length === 0 || stepResult[0].lab_trial_id !== trialId) {
      throw new NotFoundException('Step not found on this lab trial');
    }

    if (updateDto.process_id) {
      const processResult = await this.db
        .select()
        .from(mastersSchema.processes)
        .where(eq(mastersSchema.processes.id, updateDto.process_id));

      if (processResult.length === 0) {
        throw new NotFoundException('Process not found');
      }
    }

    return await this.db.transaction(async (tx) => {
      const updateData: any = {};
      if (updateDto.sequence_no !== undefined) updateData.sequence_no = updateDto.sequence_no;
      if (updateDto.process_id !== undefined) updateData.process_id = updateDto.process_id;
      if (updateDto.temperature_target !== undefined) updateData.temperature_target = updateDto.temperature_target || null;
      if (updateDto.ramp_rate !== undefined) updateData.ramp_rate = updateDto.ramp_rate || null;
      if (updateDto.dwell_time !== undefined) updateData.dwell_time = updateDto.dwell_time || null;
      if (updateDto.gsm !== undefined) updateData.gsm = updateDto.gsm ? String(updateDto.gsm) : null;
      if (updateDto.glm !== undefined) updateData.glm = updateDto.glm ? String(updateDto.glm) : null;
      if (updateDto.technical_parameters !== undefined) updateData.technical_parameters = updateDto.technical_parameters;

      let result = [stepResult[0]];
      if (Object.keys(updateData).length > 0) {
        result = await tx
          .update(recipesSchema.recipe_steps)
          .set(updateData)
          .where(eq(recipesSchema.recipe_steps.id, stepId))
          .returning();
      }

      if (updateDto.chemicals !== undefined) {
        await tx.delete(recipesSchema.recipe_chemicals).where(eq(recipesSchema.recipe_chemicals.recipe_step_id, stepId));
        if (Array.isArray(updateDto.chemicals) && updateDto.chemicals.length > 0) {
          for (const chem of updateDto.chemicals) {
            await tx.insert(recipesSchema.recipe_chemicals).values({
              recipe_step_id: stepId,
              chemical_id: chem.chemical_id,
              dosage: chem.dosage,
              unit: chem.unit,
            } as any);
          }
        }
      }

      if (updateDto.colors !== undefined) {
        await tx.delete(recipesSchema.recipe_colors).where(eq(recipesSchema.recipe_colors.recipe_step_id, stepId));
        if (Array.isArray(updateDto.colors) && updateDto.colors.length > 0) {
          for (const col of updateDto.colors) {
            await tx.insert(recipesSchema.recipe_colors).values({
              recipe_step_id: stepId,
              color_id: col.color_id,
              dosage: col.dosage,
              unit: col.unit,
            } as any);
          }
        }
      }

      if (updateDto.sub_processes !== undefined) {
        const existingSubProcs = await tx
          .select({ id: recipesSchema.recipe_step_sub_processes.id })
          .from(recipesSchema.recipe_step_sub_processes)
          .where(eq(recipesSchema.recipe_step_sub_processes.recipe_step_id, stepId));
        const subProcIds = existingSubProcs.map((sp) => sp.id);
        if (subProcIds.length > 0) {
          await tx
            .delete(recipesSchema.recipe_step_sub_process_chemicals)
            .where(inArray(recipesSchema.recipe_step_sub_process_chemicals.sub_process_step_id, subProcIds));
        }
        await tx
          .delete(recipesSchema.recipe_step_sub_processes)
          .where(eq(recipesSchema.recipe_step_sub_processes.recipe_step_id, stepId));

        if (Array.isArray(updateDto.sub_processes) && updateDto.sub_processes.length > 0) {
          for (let spIdx = 0; spIdx < updateDto.sub_processes.length; spIdx++) {
            const spDto = updateDto.sub_processes[spIdx];
            const spPayload = {
              recipe_step_id: stepId,
              sub_process_id: spDto.sub_process_id || null,
              sub_process_name: spDto.sub_process_name.trim(),
              sequence_no: spDto.sequence_no || (spIdx + 1),
              temperature_target: spDto.temperature_target || null,
              dwell_time: spDto.dwell_time || null,
            };
            const spRes = await tx.insert(recipesSchema.recipe_step_sub_processes).values(spPayload as any).returning();
            const createdSp = spRes[0];

            if (spDto.chemicals && Array.isArray(spDto.chemicals) && spDto.chemicals.length > 0) {
              for (const chem of spDto.chemicals) {
                await tx.insert(recipesSchema.recipe_step_sub_process_chemicals).values({
                  sub_process_step_id: createdSp.id,
                  chemical_id: chem.chemical_id,
                  dosage: chem.dosage,
                  unit: chem.unit,
                } as any);
              }
            }
          }
        }
      }

      await this.auditService.logTx(tx, {
        userId,
        action: 'LAB_TRIAL_STEP_UPDATED',
        entityType: 'recipe_steps',
        entityId: stepId,
        oldData: stepResult[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async reorderSteps(trialId: string, stepIds: string[], userId: string, userRole?: string) {
    const trial = await this.findOneTrial(trialId);
    if (trial.status === 'PENDING') {
      throw new BadRequestException('Pending lab trials are locked for review and cannot be modified');
    }
    if (trial.status === 'APPROVED') {
      throw new BadRequestException('Approved lab trials cannot be modified');
    }
    if (trial.status !== 'DRAFT' && trial.status !== 'REJECTED') {
      throw new BadRequestException('Steps can only be reordered on DRAFT or REJECTED lab trials');
    }

    const existingSteps = await this.db
      .select()
      .from(recipesSchema.recipe_steps)
      .where(eq(recipesSchema.recipe_steps.lab_trial_id, trialId));

    const existingIds = new Set(existingSteps.map((s) => s.id));
    for (const sId of stepIds) {
      if (!existingIds.has(sId)) {
        throw new BadRequestException(`Step ${sId} does not belong to lab trial ${trialId}`);
      }
    }

    return await this.db.transaction(async (tx) => {
      const updatedList: any[] = [];
      for (let i = 0; i < stepIds.length; i++) {
        const stepId = stepIds[i];
        const res = await tx
          .update(recipesSchema.recipe_steps)
          .set({ sequence_no: i + 1 })
          .where(eq(recipesSchema.recipe_steps.id, stepId))
          .returning();
        if (res[0]) updatedList.push(res[0]);
      }

      await this.auditService.logTx(tx, {
        userId,
        action: 'LAB_TRIAL_STEPS_REORDERED',
        entityType: 'lab_trials',
        entityId: trialId,
        newData: { step_ids: stepIds },
      });

      return updatedList;
    });
  }

  async findStepsForTrial(trialId: string) {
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
        gsm: recipesSchema.recipe_steps.gsm,
        glm: recipesSchema.recipe_steps.glm,
        technical_parameters: recipesSchema.recipe_steps.technical_parameters,
        process_name: mastersSchema.processes.process_name,
        process_code: mastersSchema.processes.process_code,
        visual_icon: mastersSchema.processes.visual_icon,
        required_machine_class: mastersSchema.processes.required_machine_class,
        applicable_parameters: mastersSchema.processes.applicable_parameters,
      })
      .from(recipesSchema.recipe_steps)
      .leftJoin(mastersSchema.processes, eq(recipesSchema.recipe_steps.process_id, mastersSchema.processes.id))
      .where(eq(recipesSchema.recipe_steps.lab_trial_id, trialId))
      .orderBy(sql`${recipesSchema.recipe_steps.sequence_no} ASC`);

    if (steps.length === 0) return [];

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

    return steps.map((step) => {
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
    });
  }

  async addChemicalToStep(trialId: string, stepId: string, createDto: CreateStepChemicalDto, userId: string, userRole?: string) {
    const trial = await this.findOneTrial(trialId);
    if (trial.status === 'PENDING') {
      throw new BadRequestException('Pending lab trials are locked for review and cannot be modified');
    }
    if (trial.status === 'APPROVED') {
      throw new BadRequestException('Approved lab trials cannot be modified');
    }
    if (trial.status !== 'DRAFT' && trial.status !== 'REJECTED') {
      throw new BadRequestException('Chemicals can only be added to DRAFT or REJECTED lab trials');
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

  async removeChemicalFromStep(trialId: string, stepId: string, chemicalId: string, userId: string, userRole?: string) {
    const trial = await this.findOneTrial(trialId);
    if (trial.status === 'PENDING') {
      throw new BadRequestException('Pending lab trials are locked for review and cannot be modified');
    }
    if (trial.status === 'APPROVED') {
      throw new BadRequestException('Approved lab trials cannot be modified');
    }
    if (trial.status !== 'DRAFT' && trial.status !== 'REJECTED') {
      throw new BadRequestException('Chemicals can only be removed from DRAFT or REJECTED lab trials');
    }

    return await this.db.transaction(async (tx) => {
      const deleted = await tx
        .delete(recipesSchema.recipe_chemicals)
        .where(
          and(
            eq(recipesSchema.recipe_chemicals.recipe_step_id, stepId),
            eq(recipesSchema.recipe_chemicals.id, chemicalId)
          )
        )
        .returning();

      if (deleted.length === 0) {
        throw new NotFoundException('Chemical not found on this step');
      }

      await this.auditService.logTx(tx, {
        userId,
        action: 'RECIPE_CHEMICAL_REMOVED',
        entityType: 'recipe_chemicals',
        entityId: chemicalId,
        oldData: deleted[0],
      });

      return { message: 'Chemical removed successfully' };
    });
  }

  async addColorToStep(trialId: string, stepId: string, createDto: CreateStepColorDto, userId: string, userRole?: string) {
    const trial = await this.findOneTrial(trialId);
    if (trial.status === 'PENDING') {
      throw new BadRequestException('Pending lab trials are locked for review and cannot be modified');
    }
    if (trial.status === 'APPROVED') {
      throw new BadRequestException('Approved lab trials cannot be modified');
    }
    if (trial.status !== 'DRAFT' && trial.status !== 'REJECTED') {
      throw new BadRequestException('Colors can only be added to DRAFT or REJECTED lab trials');
    }

    const stepResult = await this.db
      .select()
      .from(recipesSchema.recipe_steps)
      .where(eq(recipesSchema.recipe_steps.id, stepId));

    if (stepResult.length === 0 || stepResult[0].lab_trial_id !== trialId) {
      throw new NotFoundException('Step not found on this lab trial');
    }

    const colorResult = await this.db
      .select()
      .from(mastersSchema.colors)
      .where(eq(mastersSchema.colors.id, createDto.color_id));

    if (colorResult.length === 0) {
      throw new NotFoundException('Color not found');
    }

    return await this.db.transaction(async (tx) => {
      const colorPayload = {
        recipe_step_id: stepId,
        color_id: createDto.color_id,
        dosage: createDto.dosage,
        unit: createDto.unit,
      };

      const result = await tx.insert(recipesSchema.recipe_colors).values(colorPayload as any).returning();
      const newColor = result[0];

      await this.auditService.logTx(tx, {
        userId,
        action: 'RECIPE_COLOR_ADDED',
        entityType: 'recipe_colors',
        entityId: newColor.id,
        newData: newColor,
      });

      return newColor;
    });
  }

  async removeColorFromStep(trialId: string, stepId: string, colorRowId: string, userId: string, userRole?: string) {
    const trial = await this.findOneTrial(trialId);
    if (trial.status === 'PENDING') {
      throw new BadRequestException('Pending lab trials are locked for review and cannot be modified');
    }
    if (trial.status === 'APPROVED') {
      throw new BadRequestException('Approved lab trials cannot be modified');
    }
    if (trial.status !== 'DRAFT' && trial.status !== 'REJECTED') {
      throw new BadRequestException('Colors can only be removed from DRAFT or REJECTED lab trials');
    }

    return await this.db.transaction(async (tx) => {
      const deleted = await tx
        .delete(recipesSchema.recipe_colors)
        .where(
          and(
            eq(recipesSchema.recipe_colors.recipe_step_id, stepId),
            eq(recipesSchema.recipe_colors.id, colorRowId)
          )
        )
        .returning();

      if (deleted.length === 0) {
        throw new NotFoundException('Color not found on this step');
      }

      await this.auditService.logTx(tx, {
        userId,
        action: 'RECIPE_COLOR_REMOVED',
        entityType: 'recipe_colors',
        entityId: colorRowId,
        oldData: deleted[0],
      });

      return { message: 'Color removed successfully' };
    });
  }

  async removeStep(trialId: string, stepId: string, userId: string, userRole?: string) {
    const trial = await this.findOneTrial(trialId);
    if (trial.status === 'PENDING') {
      throw new BadRequestException('Pending lab trials are locked for review and cannot be modified');
    }
    if (trial.status === 'APPROVED') {
      throw new BadRequestException('Approved lab trials cannot be modified');
    }
    if (trial.status !== 'DRAFT' && trial.status !== 'REJECTED') {
      throw new BadRequestException('Steps can only be removed from DRAFT or REJECTED lab trials');
    }

    const stepResult = await this.db
      .select()
      .from(recipesSchema.recipe_steps)
      .where(eq(recipesSchema.recipe_steps.id, stepId));

    if (stepResult.length === 0 || stepResult[0].lab_trial_id !== trialId) {
      throw new NotFoundException('Step not found on this lab trial');
    }

    return await this.db.transaction(async (tx) => {
      const existingSubProcs = await tx
        .select({ id: recipesSchema.recipe_step_sub_processes.id })
        .from(recipesSchema.recipe_step_sub_processes)
        .where(eq(recipesSchema.recipe_step_sub_processes.recipe_step_id, stepId));
      const subProcIds = existingSubProcs.map((sp) => sp.id);
      if (subProcIds.length > 0) {
        await tx
          .delete(recipesSchema.recipe_step_sub_process_chemicals)
          .where(inArray(recipesSchema.recipe_step_sub_process_chemicals.sub_process_step_id, subProcIds));
      }
      await tx
        .delete(recipesSchema.recipe_step_sub_processes)
        .where(eq(recipesSchema.recipe_step_sub_processes.recipe_step_id, stepId));

      await tx
        .delete(recipesSchema.recipe_chemicals)
        .where(eq(recipesSchema.recipe_chemicals.recipe_step_id, stepId));

      await tx
        .delete(recipesSchema.recipe_colors)
        .where(eq(recipesSchema.recipe_colors.recipe_step_id, stepId));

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

  async deleteTrial(trialId: string, userId: string) {
    const trial = await this.findOneTrial(trialId);
    if (!trial) {
      throw new NotFoundException('Lab trial not found');
    }

    if (trial.status === 'APPROVED') {
      throw new ConflictException('Approved lab trials cannot be deleted as they form core production history');
    }

    return await this.db.transaction(async (tx) => {
      // Check references in programs
      const associatedRecipes = await tx
        .select({ id: recipesSchema.recipes.id })
        .from(recipesSchema.recipes)
        .where(
          or(
            eq(recipesSchema.recipes.id, trialId),
            trial.lab_process_id ? eq(recipesSchema.recipes.recipe_id, trial.lab_process_id) : sql`1=0`
          )
        );
      const recipeIdsToCheck = [trialId, ...associatedRecipes.map((r) => r.id)];

      const programsWithRecipe = await tx
        .select({ id: programsSchema.programs.id })
        .from(programsSchema.programs)
        .where(inArray(programsSchema.programs.recipe_id, recipeIdsToCheck));

      if (programsWithRecipe.length > 0) {
        throw new ConflictException(
          `Cannot delete lab trial because it is referenced by ${programsWithRecipe.length} production program(s).`
        );
      }

      // Find all steps
      const steps = await tx.select({ id: recipesSchema.recipe_steps.id }).from(recipesSchema.recipe_steps).where(eq(recipesSchema.recipe_steps.lab_trial_id, trialId));
      const stepIds = steps.map((s) => s.id);
      if (stepIds.length > 0) {
        const existingSubProcs = await tx
          .select({ id: recipesSchema.recipe_step_sub_processes.id })
          .from(recipesSchema.recipe_step_sub_processes)
          .where(inArray(recipesSchema.recipe_step_sub_processes.recipe_step_id, stepIds));
        const subProcIds = existingSubProcs.map((sp) => sp.id);
        if (subProcIds.length > 0) {
          await tx
            .delete(recipesSchema.recipe_step_sub_process_chemicals)
            .where(inArray(recipesSchema.recipe_step_sub_process_chemicals.sub_process_step_id, subProcIds));
        }
        await tx
          .delete(recipesSchema.recipe_step_sub_processes)
          .where(inArray(recipesSchema.recipe_step_sub_processes.recipe_step_id, stepIds));

        for (const step of steps) {
          await tx.delete(recipesSchema.recipe_chemicals).where(eq(recipesSchema.recipe_chemicals.recipe_step_id, step.id));
          await tx.delete(recipesSchema.recipe_colors).where(eq(recipesSchema.recipe_colors.recipe_step_id, step.id));
        }
        await tx.delete(recipesSchema.recipe_steps).where(eq(recipesSchema.recipe_steps.lab_trial_id, trialId));
      }

      // If draft recipe placeholder exists, delete it
      await tx.delete(recipesSchema.recipes).where(
        or(
          eq(recipesSchema.recipes.id, trialId),
          trial.lab_process_id ? eq(recipesSchema.recipes.recipe_id, trial.lab_process_id) : sql`1=0`
        )
      );

      // Delete lab trial
      const deleted = await tx.delete(labSchema.lab_trials).where(eq(labSchema.lab_trials.id, trialId)).returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DELETE_LAB_TRIAL',
        entityType: 'lab_trials',
        entityId: trialId,
        oldData: trial,
        newData: null,
      });

      return { success: true, message: 'Lab trial deleted successfully', deleted: deleted[0] };
    });
  }
}
