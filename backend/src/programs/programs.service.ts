import { Injectable, Inject, OnModuleInit, NotFoundException, ConflictException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { sql, eq, and, desc, asc, or, inArray } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import { RecipesService } from '../recipes/recipes.service';
import * as inwardSchema from '../drizzle/schema/inward.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import * as programsSchema from '../drizzle/schema/programs.schema';
import * as executionSchema from '../drizzle/schema/execution.schema';
import * as qcSchema from '../drizzle/schema/qc.schema';
import * as outwardSchema from '../drizzle/schema/outward.schema';
import * as auditSchema from '../drizzle/schema/audit.schema';
import * as securitySchema from '../drizzle/schema/security.schema';
import * as hrSchema from '../drizzle/schema/hr.schema';
import * as labSchema from '../drizzle/schema/lab.schema';
import { CreateProgramDto } from './dto/create-program.dto';
import { CreateProgramDirectDto } from './dto/create-program-direct.dto';
import { ProgramsQueryDto } from './dto/programs-query.dto';
import { UpdateProgramRecipeDto } from './dto/update-program-recipe.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';
import { pgErrorCode } from '../common/utils/pg-error';

type Schema = typeof inwardSchema & typeof recipesSchema & typeof mastersSchema & typeof programsSchema & typeof executionSchema & typeof qcSchema & typeof outwardSchema & typeof auditSchema & typeof securitySchema & typeof hrSchema & typeof labSchema;

@Injectable()
export class ProgramsService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
    private planningGateway: PlanningGateway,
    private recipesService: RecipesService,
  ) {}

  async onModuleInit() {
    await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS program_id_seq START 1;`);
    await this.db.execute(sql`ALTER TABLE programs ALTER COLUMN assigned_shade_meters DROP NOT NULL;`);
    await this.db.execute(sql`ALTER TABLE programs ADD COLUMN IF NOT EXISTS number_of_rolls integer;`);
    await this.db.execute(sql`ALTER TABLE programs ADD COLUMN IF NOT EXISTS meters_used numeric(14, 3);`);
    await this.db.execute(sql`ALTER TABLE programs ADD COLUMN IF NOT EXISTS is_recipe_customized boolean DEFAULT false;`);
    await this.db.execute(sql`
      CREATE TABLE IF NOT EXISTS program_rolls (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        program_id uuid NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        piece_id uuid NOT NULL REFERENCES inward_pieces(id),
        created_at timestamp with time zone NOT NULL DEFAULT now(),
        UNIQUE(program_id, piece_id)
      );
    `);
    await this.db.execute(sql`
      CREATE TABLE IF NOT EXISTS program_recipe_overrides (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        program_id uuid NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        master_recipe_id uuid NOT NULL REFERENCES recipes(id),
        master_revision_no integer NOT NULL DEFAULT 1,
        custom_processes jsonb NOT NULL,
        modified_parameters jsonb DEFAULT '[]'::jsonb,
        updated_by uuid REFERENCES users(id),
        created_at timestamp with time zone NOT NULL DEFAULT now(),
        updated_at timestamp with time zone NOT NULL DEFAULT now(),
        UNIQUE(program_id)
      );
    `);
  }

  async createProgram(dto: CreateProgramDto, userId: string) {
    const requestedMeters = parseFloat(dto.assigned_shade_meters);
    if (isNaN(requestedMeters) || requestedMeters <= 0) {
      throw new BadRequestException('assigned_shade_meters must be a positive number');
    }

    const hasTotalWater = dto.total_water_liters !== undefined && dto.total_water_liters !== null && String(dto.total_water_liters).trim() !== '';
    let totalWater: number | null = null;
    if (hasTotalWater) {
      totalWater = parseFloat(String(dto.total_water_liters));
      if (isNaN(totalWater) || totalWater < 0) {
        throw new BadRequestException('total_water_liters must be a non-negative number');
      }
    }

    const hasTotalFabricWeight = dto.total_fabric_weight_kg !== undefined && dto.total_fabric_weight_kg !== null && String(dto.total_fabric_weight_kg).trim() !== '';
    let totalFabricWeight: number | null = null;
    if (hasTotalFabricWeight) {
      totalFabricWeight = parseFloat(String(dto.total_fabric_weight_kg));
      if (isNaN(totalFabricWeight) || totalFabricWeight < 0) {
        throw new BadRequestException('total_fabric_weight_kg must be a non-negative number');
      }
    }

    return await this.db.transaction(async (tx) => {
      // 1. SELECT shade_splits FOR UPDATE NOWAIT
      let shadeSplits: any[];
      try {
        shadeSplits = await tx
          .select()
          .from(inwardSchema.shade_splits)
          .where(eq(inwardSchema.shade_splits.id, dto.shade_split_id))
          .for('update', { noWait: true });
      } catch (err: any) {
        if (pgErrorCode(err) === '55P03') { // lock_not_available
          throw new ConflictException('Shade split is currently being locked by another process');
        }
        throw err;
      }

      if (shadeSplits.length === 0) {
        throw new NotFoundException('Shade split not found');
      }

      const shadeSplit = shadeSplits[0];

      // 3. Validate remaining meters
      const remainingMeters = parseFloat(shadeSplit.remaining_meters);
      if (requestedMeters > remainingMeters) {
        throw new ConflictException('Insufficient remaining meters');
      }

      // 4. Get inward_lot context
      const lots = await tx
        .select()
        .from(inwardSchema.inward_lots)
        .where(eq(inwardSchema.inward_lots.id, shadeSplit.lot_id!));
      if (lots.length === 0) throw new NotFoundException('Inward lot not found');
      const inwardLot = lots[0];

      // 5. Get recipe / lab trial
      const recipeRows = await tx
        .select()
        .from(recipesSchema.recipes)
        .where(eq(recipesSchema.recipes.id, dto.recipe_id));
      let recipe: any = recipeRows.length > 0 ? recipeRows[0] : null;
      if (!recipe) {
        const trialRows = await tx
          .select()
          .from(labSchema.lab_trials)
          .where(eq(labSchema.lab_trials.id, dto.recipe_id));
        if (trialRows.length > 0) {
          recipe = trialRows[0];
          const existingInRecipes = await tx
            .select()
            .from(recipesSchema.recipes)
            .where(eq(recipesSchema.recipes.id, recipe.id));
          if (existingInRecipes.length === 0) {
            await tx.insert(recipesSchema.recipes).values({
              id: recipe.id,
              recipe_id: recipe.lab_process_id,
              customer_id: recipe.customer_id || null,
              weaver_id: recipe.weaver_id || null,
              quality_id: recipe.quality_id,
              color_id: recipe.color_id || null,
              revision_no: 1,
              status: recipe.status === 'DRAFT' ? 'DRAFT' : 'PENDING',
            } as any);
          }
        }
      }
      if (!recipe) throw new NotFoundException('Recipe not found');

      const isApproved = recipe.status === 'ACTIVE' || recipe.status === 'APPROVED';
      const programStatus = isApproved ? 'PENDING_ALLOTMENT' : 'PENDING_RECIPE_APPROVAL';
      const firstStepStatus = isApproved ? 'PENDING_ALLOTMENT' : 'PENDING_RECIPE_APPROVAL';

      // 6. Validate recipe compatibility
      if (
        recipe.customer_id !== inwardLot.customer_id ||
        recipe.weaver_id !== inwardLot.weaver_id ||
        recipe.quality_id !== inwardLot.quality_id ||
        recipe.color_id !== shadeSplit.color_id
      ) {
        throw new ConflictException('INCOMPATIBLE_RECIPE');
      }

      // 6b. Validate customer scope of fabric quality
      const programQualityId = inwardLot.quality_id || recipe.quality_id;
      const programCustomerId = inwardLot.customer_id || recipe.customer_id;
      if (programQualityId && programCustomerId) {
        const qualityRows = await tx
          .select()
          .from(mastersSchema.qualities)
          .where(eq(mastersSchema.qualities.id, programQualityId));
        if (qualityRows.length > 0 && qualityRows[0].customer_scope === 'CUSTOMER_SPECIFIC') {
          const assignment = await tx
            .select()
            .from(mastersSchema.quality_customers)
            .where(
              and(
                eq(mastersSchema.quality_customers.quality_id, programQualityId),
                eq(mastersSchema.quality_customers.customer_id, programCustomerId)
              )
            );
          if (assignment.length === 0) {
            throw new ConflictException(`Fabric quality "${qualityRows[0].quality_name}" is customer-specific and not assigned to this customer.`);
          }
        }
      }

      // 7. Get recipe steps (support v2 Master Recipe -> v2 Lab Trial -> v1 legacy)
      let steps: {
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
        .where(eq(recipesSchema.recipe_processes.recipe_id, recipe.id))
        .orderBy(asc(recipesSchema.recipe_processes.sequence_no));

      if (steps.length === 0) {
        steps = await tx
          .select({
            sequence_no: labSchema.lab_trial_processes.sequence_no,
            process_id: labSchema.lab_trial_processes.process_id,
            required_machine_class: mastersSchema.processes.required_machine_class,
          })
          .from(labSchema.lab_trial_processes)
          .innerJoin(mastersSchema.processes, eq(labSchema.lab_trial_processes.process_id, mastersSchema.processes.id))
          .where(eq(labSchema.lab_trial_processes.trial_id, recipe.id))
          .orderBy(asc(labSchema.lab_trial_processes.sequence_no));
      }

      if (steps.length === 0) {
        const v1Steps = await tx
          .select({
            sequence_no: recipesSchema.recipe_steps.sequence_no,
            process_id: recipesSchema.recipe_steps.process_id,
            required_machine_class: mastersSchema.processes.required_machine_class,
          })
          .from(recipesSchema.recipe_steps)
          .innerJoin(mastersSchema.processes, eq(recipesSchema.recipe_steps.process_id, mastersSchema.processes.id))
          .where(
            or(
              eq(recipesSchema.recipe_steps.recipe_id, recipe.id),
              eq(recipesSchema.recipe_steps.lab_trial_id, recipe.id)
            )
          )
          .orderBy(asc(recipesSchema.recipe_steps.sequence_no));
        steps = v1Steps.filter((s): s is { sequence_no: number; process_id: string; required_machine_class: string | null } => Boolean(s.process_id));
      }

      if (steps.length === 0) {
        throw new ConflictException('Recipe has no steps');
      }

      // 8. Generate program_id
      const now = new Date();
      const dateStr = now.getFullYear().toString() + (now.getMonth() + 1).toString().padStart(2, '0') + now.getDate().toString().padStart(2, '0');
      const seqResult = await tx.execute(sql`SELECT 'PRG-' || ${dateStr} || '-' || lpad(nextval('program_id_seq')::text, 4, '0') as code`);
      const programCode = (seqResult as any)[0].code;

      // 9. INSERT program
      const insertedPrograms = await tx.insert(programsSchema.programs).values({
        program_id: programCode,
        lot_id: inwardLot.id,
        shade_split_id: shadeSplit.id,
        recipe_id: recipe.id,
        assigned_shade_meters: dto.assigned_shade_meters,
        expected_completion_date: dto.expected_completion_date ? dto.expected_completion_date.split('T')[0] : null,
        total_water_liters: totalWater !== null ? totalWater.toFixed(3) : null,
        total_fabric_weight_kg: totalFabricWeight !== null ? totalFabricWeight.toFixed(3) : null,
        status: programStatus,
        priority: dto.priority ?? 0,
        created_by: userId,
        version: 1,
      }).returning();
      const newProgram = insertedPrograms[0];

      // 10. INSERT program steps
      const programStepsToInsert = steps.map((s, idx) => ({
        program_id: newProgram.id,
        sequence_no: s.sequence_no,
        process_id: s.process_id,
        recipe_revision_no: recipe.revision_no,
        required_machine_class: s.required_machine_class,
        status: (idx === 0) ? firstStepStatus : 'PENDING',
      }));

      await tx.insert(programsSchema.program_steps).values(programStepsToInsert);

      // 11. UPDATE shade split
      const newRemaining = remainingMeters - requestedMeters;
      await tx.update(inwardSchema.shade_splits)
        .set({
           remaining_meters: newRemaining.toFixed(3),
           updated_at: new Date(),
        })
        .where(eq(inwardSchema.shade_splits.id, shadeSplit.id));

      // 12. Audit log
      await this.auditService.logTx(tx, {
        userId,
        action: 'PROGRAM_CREATED',
        entityType: 'programs',
        entityId: newProgram.id,
        newData: newProgram,
        result: 'SUCCESS',
      });

      return { program: newProgram };
    }).then((res) => {
      // 13. Emit event after successful commit if PENDING_ALLOTMENT
      if (res.program.status === 'PENDING_ALLOTMENT') {
        this.planningGateway.emitToRoom('planning', 'PROGRAM_CREATED', {
          programId: res.program.id,
          programCode: res.program.program_id,
          shadeSplitId: res.program.shade_split_id,
          status: 'PENDING_ALLOTMENT',
        });
      }
      return res;
    });
  }

  async createProgramDirect(dto: CreateProgramDirectDto, userId: string) {
    const requestedRolls = Number(dto.number_of_rolls);
    if (!requestedRolls || isNaN(requestedRolls) || requestedRolls <= 0 || !Number.isInteger(requestedRolls)) {
      throw new BadRequestException('number_of_rolls must be a positive integer');
    }

    const hasMetersUsed = dto.meters_used !== undefined && dto.meters_used !== null && String(dto.meters_used).trim() !== '';
    let requestedMeters: number | null = null;
    if (hasMetersUsed) {
      requestedMeters = parseFloat(dto.meters_used!);
      if (isNaN(requestedMeters) || requestedMeters <= 0) {
        throw new BadRequestException('meters_used must be a positive number');
      }
    }

    const hasTotalWater = dto.total_water_liters !== undefined && dto.total_water_liters !== null && String(dto.total_water_liters).trim() !== '';
    let totalWater: number | null = null;
    if (hasTotalWater) {
      totalWater = parseFloat(String(dto.total_water_liters));
      if (isNaN(totalWater) || totalWater < 0) {
        throw new BadRequestException('total_water_liters must be a non-negative number');
      }
    }

    const hasTotalFabricWeight = dto.total_fabric_weight_kg !== undefined && dto.total_fabric_weight_kg !== null && String(dto.total_fabric_weight_kg).trim() !== '';
    let totalFabricWeight: number | null = null;
    if (hasTotalFabricWeight) {
      totalFabricWeight = parseFloat(String(dto.total_fabric_weight_kg));
      if (isNaN(totalFabricWeight) || totalFabricWeight < 0) {
        throw new BadRequestException('total_fabric_weight_kg must be a non-negative number');
      }
    }

    return await this.db.transaction(async (tx) => {
      // 1. Get and lock inward lot context for atomic meter balance calculation
      let lots: any[];
      try {
        lots = await tx
          .select()
          .from(inwardSchema.inward_lots)
          .where(eq(inwardSchema.inward_lots.id, dto.lot_id))
          .for('update', { noWait: true });
      } catch (err: any) {
        if (pgErrorCode(err) === '55P03') {
          throw new ConflictException('Inward lot is currently being locked by another process');
        }
        throw err;
      }
      if (lots.length === 0) throw new NotFoundException('Inward lot not found');
      const inwardLot = lots[0];

      // 2. Validate remaining meters for this lot against active programs
      const activePrograms = await tx
        .select({
          meters_used: programsSchema.programs.meters_used,
          assigned_shade_meters: programsSchema.programs.assigned_shade_meters,
        })
        .from(programsSchema.programs)
        .where(and(
          eq(programsSchema.programs.lot_id, inwardLot.id),
          sql`${programsSchema.programs.status} NOT IN ('CANCELLED', 'DELETED')`
        ));

      const totalConsumedMeters = activePrograms.reduce((sum, p) => {
        const m = p.meters_used ? parseFloat(p.meters_used) : (p.assigned_shade_meters ? parseFloat(p.assigned_shade_meters) : 0);
        return sum + m;
      }, 0);

      const totalReceivedMeters = inwardLot.total_received_meters ? parseFloat(inwardLot.total_received_meters) : 0;
      const currentRemainingMeters = Math.max(0, totalReceivedMeters - totalConsumedMeters);

      if (currentRemainingMeters <= 0) {
        throw new ConflictException('No remaining meters available in this lot.');
      }

      if (requestedMeters !== null && requestedMeters > currentRemainingMeters) {
        throw new ConflictException(`Insufficient remaining meters. Requested ${requestedMeters} m, but only ${currentRemainingMeters.toFixed(3)} m available.`);
      }

      // 3. Get recipe / lab trial
      const recipeRows = await tx
        .select()
        .from(recipesSchema.recipes)
        .where(eq(recipesSchema.recipes.id, dto.recipe_id));
      let recipe: any = recipeRows.length > 0 ? recipeRows[0] : null;
      if (!recipe) {
        const trialRows = await tx
          .select()
          .from(labSchema.lab_trials)
          .where(eq(labSchema.lab_trials.id, dto.recipe_id));
        if (trialRows.length > 0) {
          recipe = trialRows[0];
          const existingInRecipes = await tx
            .select()
            .from(recipesSchema.recipes)
            .where(eq(recipesSchema.recipes.id, recipe.id));
          if (existingInRecipes.length === 0) {
            await tx.insert(recipesSchema.recipes).values({
              id: recipe.id,
              recipe_id: recipe.lab_process_id,
              customer_id: recipe.customer_id || null,
              weaver_id: recipe.weaver_id || null,
              quality_id: recipe.quality_id,
              color_id: recipe.color_id || null,
              revision_no: 1,
              status: recipe.status === 'DRAFT' ? 'DRAFT' : 'PENDING',
            } as any);
          }
        }
      }
      if (!recipe) throw new NotFoundException('Recipe not found');

      const isApproved = recipe.status === 'ACTIVE' || recipe.status === 'APPROVED';
      const programStatus = isApproved ? 'PENDING_ALLOTMENT' : 'PENDING_RECIPE_APPROVAL';
      const firstStepStatus = isApproved ? 'PENDING_ALLOTMENT' : 'PENDING_RECIPE_APPROVAL';

      // 4. Validate recipe compatibility against Customer, Quality, and optional Weaver
      if (dto.customer_id && recipe.customer_id && recipe.customer_id !== dto.customer_id) {
        throw new ConflictException('INCOMPATIBLE_RECIPE');
      }
      if (dto.quality_id && recipe.quality_id && recipe.quality_id !== dto.quality_id) {
        throw new ConflictException('INCOMPATIBLE_RECIPE');
      }
      if (dto.weaver_id && recipe.weaver_id && recipe.weaver_id !== dto.weaver_id) {
        throw new ConflictException('INCOMPATIBLE_RECIPE');
      }

      let lotCustomerId = inwardLot.customer_id;
      let lotWeaverId = inwardLot.weaver_id;
      if ((!lotCustomerId || !lotWeaverId) && inwardLot.parent_lot_id) {
        const parentLots = await tx
          .select()
          .from(inwardSchema.inward_lots)
          .where(eq(inwardSchema.inward_lots.id, inwardLot.parent_lot_id));
        if (parentLots.length > 0) {
          if (!lotCustomerId) lotCustomerId = parentLots[0].customer_id;
          if (!lotWeaverId) lotWeaverId = parentLots[0].weaver_id;
        }
      }

      if (recipe.quality_id && inwardLot.quality_id && recipe.quality_id !== inwardLot.quality_id) {
        throw new ConflictException('INCOMPATIBLE_RECIPE');
      }
      if (recipe.customer_id && lotCustomerId && recipe.customer_id !== lotCustomerId) {
        throw new ConflictException('INCOMPATIBLE_RECIPE');
      }
      if (recipe.weaver_id && lotWeaverId && recipe.weaver_id !== lotWeaverId) {
        throw new ConflictException('INCOMPATIBLE_RECIPE');
      }
      if (dto.customer_id && lotCustomerId !== dto.customer_id) {
        throw new ConflictException('INCOMPATIBLE_LOT');
      }
      if (dto.quality_id && inwardLot.quality_id !== dto.quality_id) {
        throw new ConflictException('INCOMPATIBLE_LOT');
      }
      if (dto.weaver_id && lotWeaverId !== dto.weaver_id) {
        throw new ConflictException('INCOMPATIBLE_LOT');
      }

      // 4b. Validate customer scope of fabric quality
      const targetQualityId = dto.quality_id || inwardLot.quality_id || recipe.quality_id;
      const targetCustomerId = dto.customer_id || lotCustomerId || recipe.customer_id;
      if (targetQualityId && targetCustomerId) {
        const qualityRows = await tx
          .select()
          .from(mastersSchema.qualities)
          .where(eq(mastersSchema.qualities.id, targetQualityId));
        if (qualityRows.length > 0 && qualityRows[0].customer_scope === 'CUSTOMER_SPECIFIC') {
          const assignment = await tx
            .select()
            .from(mastersSchema.quality_customers)
            .where(
              and(
                eq(mastersSchema.quality_customers.quality_id, targetQualityId),
                eq(mastersSchema.quality_customers.customer_id, targetCustomerId)
              )
            );
          if (assignment.length === 0) {
            throw new ConflictException(`Fabric quality "${qualityRows[0].quality_name}" is customer-specific and not assigned to this customer.`);
          }
        }
      }

      // 5. Get recipe steps (support v2 Master Recipe -> v2 Lab Trial -> v1 legacy)
      let steps: {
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
        .where(eq(recipesSchema.recipe_processes.recipe_id, recipe.id))
        .orderBy(asc(recipesSchema.recipe_processes.sequence_no));

      if (steps.length === 0) {
        steps = await tx
          .select({
            sequence_no: labSchema.lab_trial_processes.sequence_no,
            process_id: labSchema.lab_trial_processes.process_id,
            required_machine_class: mastersSchema.processes.required_machine_class,
          })
          .from(labSchema.lab_trial_processes)
          .innerJoin(mastersSchema.processes, eq(labSchema.lab_trial_processes.process_id, mastersSchema.processes.id))
          .where(eq(labSchema.lab_trial_processes.trial_id, recipe.id))
          .orderBy(asc(labSchema.lab_trial_processes.sequence_no));
      }

      if (steps.length === 0) {
        const v1Steps = await tx
          .select({
            sequence_no: recipesSchema.recipe_steps.sequence_no,
            process_id: recipesSchema.recipe_steps.process_id,
            required_machine_class: mastersSchema.processes.required_machine_class,
          })
          .from(recipesSchema.recipe_steps)
          .innerJoin(mastersSchema.processes, eq(recipesSchema.recipe_steps.process_id, mastersSchema.processes.id))
          .where(
            or(
              eq(recipesSchema.recipe_steps.recipe_id, recipe.id),
              eq(recipesSchema.recipe_steps.lab_trial_id, recipe.id)
            )
          )
          .orderBy(asc(recipesSchema.recipe_steps.sequence_no));
        steps = v1Steps.filter((s): s is { sequence_no: number; process_id: string; required_machine_class: string | null } => Boolean(s.process_id));
      }

      if (steps.length === 0) {
        throw new ConflictException('Recipe has no steps');
      }

      // 6. FIFO roll selection with row lock & exclusivity check
      let allPieces: any[];
      try {
        allPieces = await tx
          .select()
          .from(inwardSchema.inward_pieces)
          .where(and(eq(inwardSchema.inward_pieces.lot_id, inwardLot.id), eq(inwardSchema.inward_pieces.status, 'ACTIVE')))
          .orderBy(asc(inwardSchema.inward_pieces.created_at), asc(inwardSchema.inward_pieces.piece_number))
          .for('update', { noWait: true });
      } catch (err: any) {
        if (pgErrorCode(err) === '55P03') {
          throw new ConflictException('Roll pieces are currently being locked by another process');
        }
        throw err;
      }

      // Find pieces already assigned to active programs
      const allocatedRows = await tx
        .select({ piece_id: programsSchema.program_rolls.piece_id })
        .from(programsSchema.program_rolls)
        .innerJoin(programsSchema.programs, eq(programsSchema.program_rolls.program_id, programsSchema.programs.id))
        .where(and(
          eq(programsSchema.programs.lot_id, inwardLot.id),
          sql`${programsSchema.programs.status} NOT IN ('CANCELLED', 'DELETED')`
        ));

      const allocatedIds = new Set(allocatedRows.map((r: any) => r.piece_id));
      const availablePieces = allPieces.filter((p) => !allocatedIds.has(p.id));

      let assignedPieces: any[] = [];
      if (availablePieces.length >= requestedRolls) {
        // Select oldest eligible available rolls (FIFO)
        assignedPieces = availablePieces.slice(0, requestedRolls);
      } else {
        // Assign all currently available pieces
        assignedPieces = [...availablePieces];
        const additionalNeeded = requestedRolls - availablePieces.length;

        // Find highest existing piece number to continue the sequence
        let maxPieceNum = 0;
        for (const p of allPieces) {
          const num = parseInt(p.piece_number, 10);
          if (!isNaN(num) && num > maxPieceNum) {
            maxPieceNum = num;
          }
        }

        // Generate additional pieces to satisfy requested rolls without altering inward_lots.received_takas
        for (let i = 1; i <= additionalNeeded; i++) {
          const pieceNumber = (maxPieceNum + i).toString();
          const barcode = `ROLL-${inwardLot.id}-${pieceNumber}`;
          const [newPiece] = await tx
            .insert(inwardSchema.inward_pieces)
            .values({
              lot_id: inwardLot.id,
              piece_number: pieceNumber,
              gross_weight_kg: null,
              tare_weight_kg: '0.000',
              net_weight_kg: null,
              measured_length_m: null,
              barcode,
              status: 'ACTIVE',
              lineage_status: 'ACTIVE',
            } as any)
            .returning();
          assignedPieces.push(newPiece);
        }
      }

      // 7. Generate program_id
      const now = new Date();
      const dateStr = now.getFullYear().toString() + (now.getMonth() + 1).toString().padStart(2, '0') + now.getDate().toString().padStart(2, '0');
      const seqResult = await tx.execute(sql`SELECT 'PRG-' || ${dateStr} || '-' || lpad(nextval('program_id_seq')::text, 4, '0') as code`);
      const programCode = (seqResult as any)[0].code;

      // 8. INSERT program
      const insertedPrograms = await tx.insert(programsSchema.programs).values({
        program_id: programCode,
        lot_id: inwardLot.id,
        shade_split_id: null,
        recipe_id: recipe.id,
        assigned_shade_meters: null,
        meters_used: requestedMeters !== null ? requestedMeters.toFixed(3) : null,
        number_of_rolls: requestedRolls,
        total_water_liters: totalWater !== null ? totalWater.toFixed(3) : null,
        total_fabric_weight_kg: totalFabricWeight !== null ? totalFabricWeight.toFixed(3) : null,
        expected_completion_date: dto.expected_completion_date ? dto.expected_completion_date.split('T')[0] : null,
        status: programStatus,
        priority: dto.priority ?? 0,
        created_by: userId,
        version: 1,
      }).returning();
      const newProgram = insertedPrograms[0];

      // 9. Update inward lot remaining_unassigned_meters
      if (requestedMeters !== null) {
        const newLotRemainingMeters = Math.max(0, currentRemainingMeters - requestedMeters);
        await tx.update(inwardSchema.inward_lots)
          .set({
            remaining_unassigned_meters: newLotRemainingMeters.toFixed(3),
            updated_at: new Date(),
          })
          .where(eq(inwardSchema.inward_lots.id, inwardLot.id));
      }

      // 10. INSERT program steps
      const programStepsToInsert = steps.map((s, idx) => ({
        program_id: newProgram.id,
        sequence_no: s.sequence_no,
        process_id: s.process_id,
        recipe_revision_no: recipe.revision_no || 1,
        required_machine_class: s.required_machine_class,
        status: (idx === 0) ? firstStepStatus : 'PENDING',
      }));
      await tx.insert(programsSchema.program_steps).values(programStepsToInsert);

      // 11. INSERT program rolls (exact physical roll traceability)
      for (const piece of assignedPieces) {
        await tx.insert(programsSchema.program_rolls).values({
          program_id: newProgram.id,
          piece_id: piece.id,
        });
      }

      // 12. Audit log
      await this.auditService.logTx(tx, {
        userId,
        action: 'PROGRAM_CREATED',
        entityType: 'programs',
        entityId: newProgram.id,
        newData: {
          ...newProgram,
          number_of_rolls: requestedRolls,
          meters_used: requestedMeters !== null ? requestedMeters.toFixed(3) : null,
          total_water_liters: totalWater !== null ? totalWater.toFixed(3) : null,
          total_fabric_weight_kg: totalFabricWeight !== null ? totalFabricWeight.toFixed(3) : null,
          assigned_rolls: assignedPieces.map((p) => ({ id: p.id, piece_number: p.piece_number, barcode: p.barcode })),
        },
        result: 'SUCCESS',
      });

      return {
        ...newProgram,
        rolls: assignedPieces,
      };
    }).then((resProgram) => {
      // 13. Emit event after successful commit if PENDING_ALLOTMENT
      if (resProgram.status === 'PENDING_ALLOTMENT') {
        this.planningGateway.emitToRoom('planning', 'PROGRAM_CREATED', {
          programId: resProgram.id,
          programCode: resProgram.program_id,
          shadeSplitId: null,
          numberOfRolls: resProgram.number_of_rolls,
          metersUsed: resProgram.meters_used,
          status: 'PENDING_ALLOTMENT',
        });
      }
      return resProgram;
    });
  }

  async findAll(filters?: ProgramsQueryDto) {
    if (filters?.all === 'true' || filters?.all === true || (!filters?.page && !filters?.pageSize)) {
      let conditions: any[] = [];
      if (filters?.status && filters.status !== 'ALL') conditions.push(eq(programsSchema.programs.status, filters.status));
      if (filters?.lot_id) conditions.push(eq(programsSchema.programs.lot_id, filters.lot_id));
      if (filters?.shade_split_id) conditions.push(eq(programsSchema.programs.shade_split_id, filters.shade_split_id));
      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      const rows = await this.db
        .select({
          program: programsSchema.programs,
          lot: inwardSchema.inward_lots,
          customer: mastersSchema.customers,
          weaver: mastersSchema.weavers,
          quality: mastersSchema.qualities,
        })
        .from(programsSchema.programs)
        .leftJoin(inwardSchema.inward_lots, eq(programsSchema.programs.lot_id, inwardSchema.inward_lots.id))
        .leftJoin(mastersSchema.customers, eq(inwardSchema.inward_lots.customer_id, mastersSchema.customers.id))
        .leftJoin(mastersSchema.weavers, eq(inwardSchema.inward_lots.weaver_id, mastersSchema.weavers.id))
        .leftJoin(mastersSchema.qualities, eq(inwardSchema.inward_lots.quality_id, mastersSchema.qualities.id))
        .where(whereClause)
        .orderBy(desc(programsSchema.programs.created_at));

      return rows.map((r) => ({
        ...r.program,
        lot: r.lot,
        customer: r.customer,
        weaver: r.weaver,
        quality: r.quality,
      }));
    }

    const { page, pageSize, offset } = getPaginationParams(filters);
    let conditions: any[] = [];

    if (filters?.status && filters.status !== 'ALL') conditions.push(eq(programsSchema.programs.status, filters.status));
    if (filters?.lot_id) conditions.push(eq(programsSchema.programs.lot_id, filters.lot_id));
    if (filters?.shade_split_id) conditions.push(eq(programsSchema.programs.shade_split_id, filters.shade_split_id));
    if (filters?.search && filters.search.trim()) {
      const s = `%${filters.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(${programsSchema.programs.program_id}) LIKE ${s} OR
          ${programsSchema.programs.lot_id} IN (
            SELECT id FROM inward_lots WHERE LOWER(lot_id) LIKE ${s} OR LOWER(COALESCE(lot_number, '')) LIKE ${s}
          )
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(programsSchema.programs)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select({
        program: programsSchema.programs,
        lot: inwardSchema.inward_lots,
        customer: mastersSchema.customers,
        weaver: mastersSchema.weavers,
        quality: mastersSchema.qualities,
      })
      .from(programsSchema.programs)
      .leftJoin(inwardSchema.inward_lots, eq(programsSchema.programs.lot_id, inwardSchema.inward_lots.id))
      .leftJoin(mastersSchema.customers, eq(inwardSchema.inward_lots.customer_id, mastersSchema.customers.id))
      .leftJoin(mastersSchema.weavers, eq(inwardSchema.inward_lots.weaver_id, mastersSchema.weavers.id))
      .leftJoin(mastersSchema.qualities, eq(inwardSchema.inward_lots.quality_id, mastersSchema.qualities.id))
      .where(whereClause)
      .orderBy(desc(programsSchema.programs.created_at), desc(programsSchema.programs.id))
      .limit(pageSize)
      .offset(offset);

    const flattened = rows.map((r) => ({
      ...r.program,
      lot: r.lot,
      customer: r.customer,
      weaver: r.weaver,
      quality: r.quality,
    }));

    return buildPaginatedResult(flattened, total, page, pageSize);
  }

  async findOne(id: string) {
    const programRows = await this.db
      .select({
        program: programsSchema.programs,
        lot: inwardSchema.inward_lots,
        shadeSplit: inwardSchema.shade_splits,
        recipe: recipesSchema.recipes,
        customer: mastersSchema.customers,
        weaver: mastersSchema.weavers,
        quality: mastersSchema.qualities,
        color: mastersSchema.colors,
      })
      .from(programsSchema.programs)
      .leftJoin(inwardSchema.inward_lots, eq(programsSchema.programs.lot_id, inwardSchema.inward_lots.id))
      .leftJoin(inwardSchema.shade_splits, eq(programsSchema.programs.shade_split_id, inwardSchema.shade_splits.id))
      .leftJoin(recipesSchema.recipes, eq(programsSchema.programs.recipe_id, recipesSchema.recipes.id))
      .leftJoin(mastersSchema.customers, eq(inwardSchema.inward_lots.customer_id, mastersSchema.customers.id))
      .leftJoin(mastersSchema.weavers, eq(inwardSchema.inward_lots.weaver_id, mastersSchema.weavers.id))
      .leftJoin(mastersSchema.qualities, eq(inwardSchema.inward_lots.quality_id, mastersSchema.qualities.id))
      .leftJoin(mastersSchema.colors, eq(inwardSchema.shade_splits.color_id, mastersSchema.colors.id))
      .where(eq(programsSchema.programs.id, id));

    if (programRows.length === 0) throw new NotFoundException('Program not found');
    const row = programRows[0];
    
    const steps = await this.db
      .select({
        step: programsSchema.program_steps,
        process: mastersSchema.processes,
      })
      .from(programsSchema.program_steps)
      .leftJoin(mastersSchema.processes, eq(programsSchema.program_steps.process_id, mastersSchema.processes.id))
      .where(eq(programsSchema.program_steps.program_id, id))
      .orderBy(programsSchema.program_steps.sequence_no);

    const assignedRolls = await this.db
      .select({
        piece: inwardSchema.inward_pieces,
      })
      .from(programsSchema.program_rolls)
      .innerJoin(inwardSchema.inward_pieces, eq(programsSchema.program_rolls.piece_id, inwardSchema.inward_pieces.id))
      .where(eq(programsSchema.program_rolls.program_id, id))
      .orderBy(asc(inwardSchema.inward_pieces.piece_number));
      
    let overrideInfo: any = null;
    if (row.program.is_recipe_customized) {
      const ovRows = await this.db
        .select()
        .from(programsSchema.program_recipe_overrides)
        .where(eq(programsSchema.program_recipe_overrides.program_id, id));
      if (ovRows.length > 0) {
        overrideInfo = ovRows[0];
      }
    }

    return {
      ...row.program,
      is_recipe_customized: row.program.is_recipe_customized ?? false,
      recipe_override: overrideInfo,
      lot: row.lot,
      shadeSplit: row.shadeSplit,
      recipe: row.recipe,
      customer: row.customer,
      weaver: row.weaver,
      quality: row.quality,
      color: row.color,
      rolls: assignedRolls.map((r) => r.piece),
      steps: steps.map((s) => ({
        ...s.step,
        process: s.process,
        process_name: s.process?.process_name,
        process_code: s.process?.process_code,
      })),
    };
  }

  async getProgramHistory(programId: string) {
    // 1. Validate program exists
    const programRows = await this.db.select().from(programsSchema.programs).where(eq(programsSchema.programs.id, programId));
    if (programRows.length === 0) throw new NotFoundException('Program not found');
    const program = programRows[0];

    // 2. Fetch steps with process master info
    const steps = await this.db
      .select({
        step: programsSchema.program_steps,
        process: mastersSchema.processes,
      })
      .from(programsSchema.program_steps)
      .leftJoin(mastersSchema.processes, eq(programsSchema.program_steps.process_id, mastersSchema.processes.id))
      .where(eq(programsSchema.program_steps.program_id, programId))
      .orderBy(programsSchema.program_steps.sequence_no);

    const stepMap = new Map<string, any>();
    const stepIds: string[] = [];
    for (const s of steps) {
      stepMap.set(s.step.id, s);
      stepIds.push(s.step.id);
    }

    // 3. Fetch executions for these steps
    let executions: any[] = [];
    const executionMap = new Map<string, any>();
    const executionIds: string[] = [];
    if (stepIds.length > 0) {
      executions = await this.db
        .select({
          execution: executionSchema.process_executions,
          machine: mastersSchema.machines,
        })
        .from(executionSchema.process_executions)
        .leftJoin(mastersSchema.machines, eq(executionSchema.process_executions.machine_id, mastersSchema.machines.id))
        .where(inArray(executionSchema.process_executions.program_step_id, stepIds));

      for (const e of executions) {
        executionMap.set(e.execution.id, e);
        executionIds.push(e.execution.id);
      }
    }

    // 4. Fetch breakdowns for these steps
    let breakdowns: any[] = [];
    const breakdownMap = new Map<string, any>();
    const breakdownIds: string[] = [];
    if (stepIds.length > 0) {
      breakdowns = await this.db
        .select({
          breakdown: qcSchema.machine_breakdowns,
          machine: mastersSchema.machines,
        })
        .from(qcSchema.machine_breakdowns)
        .leftJoin(mastersSchema.machines, eq(qcSchema.machine_breakdowns.machine_id, mastersSchema.machines.id))
        .where(inArray(qcSchema.machine_breakdowns.program_step_id, stepIds));

      for (const b of breakdowns) {
        breakdownMap.set(b.breakdown.id, b);
        breakdownIds.push(b.breakdown.id);
      }
    }

    // 5. Fetch all machines for quick name resolution
    const allMachines = await this.db.select().from(mastersSchema.machines);
    const machineMap = new Map<string, any>();
    for (const m of allMachines) {
      machineMap.set(m.id, m);
    }

    // 6. Fetch all users with employee names for human-readable resolution
    const allUsers = await this.db
      .select({
        id: securitySchema.users.id,
        username: securitySchema.users.username,
        employeeName: hrSchema.employees.full_name,
      })
      .from(securitySchema.users)
      .leftJoin(hrSchema.employees, eq(securitySchema.users.employee_id, hrSchema.employees.id));

    const userMap = new Map<string, string>();
    for (const u of allUsers) {
      userMap.set(u.id, u.employeeName || u.username);
    }

    // 7. Collect all entity IDs to query audit_logs
    const allEntityIds = [programId, ...stepIds, ...executionIds, ...breakdownIds].filter(Boolean);

    // 8. Query audit logs
    const auditConditions: any[] = [
      sql`${auditSchema.audit_logs.new_data}->>'programId' = ${programId}`,
      sql`${auditSchema.audit_logs.new_data}->>'program_id' = ${programId}`,
      sql`${auditSchema.audit_logs.old_data}->>'programId' = ${programId}`,
      sql`${auditSchema.audit_logs.old_data}->>'program_id' = ${programId}`,
    ];

    if (allEntityIds.length > 0) {
      auditConditions.push(inArray(auditSchema.audit_logs.entity_id, allEntityIds));
    }

    const auditRows = await this.db
      .select()
      .from(auditSchema.audit_logs)
      .where(or(...auditConditions))
      .orderBy(asc(auditSchema.audit_logs.created_at));

    // 9. Format and enrich timeline events
    const timeline = auditRows.map((log) => {
      const newData = (log.new_data as Record<string, any>) || {};
      const oldData = (log.old_data as Record<string, any>) || {};

      // Determine step & process
      const stepId =
        newData.programStepId ||
        newData.program_step_id ||
        (log.entity_type === 'program_steps' ? log.entity_id : null) ||
        (log.entity_type === 'process_executions' ? executionMap.get(log.entity_id!)?.execution?.program_step_id : null) ||
        (log.entity_type === 'machine_breakdowns' ? breakdownMap.get(log.entity_id!)?.breakdown?.program_step_id : null);

      const stepInfo = stepId ? stepMap.get(stepId) : null;
      const stepNumber = stepInfo?.step?.sequence_no || null;
      const processName = stepInfo?.process?.process_name || null;
      const requiredMachineClass = stepInfo?.step?.required_machine_class || null;

      // Determine machine
      let machineId =
        newData.machineId ||
        newData.machine_id ||
        newData.originalMachineId ||
        (log.entity_type === 'process_executions' ? executionMap.get(log.entity_id!)?.execution?.machine_id : null) ||
        (log.entity_type === 'machine_breakdowns' ? breakdownMap.get(log.entity_id!)?.breakdown?.machine_id : null);

      let machineName = machineId ? machineMap.get(machineId)?.machine_name : null;
      let machineCode = machineId ? (machineMap.get(machineId)?.machine_code || machineMap.get(machineId)?.workstation_id) : null;

      let backupMachineName: string | null = null;
      if (newData.backupMachineId) {
        backupMachineName = machineMap.get(newData.backupMachineId)?.machine_name || null;
      }

      // User name
      const userName = log.user_id ? (userMap.get(log.user_id) || 'User') : 'System';

      return {
        id: log.id,
        action: log.action,
        timestamp: log.created_at,
        userId: log.user_id,
        userName,
        stepNumber,
        processName,
        requiredMachineClass,
        machineId,
        machineName,
        machineCode,
        backupMachineName,
        rerouteType: newData.rerouteType || null,
        oldRecipeId: newData.oldRecipeId || null,
        newRecipeId: newData.newRecipeId || null,
        breakdownType: newData.breakdownType || null,
        description: newData.description || null,
        inputMeters: newData.input_meters || newData.inputMeters || null,
        outputMeters: newData.output_meters || newData.outputMeters || null,
        status: newData.status || null,
        details: newData,
      };
    });

    return {
      program,
      steps: steps.map((s) => ({
        ...s.step,
        process: s.process,
        process_name: s.process?.process_name,
        process_code: s.process?.process_code,
      })),
      history: timeline,
    };
  }

  async removeProgram(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const programRows = await tx.select().from(programsSchema.programs).where(eq(programsSchema.programs.id, id)).for('update', { noWait: true });
      if (programRows.length === 0) throw new NotFoundException('Program not found');

      const program = programRows[0];
      if (program.status !== 'PENDING_ALLOTMENT' && program.status !== 'PENDING_RECIPE_APPROVAL') {
        throw new ConflictException(`Cannot delete program with status ${program.status}. Only unstarted draft programs can be deleted.`);
      }

      // Check steps and executions
      const steps = await tx.select({ id: programsSchema.program_steps.id }).from(programsSchema.program_steps).where(eq(programsSchema.program_steps.program_id, id));
      const stepIds = steps.map(s => s.id);

      let executions: any[] = [];
      if (stepIds.length > 0) {
        executions = await tx.select({ id: executionSchema.process_executions.id }).from(executionSchema.process_executions).where(inArray(executionSchema.process_executions.program_step_id, stepIds));
      }

      const [qcRecs, reworkRecs, outwardItems] = await Promise.all([
        tx.select({ id: qcSchema.qc_records.id }).from(qcSchema.qc_records).where(eq(qcSchema.qc_records.program_id, id)),
        tx.select({ id: qcSchema.rework_requests.id }).from(qcSchema.rework_requests).where(eq(qcSchema.rework_requests.program_id, id)),
        tx.select({ id: outwardSchema.outward_items.id }).from(outwardSchema.outward_items).where(eq(outwardSchema.outward_items.program_id, id)),
      ]);

      const refCounts: string[] = [];
      if (executions.length > 0) refCounts.push(`${executions.length} process execution(s)`);
      if (qcRecs.length > 0) refCounts.push(`${qcRecs.length} QC record(s)`);
      if (reworkRecs.length > 0) refCounts.push(`${reworkRecs.length} rework request(s)`);
      if (outwardItems.length > 0) refCounts.push(`${outwardItems.length} outward item(s)`);

      if (refCounts.length > 0) {
        throw new ConflictException(`Cannot delete program because it has ${refCounts.join(', ')}.`);
      }

      // Restore remaining meters on shade split
      if (program.shade_split_id) {
        const splitRows = await tx.select().from(inwardSchema.shade_splits).where(eq(inwardSchema.shade_splits.id, program.shade_split_id)).for('update');
        if (splitRows.length > 0) {
          const split = splitRows[0];
          const restoredMeters = parseFloat(split.remaining_meters) + (program.assigned_shade_meters ? parseFloat(program.assigned_shade_meters) : 0);
          await tx.update(inwardSchema.shade_splits)
            .set({ remaining_meters: restoredMeters.toFixed(3) })
            .where(eq(inwardSchema.shade_splits.id, program.shade_split_id));
        }
      } else if (program.lot_id && program.meters_used) {
        // Restore remaining meters on inward lot for direct program
        const lotRows = await tx.select().from(inwardSchema.inward_lots).where(eq(inwardSchema.inward_lots.id, program.lot_id)).for('update');
        if (lotRows.length > 0) {
          const lot = lotRows[0];
          const currentRem = lot.remaining_unassigned_meters ? parseFloat(lot.remaining_unassigned_meters) : 0;
          const restoredMeters = currentRem + parseFloat(program.meters_used);
          await tx.update(inwardSchema.inward_lots)
            .set({ remaining_unassigned_meters: restoredMeters.toFixed(3), updated_at: new Date() })
            .where(eq(inwardSchema.inward_lots.id, program.lot_id));
        }
      }

      // Delete program rolls
      await tx.delete(programsSchema.program_rolls).where(eq(programsSchema.program_rolls.program_id, id));

      // Delete program steps
      await tx.delete(programsSchema.program_steps).where(eq(programsSchema.program_steps.program_id, id));

      // Delete program
      const deleted = await tx.delete(programsSchema.programs).where(eq(programsSchema.programs.id, id)).returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DELETE_PROGRAM',
        entityType: 'programs',
        entityId: id,
        oldData: program,
        newData: null,
      });

      return { success: true, message: 'Program deleted successfully', deleted: deleted[0] };
    });
  }

  async getEffectiveRecipe(programId: string) {
    const prog = await this.findOne(programId);
    if (!prog) throw new NotFoundException('Program not found');

    const overrides = await this.db
      .select()
      .from(programsSchema.program_recipe_overrides)
      .where(eq(programsSchema.program_recipe_overrides.program_id, programId));

    if (overrides.length > 0) {
      const ov = overrides[0];
      let userName: string | null = null;
      if (ov.updated_by) {
        const userRow = await this.db
          .select({
            username: securitySchema.users.username,
            fullName: hrSchema.employees.full_name,
          })
          .from(securitySchema.users)
          .leftJoin(hrSchema.employees, eq(securitySchema.users.employee_id, hrSchema.employees.id))
          .where(eq(securitySchema.users.id, ov.updated_by));
        if (userRow.length > 0) {
          userName = userRow[0].fullName || userRow[0].username;
        }
      }

      return {
        id: prog.recipe?.id || ov.master_recipe_id,
        recipe_id: prog.recipe?.recipe_id || 'RECIPE',
        program_id: prog.program_id,
        program_db_id: prog.id,
        is_customized: true,
        master_recipe_id: ov.master_recipe_id,
        master_recipe_code: prog.recipe?.recipe_id,
        master_revision_no: ov.master_revision_no,
        customized_at: ov.updated_at,
        customized_by: ov.updated_by,
        customized_by_user: userName,
        modified_parameters: ov.modified_parameters || [],
        processes: ov.custom_processes,
        steps: [],
        customer: prog.customer,
        weaver: prog.weaver,
        quality: prog.quality,
        color: prog.color,
        shadeSplit: prog.shadeSplit,
        recipe: prog.recipe,
        total_water_liters: prog.total_water_liters,
        total_fabric_weight_kg: prog.total_fabric_weight_kg,
      };
    }

    if (!prog.recipe_id) {
      return {
        program_id: prog.program_id,
        program_db_id: prog.id,
        is_customized: false,
        processes: [],
        steps: [],
        total_water_liters: prog.total_water_liters,
        total_fabric_weight_kg: prog.total_fabric_weight_kg,
      };
    }

    const masterRecipeData = await this.recipesService.findStepsForRecipe(prog.recipe_id);
    return {
      ...masterRecipeData,
      program_id: prog.program_id,
      program_db_id: prog.id,
      is_customized: false,
      master_recipe_id: masterRecipeData.id,
      master_recipe_code: masterRecipeData.recipe_id,
      master_revision_no: masterRecipeData.revision_no || 1,
      customer: prog.customer,
      weaver: prog.weaver,
      quality: prog.quality,
      color: prog.color,
      shadeSplit: prog.shadeSplit,
      recipe: prog.recipe,
      total_water_liters: prog.total_water_liters,
      total_fabric_weight_kg: prog.total_fabric_weight_kg,
    };
  }

  async updateProgramRecipeInstance(
    programId: string,
    dto: UpdateProgramRecipeDto,
    userId: string,
    userRole: string,
  ) {
    if (userRole !== 'MILL_MASTER') {
      throw new ForbiddenException('Only MILL_MASTER can modify recipe parameters for a program instance');
    }

    return await this.db.transaction(async (tx) => {
      const progRows = await tx
        .select()
        .from(programsSchema.programs)
        .where(eq(programsSchema.programs.id, programId))
        .for('update', { noWait: true });

      if (progRows.length === 0) throw new NotFoundException('Program not found');
      const program = progRows[0];

      if (program.status === 'COMPLETED' || program.status === 'CANCELLED') {
        throw new BadRequestException(`Cannot customize recipe for program with status ${program.status}`);
      }

      if (!program.recipe_id) {
        throw new BadRequestException('Program does not have an assigned recipe to customize');
      }

      const masterRecipeRows = await tx
        .select()
        .from(recipesSchema.recipes)
        .where(eq(recipesSchema.recipes.id, program.recipe_id));

      const masterRecipe = masterRecipeRows.length > 0 ? masterRecipeRows[0] : null;
      const masterRevisionNo = masterRecipe?.revision_no || 1;

      const originalMaster = await this.recipesService.findStepsForRecipe(program.recipe_id);
      const originalProcesses = originalMaster.processes || [];

      const modifiedParams = this.calculateModifiedParametersDiff(originalProcesses, dto.processes);

      const existingOverrides = await tx
        .select()
        .from(programsSchema.program_recipe_overrides)
        .where(eq(programsSchema.program_recipe_overrides.program_id, programId));

      let savedOverride: any;
      const now = new Date();

      if (existingOverrides.length > 0) {
        const [updated] = await tx
          .update(programsSchema.program_recipe_overrides)
          .set({
            master_recipe_id: program.recipe_id,
            master_revision_no: masterRevisionNo,
            custom_processes: dto.processes,
            modified_parameters: modifiedParams,
            updated_by: userId,
            updated_at: now,
          })
          .where(eq(programsSchema.program_recipe_overrides.program_id, programId))
          .returning();
        savedOverride = updated;
      } else {
        const [inserted] = await tx
          .insert(programsSchema.program_recipe_overrides)
          .values({
            program_id: programId,
            master_recipe_id: program.recipe_id,
            master_revision_no: masterRevisionNo,
            custom_processes: dto.processes,
            modified_parameters: modifiedParams,
            updated_by: userId,
            created_at: now,
            updated_at: now,
          })
          .returning();
        savedOverride = inserted;
      }

      await tx
        .update(programsSchema.programs)
        .set({
          is_recipe_customized: true,
          updated_at: now,
        })
        .where(eq(programsSchema.programs.id, programId));

      await this.auditService.logTx(tx, {
        userId,
        action: 'PROGRAM_RECIPE_CUSTOMIZED',
        entityType: 'programs',
        entityId: programId,
        oldData: {
          is_recipe_customized: program.is_recipe_customized,
          master_recipe_id: program.recipe_id,
        },
        newData: {
          program_id: program.program_id,
          master_recipe_id: program.recipe_id,
          modified_parameters: modifiedParams,
          changes_count: modifiedParams.length,
        },
        result: 'SUCCESS',
      });

      return {
        success: true,
        message: 'Program-specific recipe updated successfully',
        override: savedOverride,
        modified_parameters: modifiedParams,
      };
    });
  }

  async revertProgramRecipeInstance(
    programId: string,
    userId: string,
    userRole: string,
  ) {
    if (userRole !== 'MILL_MASTER') {
      throw new ForbiddenException('Only MILL_MASTER can revert program recipe customization');
    }

    return await this.db.transaction(async (tx) => {
      const progRows = await tx
        .select()
        .from(programsSchema.programs)
        .where(eq(programsSchema.programs.id, programId))
        .for('update', { noWait: true });

      if (progRows.length === 0) throw new NotFoundException('Program not found');
      const program = progRows[0];

      await tx
        .delete(programsSchema.program_recipe_overrides)
        .where(eq(programsSchema.program_recipe_overrides.program_id, programId));

      await tx
        .update(programsSchema.programs)
        .set({
          is_recipe_customized: false,
          updated_at: new Date(),
        })
        .where(eq(programsSchema.programs.id, programId));

      await this.auditService.logTx(tx, {
        userId,
        action: 'PROGRAM_RECIPE_REVERTED',
        entityType: 'programs',
        entityId: programId,
        newData: { program_id: program.program_id, reverted_to_master: program.recipe_id },
        result: 'SUCCESS',
      });

      return { success: true, message: 'Custom recipe reverted to master recipe' };
    });
  }

  private calculateModifiedParametersDiff(origProcs: any[], customProcs: any[]) {
    const diffs: any[] = [];
    const origInstMap = new Map<string, any>();
    for (const p of origProcs || []) {
      for (const o of p.operations || []) {
        for (const i of o.instructions || []) {
          const key = i.id || `${p.sequence_no}_${o.sequence_no}_${i.sequence_no}`;
          origInstMap.set(key, i);
        }
      }
    }

    for (const p of customProcs || []) {
      for (const o of p.operations || []) {
        for (const i of o.instructions || []) {
          const key = i.id || `${p.sequence_no}_${o.sequence_no}_${i.sequence_no}`;
          const orig = origInstMap.get(key);
          if (orig) {
            const origParams = orig.params || {};
            const newParams = i.params || {};
            for (const [paramKey, newVal] of Object.entries(newParams)) {
              const oldVal = origParams[paramKey];
              if (String(oldVal ?? '') !== String(newVal ?? '')) {
                diffs.push({
                  process_name: p.process_name,
                  operation_name: o.operation_name,
                  instruction_type: i.instruction_type,
                  chemical_name: i.chemical_name || orig.chemical_name || null,
                  color_name: i.color_name || orig.color_name || null,
                  parameter: paramKey,
                  old_value: oldVal ?? null,
                  new_value: newVal,
                });
              }
            }
          }
        }
      }
    }

    return diffs;
  }
}

