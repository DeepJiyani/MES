import { Injectable, Inject, OnModuleInit, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { sql, eq, and, desc, asc, or, inArray } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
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
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

type Schema = typeof inwardSchema & typeof recipesSchema & typeof mastersSchema & typeof programsSchema & typeof executionSchema & typeof qcSchema & typeof outwardSchema & typeof auditSchema & typeof securitySchema & typeof hrSchema & typeof labSchema;

@Injectable()
export class ProgramsService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
    private planningGateway: PlanningGateway,
  ) {}

  async onModuleInit() {
    await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS program_id_seq START 1;`);
    await this.db.execute(sql`ALTER TABLE programs ALTER COLUMN assigned_shade_meters DROP NOT NULL;`);
    await this.db.execute(sql`ALTER TABLE programs ADD COLUMN IF NOT EXISTS number_of_rolls integer;`);
    await this.db.execute(sql`ALTER TABLE programs ADD COLUMN IF NOT EXISTS meters_used numeric(14, 3);`);
    await this.db.execute(sql`
      CREATE TABLE IF NOT EXISTS program_rolls (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        program_id uuid NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        piece_id uuid NOT NULL REFERENCES inward_pieces(id),
        created_at timestamp with time zone NOT NULL DEFAULT now(),
        UNIQUE(program_id, piece_id)
      );
    `);
  }

  async createProgram(dto: CreateProgramDto, userId: string) {
    const requestedMeters = parseFloat(dto.assigned_shade_meters);
    if (isNaN(requestedMeters) || requestedMeters <= 0) {
      throw new BadRequestException('assigned_shade_meters must be a positive number');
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
        if (err.code === '55P03') { // lock_not_available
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

      // 5. Get recipe
      const recipeRows = await tx
        .select()
        .from(recipesSchema.recipes)
        .where(eq(recipesSchema.recipes.id, dto.recipe_id));
      if (recipeRows.length === 0) throw new NotFoundException('Recipe not found');
      const recipe = recipeRows[0];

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

      // 7. Get recipe steps
      const steps = await tx
        .select({
           sequence_no: recipesSchema.recipe_steps.sequence_no,
           process_id: recipesSchema.recipe_steps.process_id,
           required_machine_class: mastersSchema.processes.required_machine_class,
        })
        .from(recipesSchema.recipe_steps)
        .innerJoin(mastersSchema.processes, eq(recipesSchema.recipe_steps.process_id, mastersSchema.processes.id))
        .where(eq(recipesSchema.recipe_steps.recipe_id, recipe.id))
        .orderBy(recipesSchema.recipe_steps.sequence_no);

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
        expected_completion_date: dto.expected_completion_date.split('T')[0],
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

    const requestedMeters = parseFloat(dto.meters_used);
    if (isNaN(requestedMeters) || requestedMeters <= 0) {
      throw new BadRequestException('meters_used must be a positive number');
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
        if (err.code === '55P03') {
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

      if (requestedMeters > currentRemainingMeters) {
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

      // 5. Get recipe steps
      const steps = await tx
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
        .orderBy(recipesSchema.recipe_steps.sequence_no);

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
        if (err.code === '55P03') {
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

      if (availablePieces.length < requestedRolls) {
        throw new ConflictException(`Insufficient available rolls. Requested ${requestedRolls}, but only ${availablePieces.length} available.`);
      }

      // Select oldest eligible available rolls (FIFO)
      const assignedPieces = availablePieces.slice(0, requestedRolls);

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
        meters_used: requestedMeters.toFixed(3),
        number_of_rolls: requestedRolls,
        expected_completion_date: dto.expected_completion_date.split('T')[0],
        status: programStatus,
        priority: dto.priority ?? 0,
        created_by: userId,
        version: 1,
      }).returning();
      const newProgram = insertedPrograms[0];

      // 9. Update inward lot remaining_unassigned_meters
      const newLotRemainingMeters = Math.max(0, currentRemainingMeters - requestedMeters);
      await tx.update(inwardSchema.inward_lots)
        .set({
          remaining_unassigned_meters: newLotRemainingMeters.toFixed(3),
          updated_at: new Date(),
        })
        .where(eq(inwardSchema.inward_lots.id, inwardLot.id));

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
          meters_used: requestedMeters.toFixed(3),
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
      return this.db.select().from(programsSchema.programs).where(whereClause).orderBy(desc(programsSchema.programs.created_at));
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
      .select()
      .from(programsSchema.programs)
      .where(whereClause)
      .orderBy(desc(programsSchema.programs.created_at), desc(programsSchema.programs.id))
      .limit(pageSize)
      .offset(offset);

    return buildPaginatedResult(rows, total, page, pageSize);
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
      
    return {
      ...row.program,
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
}
