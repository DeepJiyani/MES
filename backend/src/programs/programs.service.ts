import { Injectable, Inject, OnModuleInit, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { sql, eq, and, desc, inArray } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import * as inwardSchema from '../drizzle/schema/inward.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import * as programsSchema from '../drizzle/schema/programs.schema';
import * as executionSchema from '../drizzle/schema/execution.schema';
import * as qcSchema from '../drizzle/schema/qc.schema';
import * as outwardSchema from '../drizzle/schema/outward.schema';
import { CreateProgramDto } from './dto/create-program.dto';

type Schema = typeof inwardSchema & typeof recipesSchema & typeof mastersSchema & typeof programsSchema & typeof executionSchema & typeof qcSchema & typeof outwardSchema;

@Injectable()
export class ProgramsService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
    private planningGateway: PlanningGateway,
  ) {}

  async onModuleInit() {
    await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS program_id_seq START 1;`);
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

  async findAll(filters?: { status?: string; lot_id?: string; shade_split_id?: string }) {
    let conditions: any[] = [];
    if (filters?.status) conditions.push(eq(programsSchema.programs.status, filters.status));
    if (filters?.lot_id) conditions.push(eq(programsSchema.programs.lot_id, filters.lot_id));
    if (filters?.shade_split_id) conditions.push(eq(programsSchema.programs.shade_split_id, filters.shade_split_id));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    return this.db.select().from(programsSchema.programs).where(whereClause).orderBy(desc(programsSchema.programs.created_at));
  }

  async findOne(id: string) {
    const programRows = await this.db.select().from(programsSchema.programs).where(eq(programsSchema.programs.id, id));
    if (programRows.length === 0) throw new NotFoundException('Program not found');
    
    const steps = await this.db.select().from(programsSchema.program_steps)
      .where(eq(programsSchema.program_steps.program_id, id))
      .orderBy(programsSchema.program_steps.sequence_no);
      
    return {
      ...programRows[0],
      steps,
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
          const restoredMeters = parseFloat(split.remaining_meters) + parseFloat(program.assigned_shade_meters);
          await tx.update(inwardSchema.shade_splits)
            .set({ remaining_meters: restoredMeters.toFixed(3) })
            .where(eq(inwardSchema.shade_splits.id, program.shade_split_id));
        }
      }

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
