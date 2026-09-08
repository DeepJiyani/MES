import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as labSchema from '../drizzle/schema/lab.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import * as chemicalsSchema from '../drizzle/schema/chemicals.schema';
import { eq, and, asc, inArray } from 'drizzle-orm';
import { CreateTrialProcessDto } from './dto/create-trial-process.dto';
import { UpdateTrialProcessDto } from './dto/update-trial-process.dto';
import { CreateOperationDto } from './dto/create-operation.dto';
import { UpdateOperationDto } from './dto/update-operation.dto';
import { CreateInstructionDto } from './dto/create-instruction.dto';
import { UpdateInstructionDto } from './dto/update-instruction.dto';
import { INSTRUCTION_TYPE_CATALOG } from './instruction-types.catalog';

@Injectable()
export class LabOperationsService {
  constructor(
    @Inject(DRIZZLE)
    private db: PostgresJsDatabase<
      typeof labSchema &
      typeof recipesSchema &
      typeof mastersSchema &
      typeof chemicalsSchema
    >,
  ) {}

  // ---------------------------------------------------------------------------
  // Validation Helpers
  // ---------------------------------------------------------------------------

  private async validateTrialEditable(trialId: string) {
    const [trial] = await this.db
      .select()
      .from(labSchema.lab_trials)
      .where(eq(labSchema.lab_trials.id, trialId));

    if (!trial) {
      throw new NotFoundException(`Lab trial with ID "${trialId}" not found`);
    }

    if (trial.status === 'PENDING' || trial.status === 'APPROVED') {
      throw new BadRequestException(
        `Cannot modify process route of a ${trial.status.toLowerCase()} lab trial`,
      );
    }

    return trial;
  }

  private async validateTrialProcessOwnership(
    trialId: string,
    trialProcessId: string,
  ) {
    const [proc] = await this.db
      .select()
      .from(labSchema.lab_trial_processes)
      .where(
        and(
          eq(labSchema.lab_trial_processes.id, trialProcessId),
          eq(labSchema.lab_trial_processes.trial_id, trialId),
        ),
      );

    if (!proc) {
      throw new NotFoundException(
        `Main process with ID "${trialProcessId}" not found for this lab trial`,
      );
    }

    return proc;
  }

  private async validateOperationOwnership(
    trialId: string,
    trialProcessId: string,
    operationId: string,
  ) {
    await this.validateTrialProcessOwnership(trialId, trialProcessId);

    const [op] = await this.db
      .select()
      .from(labSchema.lab_trial_operations)
      .where(
        and(
          eq(labSchema.lab_trial_operations.id, operationId),
          eq(labSchema.lab_trial_operations.trial_process_id, trialProcessId),
        ),
      );

    if (!op) {
      throw new NotFoundException(
        `Operation with ID "${operationId}" not found in this main process`,
      );
    }

    return op;
  }

  private async validateInstructionOwnership(
    trialId: string,
    trialProcessId: string,
    operationId: string,
    instructionId: string,
  ) {
    await this.validateOperationOwnership(trialId, trialProcessId, operationId);

    const [inst] = await this.db
      .select()
      .from(labSchema.lab_trial_instructions)
      .where(
        and(
          eq(labSchema.lab_trial_instructions.id, instructionId),
          eq(labSchema.lab_trial_instructions.operation_id, operationId),
        ),
      );

    if (!inst) {
      throw new NotFoundException(
        `Instruction with ID "${instructionId}" not found in this operation`,
      );
    }

    return inst;
  }

  private async validateInstructionData(
    instructionType: string,
    params: Record<string, any> = {},
    chemicalId?: string,
    colorId?: string,
  ) {
    const def = INSTRUCTION_TYPE_CATALOG[instructionType];
    if (!def) {
      throw new BadRequestException(
        `Unsupported instruction type "${instructionType}"`,
      );
    }

    for (const requiredKey of def.requiredParams) {
      const val = params[requiredKey];
      if (val === undefined || val === null || String(val).trim() === '') {
        throw new BadRequestException(
          `Parameter "${requiredKey}" is required for instruction type "${instructionType}"`,
        );
      }
    }

    if (def.requiresChemicalId) {
      if (!chemicalId) {
        throw new BadRequestException(
          `chemical_id is required for instruction type "${instructionType}"`,
        );
      }
      const [chem] = await this.db
        .select()
        .from(chemicalsSchema.chemicals)
        .where(eq(chemicalsSchema.chemicals.id, chemicalId));
      if (!chem) {
        throw new BadRequestException(`Chemical with ID "${chemicalId}" not found`);
      }
    }

    if (def.requiresColorId) {
      if (!colorId) {
        throw new BadRequestException(
          `color_id is required for instruction type "${instructionType}"`,
        );
      }
      const [col] = await this.db
        .select()
        .from(mastersSchema.colors)
        .where(eq(mastersSchema.colors.id, colorId));
      if (!col) {
        throw new BadRequestException(`Color with ID "${colorId}" not found`);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Main Processes
  // ---------------------------------------------------------------------------

  async createTrialProcess(
    trialId: string,
    dto: CreateTrialProcessDto,
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);

    const [processMaster] = await this.db
      .select()
      .from(mastersSchema.processes)
      .where(eq(mastersSchema.processes.id, dto.process_id));

    if (!processMaster) {
      throw new BadRequestException(
        `Process Master with ID "${dto.process_id}" does not exist`,
      );
    }

    return this.db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(labSchema.lab_trial_processes)
        .where(eq(labSchema.lab_trial_processes.trial_id, trialId))
        .orderBy(asc(labSchema.lab_trial_processes.sequence_no));

      let targetIndex = existing.length;
      if (
        dto.insert_after_sequence_no !== undefined &&
        dto.insert_after_sequence_no !== null
      ) {
        const foundIdx = existing.findIndex(
          (p) => p.sequence_no === dto.insert_after_sequence_no,
        );
        targetIndex = foundIdx >= 0 ? foundIdx + 1 : existing.length;
      }

      const [newProc] = await tx
        .insert(labSchema.lab_trial_processes)
        .values({
          trial_id: trialId,
          process_id: dto.process_id,
          sequence_no: 999999, // Temporary sequence number before compaction
          notes: dto.notes?.trim() || null,
        })
        .returning();

      const combined = [...existing];
      combined.splice(targetIndex, 0, newProc);

      for (let i = 0; i < combined.length; i++) {
        await tx
          .update(labSchema.lab_trial_processes)
          .set({ sequence_no: (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_processes.id, combined[i].id));
      }

      newProc.sequence_no = (targetIndex + 1) * 100;
      return {
        ...newProc,
        process_name: processMaster.process_name,
        process_code: processMaster.process_code,
        required_machine_class: processMaster.required_machine_class,
      };
    });
  }

  async updateTrialProcess(
    trialId: string,
    procId: string,
    dto: UpdateTrialProcessDto,
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);
    await this.validateTrialProcessOwnership(trialId, procId);

    if (dto.process_id) {
      const [processMaster] = await this.db
        .select()
        .from(mastersSchema.processes)
        .where(eq(mastersSchema.processes.id, dto.process_id));

      if (!processMaster) {
        throw new BadRequestException(
          `Process Master with ID "${dto.process_id}" does not exist`,
        );
      }
    }

    const [updated] = await this.db
      .update(labSchema.lab_trial_processes)
      .set({
        ...(dto.process_id ? { process_id: dto.process_id } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        updated_at: new Date(),
      })
      .where(eq(labSchema.lab_trial_processes.id, procId))
      .returning();

    return updated;
  }

  async deleteTrialProcess(
    trialId: string,
    procId: string,
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);
    await this.validateTrialProcessOwnership(trialId, procId);

    return this.db.transaction(async (tx) => {
      await tx
        .delete(labSchema.lab_trial_processes)
        .where(eq(labSchema.lab_trial_processes.id, procId));

      const remaining = await tx
        .select()
        .from(labSchema.lab_trial_processes)
        .where(eq(labSchema.lab_trial_processes.trial_id, trialId))
        .orderBy(asc(labSchema.lab_trial_processes.sequence_no));

      for (let i = 0; i < remaining.length; i++) {
        await tx
          .update(labSchema.lab_trial_processes)
          .set({ sequence_no: (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_processes.id, remaining[i].id));
      }

      return { success: true, message: 'Main process removed successfully' };
    });
  }

  async reorderTrialProcesses(
    trialId: string,
    processIds: string[],
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);

    const existing = await this.db
      .select()
      .from(labSchema.lab_trial_processes)
      .where(eq(labSchema.lab_trial_processes.trial_id, trialId));

    if (existing.length !== processIds.length) {
      throw new BadRequestException(
        `Mismatched process count: expected ${existing.length}, received ${processIds.length}`,
      );
    }

    const existingIdSet = new Set(existing.map((p) => p.id));
    for (const pid of processIds) {
      if (!existingIdSet.has(pid)) {
        throw new BadRequestException(
          `Process ID "${pid}" does not belong to this trial`,
        );
      }
    }

    return this.db.transaction(async (tx) => {
      for (let i = 0; i < processIds.length; i++) {
        await tx
          .update(labSchema.lab_trial_processes)
          .set({ sequence_no: (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_processes.id, processIds[i]));
      }

      return { success: true, message: 'Main processes reordered successfully' };
    });
  }

  async duplicateTrialProcess(
    trialId: string,
    procId: string,
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);
    const origProc = await this.validateTrialProcessOwnership(trialId, procId);

    const [processMaster] = await this.db
      .select()
      .from(mastersSchema.processes)
      .where(eq(mastersSchema.processes.id, origProc.process_id));

    return this.db.transaction(async (tx) => {
      // 1. Get existing processes for trial
      const existingProcs = await tx
        .select()
        .from(labSchema.lab_trial_processes)
        .where(eq(labSchema.lab_trial_processes.trial_id, trialId))
        .orderBy(asc(labSchema.lab_trial_processes.sequence_no));

      const foundIdx = existingProcs.findIndex((p) => p.id === procId);
      const targetIndex = foundIdx >= 0 ? foundIdx + 1 : existingProcs.length;

      // 2. Insert new duplicate process
      const [newProc] = await tx
        .insert(labSchema.lab_trial_processes)
        .values({
          trial_id: trialId,
          process_id: origProc.process_id,
          sequence_no: 999999,
          notes: origProc.notes || null,
        })
        .returning();

      // 3. Compact sequence numbers using two-phase update to prevent unique constraint conflicts
      const combined = [...existingProcs];
      combined.splice(targetIndex, 0, newProc);

      for (let i = 0; i < combined.length; i++) {
        await tx
          .update(labSchema.lab_trial_processes)
          .set({ sequence_no: 1000000 + (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_processes.id, combined[i].id));
      }
      for (let i = 0; i < combined.length; i++) {
        await tx
          .update(labSchema.lab_trial_processes)
          .set({ sequence_no: (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_processes.id, combined[i].id));
      }
      newProc.sequence_no = (targetIndex + 1) * 100;

      // 4. Fetch all operations of original process
      const origOps = await tx
        .select()
        .from(labSchema.lab_trial_operations)
        .where(eq(labSchema.lab_trial_operations.trial_process_id, procId))
        .orderBy(asc(labSchema.lab_trial_operations.sequence_no));

      const clonedOperations: any[] = [];

      for (let opIdx = 0; opIdx < origOps.length; opIdx++) {
        const op = origOps[opIdx];
        const [newOp] = await tx
          .insert(labSchema.lab_trial_operations)
          .values({
            trial_process_id: newProc.id,
            operation_name: op.operation_name,
            operation_type_id: op.operation_type_id || null,
            sequence_no: (opIdx + 1) * 100,
            notes: op.notes || null,
          })
          .returning();

        // 5. Fetch all instructions for this operation
        const origInstructions = await tx
          .select()
          .from(labSchema.lab_trial_instructions)
          .where(eq(labSchema.lab_trial_instructions.operation_id, op.id))
          .orderBy(asc(labSchema.lab_trial_instructions.sequence_no));

        const clonedInstructions: any[] = [];
        for (let instIdx = 0; instIdx < origInstructions.length; instIdx++) {
          const inst = origInstructions[instIdx];
          const [cloned] = await tx
            .insert(labSchema.lab_trial_instructions)
            .values({
              operation_id: newOp.id,
              instruction_type: inst.instruction_type,
              sequence_no: (instIdx + 1) * 100,
              params: inst.params || {},
              chemical_id: inst.chemical_id || null,
              color_id: inst.color_id || null,
              notes: inst.notes || null,
            })
            .returning();

          let chemical_name: string | null = null;
          let chemical_code: string | null = null;
          let chemical_unit: string | null = null;
          if (cloned.chemical_id) {
            const [chem] = await tx
              .select()
              .from(chemicalsSchema.chemicals)
              .where(eq(chemicalsSchema.chemicals.id, cloned.chemical_id));
            if (chem) {
              chemical_name = chem.chemical_name;
              chemical_code = chem.chemical_code;
              chemical_unit = chem.unit;
            }
          }

          let color_name: string | null = null;
          let color_code: string | null = null;
          let color_group: string | null = null;
          if (cloned.color_id) {
            const [col] = await tx
              .select()
              .from(mastersSchema.colors)
              .where(eq(mastersSchema.colors.id, cloned.color_id));
            if (col) {
              color_name = col.color_name;
              color_code = col.color_code;
              color_group = col.color_group;
            }
          }

          clonedInstructions.push({
            ...cloned,
            chemical_name,
            chemical_code,
            chemical_unit,
            color_name,
            color_code,
            color_group,
          });
        }

        let sub_process_name: string | null = null;
        let sub_process_code: string | null = null;
        if (newOp.operation_type_id) {
          const [sp] = await tx
            .select()
            .from(mastersSchema.sub_processes)
            .where(eq(mastersSchema.sub_processes.id, newOp.operation_type_id));
          if (sp) {
            sub_process_name = sp.sub_process_name;
            sub_process_code = sp.sub_process_code;
          }
        }

        clonedOperations.push({
          ...newOp,
          sub_process_name,
          sub_process_code,
          instructions: clonedInstructions,
        });
      }

      return {
        ...newProc,
        process_name: processMaster?.process_name || null,
        process_code: processMaster?.process_code || null,
        required_machine_class: processMaster?.required_machine_class || null,
        operations: clonedOperations,
      };
    });
  }

  // ---------------------------------------------------------------------------
  // Operations
  // ---------------------------------------------------------------------------

  async createOperation(
    trialId: string,
    procId: string,
    dto: CreateOperationDto,
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);
    await this.validateTrialProcessOwnership(trialId, procId);

    if (dto.operation_type_id) {
      const [subProc] = await this.db
        .select()
        .from(mastersSchema.sub_processes)
        .where(eq(mastersSchema.sub_processes.id, dto.operation_type_id));
      if (!subProc) {
        throw new BadRequestException(
          `Operation type (sub_process) with ID "${dto.operation_type_id}" does not exist`,
        );
      }
    }

    return this.db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(labSchema.lab_trial_operations)
        .where(eq(labSchema.lab_trial_operations.trial_process_id, procId))
        .orderBy(asc(labSchema.lab_trial_operations.sequence_no));

      let targetIndex = existing.length;
      if (
        dto.insert_after_sequence_no !== undefined &&
        dto.insert_after_sequence_no !== null
      ) {
        const foundIdx = existing.findIndex(
          (o) => o.sequence_no === dto.insert_after_sequence_no,
        );
        targetIndex = foundIdx >= 0 ? foundIdx + 1 : existing.length;
      }

      const [newOp] = await tx
        .insert(labSchema.lab_trial_operations)
        .values({
          trial_process_id: procId,
          operation_name: dto.operation_name.trim(),
          operation_type_id: dto.operation_type_id || null,
          sequence_no: 999999,
          notes: dto.notes?.trim() || null,
        })
        .returning();

      const combined = [...existing];
      combined.splice(targetIndex, 0, newOp);

      for (let i = 0; i < combined.length; i++) {
        await tx
          .update(labSchema.lab_trial_operations)
          .set({ sequence_no: (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_operations.id, combined[i].id));
      }

      newOp.sequence_no = (targetIndex + 1) * 100;
      return newOp;
    });
  }

  async updateOperation(
    trialId: string,
    procId: string,
    opId: string,
    dto: UpdateOperationDto,
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);
    await this.validateOperationOwnership(trialId, procId, opId);

    if (dto.operation_type_id) {
      const [subProc] = await this.db
        .select()
        .from(mastersSchema.sub_processes)
        .where(eq(mastersSchema.sub_processes.id, dto.operation_type_id));
      if (!subProc) {
        throw new BadRequestException(
          `Operation type (sub_process) with ID "${dto.operation_type_id}" does not exist`,
        );
      }
    }

    const [updated] = await this.db
      .update(labSchema.lab_trial_operations)
      .set({
        ...(dto.operation_name !== undefined
          ? { operation_name: dto.operation_name.trim() }
          : {}),
        ...(dto.operation_type_id !== undefined
          ? { operation_type_id: dto.operation_type_id || null }
          : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        updated_at: new Date(),
      })
      .where(eq(labSchema.lab_trial_operations.id, opId))
      .returning();

    return updated;
  }

  async deleteOperation(
    trialId: string,
    procId: string,
    opId: string,
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);
    await this.validateOperationOwnership(trialId, procId, opId);

    return this.db.transaction(async (tx) => {
      await tx
        .delete(labSchema.lab_trial_operations)
        .where(eq(labSchema.lab_trial_operations.id, opId));

      const remaining = await tx
        .select()
        .from(labSchema.lab_trial_operations)
        .where(eq(labSchema.lab_trial_operations.trial_process_id, procId))
        .orderBy(asc(labSchema.lab_trial_operations.sequence_no));

      for (let i = 0; i < remaining.length; i++) {
        await tx
          .update(labSchema.lab_trial_operations)
          .set({ sequence_no: (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_operations.id, remaining[i].id));
      }

      return { success: true, message: 'Operation removed successfully' };
    });
  }

  async reorderOperations(
    trialId: string,
    procId: string,
    operationIds: string[],
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);
    await this.validateTrialProcessOwnership(trialId, procId);

    const existing = await this.db
      .select()
      .from(labSchema.lab_trial_operations)
      .where(eq(labSchema.lab_trial_operations.trial_process_id, procId));

    if (existing.length !== operationIds.length) {
      throw new BadRequestException(
        `Mismatched operations count: expected ${existing.length}, received ${operationIds.length}`,
      );
    }

    const existingIdSet = new Set(existing.map((o) => o.id));
    for (const oid of operationIds) {
      if (!existingIdSet.has(oid)) {
        throw new BadRequestException(
          `Operation ID "${oid}" does not belong to this main process`,
        );
      }
    }

    return this.db.transaction(async (tx) => {
      for (let i = 0; i < operationIds.length; i++) {
        await tx
          .update(labSchema.lab_trial_operations)
          .set({ sequence_no: (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_operations.id, operationIds[i]));
      }

      return { success: true, message: 'Operations reordered successfully' };
    });
  }

  async duplicateOperation(
    trialId: string,
    procId: string,
    opId: string,
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);
    const origOp = await this.validateOperationOwnership(trialId, procId, opId);

    return this.db.transaction(async (tx) => {
      // 1. Get existing operations in this process
      const existingOps = await tx
        .select()
        .from(labSchema.lab_trial_operations)
        .where(eq(labSchema.lab_trial_operations.trial_process_id, procId))
        .orderBy(asc(labSchema.lab_trial_operations.sequence_no));

      const foundIdx = existingOps.findIndex((o) => o.id === opId);
      const targetIndex = foundIdx >= 0 ? foundIdx + 1 : existingOps.length;

      // 2. Insert new duplicate operation
      const [newOp] = await tx
        .insert(labSchema.lab_trial_operations)
        .values({
          trial_process_id: procId,
          operation_name: origOp.operation_name,
          operation_type_id: origOp.operation_type_id || null,
          sequence_no: 999999,
          notes: origOp.notes || null,
        })
        .returning();

      // 3. Compact sequence numbers using two-phase update to prevent unique constraint conflicts
      const combined = [...existingOps];
      combined.splice(targetIndex, 0, newOp);

      for (let i = 0; i < combined.length; i++) {
        await tx
          .update(labSchema.lab_trial_operations)
          .set({ sequence_no: 1000000 + (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_operations.id, combined[i].id));
      }
      for (let i = 0; i < combined.length; i++) {
        await tx
          .update(labSchema.lab_trial_operations)
          .set({ sequence_no: (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_operations.id, combined[i].id));
      }
      newOp.sequence_no = (targetIndex + 1) * 100;

      // 4. Copy all instructions from origOp to newOp
      const origInstructions = await tx
        .select()
        .from(labSchema.lab_trial_instructions)
        .where(eq(labSchema.lab_trial_instructions.operation_id, opId))
        .orderBy(asc(labSchema.lab_trial_instructions.sequence_no));

      const clonedInstructions: any[] = [];
      for (let i = 0; i < origInstructions.length; i++) {
        const inst = origInstructions[i];
        const [cloned] = await tx
          .insert(labSchema.lab_trial_instructions)
          .values({
            operation_id: newOp.id,
            instruction_type: inst.instruction_type,
            sequence_no: (i + 1) * 100,
            params: inst.params || {},
            chemical_id: inst.chemical_id || null,
            color_id: inst.color_id || null,
            notes: inst.notes || null,
          })
          .returning();

        let chemical_name: string | null = null;
        let chemical_code: string | null = null;
        let chemical_unit: string | null = null;
        if (cloned.chemical_id) {
          const [chem] = await tx
            .select()
            .from(chemicalsSchema.chemicals)
            .where(eq(chemicalsSchema.chemicals.id, cloned.chemical_id));
          if (chem) {
            chemical_name = chem.chemical_name;
            chemical_code = chem.chemical_code;
            chemical_unit = chem.unit;
          }
        }

        let color_name: string | null = null;
        let color_code: string | null = null;
        let color_group: string | null = null;
        if (cloned.color_id) {
          const [col] = await tx
            .select()
            .from(mastersSchema.colors)
            .where(eq(mastersSchema.colors.id, cloned.color_id));
          if (col) {
            color_name = col.color_name;
            color_code = col.color_code;
            color_group = col.color_group;
          }
        }

        clonedInstructions.push({
          ...cloned,
          chemical_name,
          chemical_code,
          chemical_unit,
          color_name,
          color_code,
          color_group,
        });
      }

      let sub_process_name: string | null = null;
      let sub_process_code: string | null = null;
      if (newOp.operation_type_id) {
        const [sp] = await tx
          .select()
          .from(mastersSchema.sub_processes)
          .where(eq(mastersSchema.sub_processes.id, newOp.operation_type_id));
        if (sp) {
          sub_process_name = sp.sub_process_name;
          sub_process_code = sp.sub_process_code;
        }
      }

      return {
        ...newOp,
        sub_process_name,
        sub_process_code,
        instructions: clonedInstructions,
      };
    });
  }

  // ---------------------------------------------------------------------------
  // Instructions
  // ---------------------------------------------------------------------------

  async createInstruction(
    trialId: string,
    procId: string,
    opId: string,
    dto: CreateInstructionDto,
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);
    await this.validateOperationOwnership(trialId, procId, opId);

    const rawParams = dto.params || {};
    await this.validateInstructionData(
      dto.instruction_type,
      rawParams,
      dto.chemical_id,
      dto.color_id,
    );

    return this.db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(labSchema.lab_trial_instructions)
        .where(eq(labSchema.lab_trial_instructions.operation_id, opId))
        .orderBy(asc(labSchema.lab_trial_instructions.sequence_no));

      let targetIndex = existing.length;
      if (
        dto.insert_after_sequence_no !== undefined &&
        dto.insert_after_sequence_no !== null
      ) {
        const foundIdx = existing.findIndex(
          (inst) => inst.sequence_no === dto.insert_after_sequence_no,
        );
        targetIndex = foundIdx >= 0 ? foundIdx + 1 : existing.length;
      }

      const [newInst] = await tx
        .insert(labSchema.lab_trial_instructions)
        .values({
          operation_id: opId,
          instruction_type: dto.instruction_type,
          sequence_no: 999999,
          params: rawParams,
          chemical_id: dto.chemical_id || null,
          color_id: dto.color_id || null,
          notes: dto.notes?.trim() || null,
        })
        .returning();

      const combined = [...existing];
      combined.splice(targetIndex, 0, newInst);

      for (let i = 0; i < combined.length; i++) {
        await tx
          .update(labSchema.lab_trial_instructions)
          .set({ sequence_no: (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_instructions.id, combined[i].id));
      }

      newInst.sequence_no = (targetIndex + 1) * 100;
      return newInst;
    });
  }

  async updateInstruction(
    trialId: string,
    procId: string,
    opId: string,
    instId: string,
    dto: UpdateInstructionDto,
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);
    const currentInst = await this.validateInstructionOwnership(
      trialId,
      procId,
      opId,
      instId,
    );

    const typeToCheck = dto.instruction_type || currentInst.instruction_type;
    const paramsToCheck =
      dto.params !== undefined
        ? dto.params
        : (currentInst.params as Record<string, any>);
    const chemIdToCheck =
      dto.chemical_id !== undefined ? dto.chemical_id : currentInst.chemical_id || undefined;
    const colorIdToCheck =
      dto.color_id !== undefined ? dto.color_id : currentInst.color_id || undefined;

    await this.validateInstructionData(
      typeToCheck,
      paramsToCheck,
      chemIdToCheck,
      colorIdToCheck,
    );

    const [updated] = await this.db
      .update(labSchema.lab_trial_instructions)
      .set({
        ...(dto.instruction_type ? { instruction_type: dto.instruction_type } : {}),
        ...(dto.params !== undefined ? { params: dto.params } : {}),
        ...(dto.chemical_id !== undefined ? { chemical_id: dto.chemical_id || null } : {}),
        ...(dto.color_id !== undefined ? { color_id: dto.color_id || null } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        updated_at: new Date(),
      })
      .where(eq(labSchema.lab_trial_instructions.id, instId))
      .returning();

    return updated;
  }

  async deleteInstruction(
    trialId: string,
    procId: string,
    opId: string,
    instId: string,
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);
    await this.validateInstructionOwnership(trialId, procId, opId, instId);

    return this.db.transaction(async (tx) => {
      await tx
        .delete(labSchema.lab_trial_instructions)
        .where(eq(labSchema.lab_trial_instructions.id, instId));

      const remaining = await tx
        .select()
        .from(labSchema.lab_trial_instructions)
        .where(eq(labSchema.lab_trial_instructions.operation_id, opId))
        .orderBy(asc(labSchema.lab_trial_instructions.sequence_no));

      for (let i = 0; i < remaining.length; i++) {
        await tx
          .update(labSchema.lab_trial_instructions)
          .set({ sequence_no: (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_instructions.id, remaining[i].id));
      }

      return { success: true, message: 'Instruction removed successfully' };
    });
  }

  async reorderInstructions(
    trialId: string,
    procId: string,
    opId: string,
    instructionIds: string[],
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);
    await this.validateOperationOwnership(trialId, procId, opId);

    const existing = await this.db
      .select()
      .from(labSchema.lab_trial_instructions)
      .where(eq(labSchema.lab_trial_instructions.operation_id, opId));

    if (existing.length !== instructionIds.length) {
      throw new BadRequestException(
        `Mismatched instructions count: expected ${existing.length}, received ${instructionIds.length}`,
      );
    }

    const existingIdSet = new Set(existing.map((i) => i.id));
    for (const iid of instructionIds) {
      if (!existingIdSet.has(iid)) {
        throw new BadRequestException(
          `Instruction ID "${iid}" does not belong to this operation`,
        );
      }
    }

    return this.db.transaction(async (tx) => {
      for (let i = 0; i < instructionIds.length; i++) {
        await tx
          .update(labSchema.lab_trial_instructions)
          .set({ sequence_no: (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_instructions.id, instructionIds[i]));
      }

      return { success: true, message: 'Instructions reordered successfully' };
    });
  }

  async duplicateInstruction(
    trialId: string,
    procId: string,
    opId: string,
    instId: string,
    userId?: string,
  ) {
    await this.validateTrialEditable(trialId);
    const origInst = await this.validateInstructionOwnership(
      trialId,
      procId,
      opId,
      instId,
    );

    return this.db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(labSchema.lab_trial_instructions)
        .where(eq(labSchema.lab_trial_instructions.operation_id, opId))
        .orderBy(asc(labSchema.lab_trial_instructions.sequence_no));

      const foundIdx = existing.findIndex((i) => i.id === instId);
      const targetIndex = foundIdx >= 0 ? foundIdx + 1 : existing.length;

      const [newInst] = await tx
        .insert(labSchema.lab_trial_instructions)
        .values({
          operation_id: opId,
          instruction_type: origInst.instruction_type,
          sequence_no: 999999,
          params: origInst.params || {},
          chemical_id: origInst.chemical_id || null,
          color_id: origInst.color_id || null,
          notes: origInst.notes || null,
        })
        .returning();

      const combined = [...existing];
      combined.splice(targetIndex, 0, newInst);

      // Phase 1: offset to temporary sequence numbers to avoid unique constraint conflicts
      for (let i = 0; i < combined.length; i++) {
        await tx
          .update(labSchema.lab_trial_instructions)
          .set({ sequence_no: 1000000 + (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_instructions.id, combined[i].id));
      }

      // Phase 2: final compact sequence numbers
      for (let i = 0; i < combined.length; i++) {
        await tx
          .update(labSchema.lab_trial_instructions)
          .set({ sequence_no: (i + 1) * 100 })
          .where(eq(labSchema.lab_trial_instructions.id, combined[i].id));
      }

      newInst.sequence_no = (targetIndex + 1) * 100;

      let chemical_name: string | null = null;
      let chemical_code: string | null = null;
      let chemical_unit: string | null = null;
      if (newInst.chemical_id) {
        const [chem] = await tx
          .select()
          .from(chemicalsSchema.chemicals)
          .where(eq(chemicalsSchema.chemicals.id, newInst.chemical_id));
        if (chem) {
          chemical_name = chem.chemical_name;
          chemical_code = chem.chemical_code;
          chemical_unit = chem.unit;
        }
      }

      let color_name: string | null = null;
      let color_code: string | null = null;
      let color_group: string | null = null;
      if (newInst.color_id) {
        const [col] = await tx
          .select()
          .from(mastersSchema.colors)
          .where(eq(mastersSchema.colors.id, newInst.color_id));
        if (col) {
          color_name = col.color_name;
          color_code = col.color_code;
          color_group = col.color_group;
        }
      }

      return {
        ...newInst,
        chemical_name,
        chemical_code,
        chemical_unit,
        color_name,
        color_code,
        color_group,
      };
    });
  }

  // ---------------------------------------------------------------------------
  // Nested Hierarchy Fetch
  // ---------------------------------------------------------------------------

  async findAllWithNested(trialId: string) {
    const processes = await this.db
      .select({
        id: labSchema.lab_trial_processes.id,
        trial_id: labSchema.lab_trial_processes.trial_id,
        process_id: labSchema.lab_trial_processes.process_id,
        sequence_no: labSchema.lab_trial_processes.sequence_no,
        notes: labSchema.lab_trial_processes.notes,
        created_at: labSchema.lab_trial_processes.created_at,
        updated_at: labSchema.lab_trial_processes.updated_at,
        process_name: mastersSchema.processes.process_name,
        process_code: mastersSchema.processes.process_code,
        required_machine_class: mastersSchema.processes.required_machine_class,
      })
      .from(labSchema.lab_trial_processes)
      .innerJoin(
        mastersSchema.processes,
        eq(labSchema.lab_trial_processes.process_id, mastersSchema.processes.id),
      )
      .where(eq(labSchema.lab_trial_processes.trial_id, trialId))
      .orderBy(asc(labSchema.lab_trial_processes.sequence_no));

    if (!processes.length) {
      return [];
    }

    const processIds = processes.map((p) => p.id);

    const operations = await this.db
      .select({
        id: labSchema.lab_trial_operations.id,
        trial_process_id: labSchema.lab_trial_operations.trial_process_id,
        operation_name: labSchema.lab_trial_operations.operation_name,
        operation_type_id: labSchema.lab_trial_operations.operation_type_id,
        sequence_no: labSchema.lab_trial_operations.sequence_no,
        notes: labSchema.lab_trial_operations.notes,
        created_at: labSchema.lab_trial_operations.created_at,
        updated_at: labSchema.lab_trial_operations.updated_at,
        sub_process_name: mastersSchema.sub_processes.sub_process_name,
        sub_process_code: mastersSchema.sub_processes.sub_process_code,
      })
      .from(labSchema.lab_trial_operations)
      .leftJoin(
        mastersSchema.sub_processes,
        eq(
          labSchema.lab_trial_operations.operation_type_id,
          mastersSchema.sub_processes.id,
        ),
      )
      .where(inArray(labSchema.lab_trial_operations.trial_process_id, processIds))
      .orderBy(asc(labSchema.lab_trial_operations.sequence_no));

    const operationIds = operations.map((o) => o.id);

    let instructions: any[] = [];
    if (operationIds.length) {
      instructions = await this.db
        .select({
          id: labSchema.lab_trial_instructions.id,
          operation_id: labSchema.lab_trial_instructions.operation_id,
          instruction_type: labSchema.lab_trial_instructions.instruction_type,
          sequence_no: labSchema.lab_trial_instructions.sequence_no,
          params: labSchema.lab_trial_instructions.params,
          chemical_id: labSchema.lab_trial_instructions.chemical_id,
          color_id: labSchema.lab_trial_instructions.color_id,
          notes: labSchema.lab_trial_instructions.notes,
          created_at: labSchema.lab_trial_instructions.created_at,
          updated_at: labSchema.lab_trial_instructions.updated_at,
          chemical_name: chemicalsSchema.chemicals.chemical_name,
          chemical_code: chemicalsSchema.chemicals.chemical_code,
          chemical_unit: chemicalsSchema.chemicals.unit,
          color_name: mastersSchema.colors.color_name,
          color_code: mastersSchema.colors.color_code,
          color_group: mastersSchema.colors.color_group,
        })
        .from(labSchema.lab_trial_instructions)
        .leftJoin(
          chemicalsSchema.chemicals,
          eq(
            labSchema.lab_trial_instructions.chemical_id,
            chemicalsSchema.chemicals.id,
          ),
        )
        .leftJoin(
          mastersSchema.colors,
          eq(labSchema.lab_trial_instructions.color_id, mastersSchema.colors.id),
        )
        .where(inArray(labSchema.lab_trial_instructions.operation_id, operationIds))
        .orderBy(asc(labSchema.lab_trial_instructions.sequence_no));
    }

    const instructionsByOpId = new Map<string, any[]>();
    for (const inst of instructions) {
      const list = instructionsByOpId.get(inst.operation_id) || [];
      list.push(inst);
      instructionsByOpId.set(inst.operation_id, list);
    }

    const operationsByProcId = new Map<string, any[]>();
    for (const op of operations) {
      const opInstructions = instructionsByOpId.get(op.id) || [];
      const opWithInstructions = {
        ...op,
        instructions: opInstructions,
      };
      const list = operationsByProcId.get(op.trial_process_id) || [];
      list.push(opWithInstructions);
      operationsByProcId.set(op.trial_process_id, list);
    }

    return processes.map((proc) => ({
      ...proc,
      operations: operationsByProcId.get(proc.id) || [],
    }));
  }
}
