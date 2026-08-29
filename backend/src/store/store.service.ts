import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, UnprocessableEntityException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { eq, and, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import * as chemicalsSchema from '../drizzle/schema/chemicals.schema';
import * as executionSchema from '../drizzle/schema/execution.schema';
import { RequestChemicalDto, FulfillChemicalDto } from './dto/store.dto';

type Schema = typeof chemicalsSchema & typeof executionSchema;

@Injectable()
export class StoreService {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
    private planningGateway: PlanningGateway,
  ) {}

  async requestChemical(dto: RequestChemicalDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const chemRows = await tx.select().from(chemicalsSchema.chemicals).where(eq(chemicalsSchema.chemicals.id, dto.chemical_id));
      if (chemRows.length === 0) throw new NotFoundException('Chemical not found');
      const chemical = chemRows[0];

      if (!chemical.is_active) {
        throw new BadRequestException('CHEMICAL_INACTIVE');
      }

      const execRows = await tx.select().from(executionSchema.process_executions).where(eq(executionSchema.process_executions.id, dto.execution_id));
      if (execRows.length === 0) throw new NotFoundException('Execution not found');
      const execution = execRows[0];

      if (execution.status !== 'IN_PROGRESS') {
        throw new ConflictException('EXECUTION_NOT_IN_PROGRESS');
      }

      if (execution.program_step_id !== dto.program_step_id) {
        throw new UnprocessableEntityException('STEP_EXECUTION_MISMATCH');
      }

      const existingTx = await tx.select().from(chemicalsSchema.chemical_transactions)
        .where(and(
          eq(chemicalsSchema.chemical_transactions.chemical_id, dto.chemical_id),
          eq(chemicalsSchema.chemical_transactions.program_step_id, dto.program_step_id),
          eq(chemicalsSchema.chemical_transactions.execution_id, dto.execution_id)
        ));
      
      const reqCount = existingTx.filter(t => t.transaction_type === 'REQUEST').length;
      const issueCount = existingTx.filter(t => t.transaction_type === 'ISSUE').length;

      if (reqCount > issueCount) {
        throw new ConflictException('CHEMICAL_REQUEST_ALREADY_PENDING');
      }

      const inserted = await tx.insert(chemicalsSchema.chemical_transactions).values({
        transaction_type: 'REQUEST',
        chemical_id: dto.chemical_id,
        quantity: dto.quantity.toString(),
        unit: dto.unit,
        program_step_id: dto.program_step_id,
        execution_id: dto.execution_id,
        requested_by: userId,
      }).returning();
      const transaction = inserted[0];

      await this.auditService.logTx(tx, {
        userId,
        action: 'CHEMICAL_REQUESTED',
        entityType: 'chemical_transactions',
        entityId: transaction.id,
      });

      return transaction;
    }).then((res) => {
      this.planningGateway.emitToRoom('planning', 'CHEMICAL_REQUESTED', {
        transactionId: res.id,
        chemicalId: dto.chemical_id,
        executionId: dto.execution_id,
        quantity: dto.quantity,
      });
      return res;
    });
  }

  async fulfillChemical(dto: FulfillChemicalDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const chemRows = await tx.select().from(chemicalsSchema.chemicals)
        .where(eq(chemicalsSchema.chemicals.id, dto.chemical_id))
        .for('update', { noWait: true });
      if (chemRows.length === 0) throw new NotFoundException('Chemical not found');
      const chemical = chemRows[0];

      if (!chemical.is_active) {
        throw new BadRequestException('CHEMICAL_INACTIVE');
      }

      const allTx = await tx.select().from(chemicalsSchema.chemical_transactions)
        .where(eq(chemicalsSchema.chemical_transactions.chemical_id, dto.chemical_id));

      let availableStock = 0;
      for (const t of allTx) {
        const qty = parseFloat(t.quantity as string);
        if (t.transaction_type === 'RECEIVE' || t.transaction_type === 'RETURN') {
          availableStock += qty;
        } else if (t.transaction_type === 'ISSUE') {
          availableStock -= qty;
        }
      }

      if (dto.quantity > availableStock) {
        throw new ConflictException('INSUFFICIENT_STOCK');
      }

      const inserted = await tx.insert(chemicalsSchema.chemical_transactions).values({
        transaction_type: 'ISSUE',
        chemical_id: dto.chemical_id,
        quantity: dto.quantity.toString(),
        unit: dto.unit,
        program_step_id: dto.program_step_id,
        execution_id: dto.execution_id,
        fulfilled_by: userId,
      }).returning();
      const transaction = inserted[0];

      await this.auditService.logTx(tx, {
        userId,
        action: 'CHEMICAL_ISSUED',
        entityType: 'chemical_transactions',
        entityId: transaction.id,
        newData: { available_after: availableStock - dto.quantity },
      });

      return transaction;
    }).catch(err => {
      if (err.code === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async getPendingRequests() {
    const res = await this.db.execute(sql`
      SELECT r.* 
      FROM chemical_transactions r
      WHERE r.transaction_type = 'REQUEST'
      AND NOT EXISTS (
        SELECT 1 FROM chemical_transactions i
        WHERE i.chemical_id = r.chemical_id
          AND i.program_step_id = r.program_step_id
          AND i.execution_id = r.execution_id
          AND i.transaction_type = 'ISSUE'
      )
    `);
    return res;
  }

  async getTransactions() {
    return await this.db.select().from(chemicalsSchema.chemical_transactions);
  }
}
