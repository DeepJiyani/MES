import { Injectable, Inject, NotFoundException, ConflictException, UnprocessableEntityException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { eq, and, sql, desc } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import * as outwardSchema from '../drizzle/schema/outward.schema';
import * as programsSchema from '../drizzle/schema/programs.schema';
import * as inventorySchema from '../drizzle/schema/inventory.schema';
import * as inwardSchema from '../drizzle/schema/inward.schema';
import { CreateOutwardBillDto } from './dto/outward.dto';
import { OutwardQueryDto } from './dto/outward-query.dto';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';

type Schema = typeof outwardSchema & typeof programsSchema & typeof inventorySchema & typeof inwardSchema;

@Injectable()
export class OutwardService {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
    private planningGateway: PlanningGateway,
  ) {}

  async onModuleInit() {
    await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS outward_bill_id_seq START 1`);
  }

  async createOutwardBill(dto: CreateOutwardBillDto, userId: string) {
    // 1. Pre-Transaction Validations
    if (dto.billing_unit === 'PIECE') {
      throw new UnprocessableEntityException('BILLING_UNIT_NOT_SUPPORTED');
    }

    const programIds = new Set<string>();
    for (const item of dto.items) {
      if (programIds.has(item.program_id)) {
        throw new ConflictException('DUPLICATE_PROGRAM_IN_REQUEST');
      }
      programIds.add(item.program_id);

      if (dto.billing_unit === 'METER' && (!item.quantity_meters || item.quantity_meters <= 0)) {
        throw new UnprocessableEntityException('MISSING_REQUIRED_QUANTITY_FOR_BILLING_UNIT');
      }
      if (dto.billing_unit === 'KG' && (!item.quantity_kg || item.quantity_kg <= 0)) {
        throw new UnprocessableEntityException('MISSING_REQUIRED_QUANTITY_FOR_BILLING_UNIT');
      }
      if (item.rate <= 0) {
        throw new UnprocessableEntityException('INVALID_RATE');
      }
    }

    return await this.db.transaction(async (tx) => {
      let totalJobWorkAmount = 0;
      let totalDispatchedMeters = 0;
      const lotsFound = new Set<string>();
      const validItemsData: any[] = [];
      let firstLotId: string | null = null;
      let firstItemRate = dto.items[0].rate;

      // 6. FOR EACH program_id
      for (const item of dto.items) {
        // a. SELECT programs FOR UPDATE NOWAIT
        const programRows = await tx.select().from(programsSchema.programs)
          .where(eq(programsSchema.programs.id, item.program_id))
          .for('update', { noWait: true });

        if (programRows.length === 0) {
          throw new NotFoundException('Program not found');
        }
        const program = programRows[0];

        // b. Assert status
        if (program.status !== 'FINAL_INSPECTION' && program.status !== 'QC_PASSED') {
          throw new ConflictException('PROGRAM_NOT_READY_FOR_DISPATCH');
        }

        // c. Check already dispatched
        const existingItems = await tx.select().from(outwardSchema.outward_items)
          .where(eq(outwardSchema.outward_items.program_id, item.program_id));
        if (existingItems.length > 0) {
          throw new ConflictException('PROGRAM_ALREADY_DISPATCHED');
        }

        // d. Assert customer
        const lotRows = await tx.select().from(inwardSchema.inward_lots)
          .where(eq(inwardSchema.inward_lots.id, program.lot_id!));
        const lot = lotRows[0];
        
        if (lot.customer_id !== dto.customer_id) {
          throw new ConflictException('CUSTOMER_MISMATCH');
        }

        lotsFound.add(lot.id);
        if (!firstLotId) firstLotId = lot.id;

        // e. Assert quantity
        if (dto.billing_unit === 'METER') {
          if (item.quantity_meters! > parseFloat(program.assigned_shade_meters as string)) {
            throw new UnprocessableEntityException('QUANTITY_EXCEEDS_ASSIGNED');
          }
        } else if (dto.billing_unit === 'KG') {
          if (!item.quantity_kg || item.quantity_kg <= 0) {
            throw new UnprocessableEntityException('MISSING_WEIGHT_DATA');
          }
        }

        // 7. Calculate amounts
        let qty = 0;
        if (dto.billing_unit === 'METER') qty = item.quantity_meters!;
        else if (dto.billing_unit === 'KG') qty = item.quantity_kg!;

        const amount = Math.round((qty * item.rate) * 100) / 100;
        totalJobWorkAmount += amount;
        if (dto.billing_unit === 'METER') {
          totalDispatchedMeters += qty;
        }

        validItemsData.push({
          program,
          itemDto: item,
          amount,
        });
      }

      // 8. Calculate bill totals and margin
      const calculatedMarginAmount = Math.round((totalJobWorkAmount * (dto.configured_margin_percent / 100)) * 100) / 100;
      
      // Determine lot_id (multi-lot logic)
      const billLotId = lotsFound.size === 1 ? firstLotId : null;

      // Generate sequence
      const seqRes = await tx.execute(sql`SELECT nextval('outward_bill_id_seq') as seq`);
      const seq = seqRes[0].seq;
      const dateStr = dto.dispatch_date.replace(/-/g, '');
      const billIdStr = `OWB-${dateStr}-${String(seq).padStart(4, '0')}`;

      // 9. INSERT outward_bills
      const insertedBill = await tx.insert(outwardSchema.outward_bills).values({
        outward_bill_id: billIdStr,
        lot_id: billLotId,
        customer_id: dto.customer_id,
        dispatched_meters: totalDispatchedMeters.toString(),
        job_work_rate: firstItemRate.toString(),
        total_job_work_amount: totalJobWorkAmount.toString(),
        configured_margin_percent: dto.configured_margin_percent.toString(),
        calculated_margin_amount: calculatedMarginAmount.toString(),
        dispatch_date: dto.dispatch_date,
        billing_unit: dto.billing_unit,
        created_by: userId,
      }).returning();

      const bill = insertedBill[0];

      const returnedItems: any[] = [];

      // 10 & 11 & 12
      for (const vData of validItemsData) {
        // 10. INSERT outward_items
        const insertedItem = await tx.insert(outwardSchema.outward_items).values({
          outward_bill_id: bill.id,
          program_id: vData.program.id,
          quantity_meters: (vData.itemDto.quantity_meters || 0).toString(),
          quantity_kg: (vData.itemDto.quantity_kg || 0).toString(),
          rate: vData.itemDto.rate.toString(),
          amount: vData.amount.toString(),
        }).returning();
        returnedItems.push(insertedItem[0]);

        // 11. INSERT inventory_movements
        await tx.insert(inventorySchema.inventory_movements).values({
          lot_id: vData.program.lot_id, // Authoritative
          program_id: vData.program.id,
          movement_type: 'OUTWARD_DISPATCH',
          quantity_meters: (vData.itemDto.quantity_meters || 0).toString(),
          quantity_kg: (vData.itemDto.quantity_kg || 0).toString(),
          reference_type: 'outward_bills',
          reference_id: bill.id,
          created_by: userId,
        });

        // 12. UPDATE programs
        const updatedProgram = await tx.update(programsSchema.programs)
          .set({
            status: 'DONE',
            version: vData.program.version + 1,
            updated_at: new Date(),
          })
          .where(
            and(
              eq(programsSchema.programs.id, vData.program.id),
              eq(programsSchema.programs.version, vData.program.version)
            )
          ).returning();

        if (updatedProgram.length === 0) {
          throw new ConflictException('CONCURRENT_MODIFICATION');
        }

        // 14. Audit PROGRAM_DONE
        await this.auditService.logTx(tx, {
          userId,
          action: 'PROGRAM_DONE',
          entityType: 'programs',
          entityId: vData.program.id,
          oldData: { status: 'FINAL_INSPECTION' },
          newData: { status: 'DONE' },
          result: 'SUCCESS',
        });
      }

      // 13. Audit OUTWARD_BILL_CREATED
      await this.auditService.logTx(tx, {
        userId,
        action: 'OUTWARD_BILL_CREATED',
        entityType: 'outward_bills',
        entityId: bill.id,
        newData: bill,
        result: 'SUCCESS',
      });

      return { bill, items: returnedItems, programIds: Array.from(programIds) };
    }).then((res) => {
      // 15 & 16. Post Commit Events
      this.planningGateway.emitToRoom('management', 'OUTWARD_COMPLETED', {
        billId: res.bill.id,
        outwardBillId: res.bill.outward_bill_id,
        calculatedMarginAmount: res.bill.calculated_margin_amount,
        programIds: res.programIds,
      });

      this.planningGateway.emitToRoom('planning', 'OUTWARD_COMPLETED', {
        programIds: res.programIds,
        newStatus: 'DONE',
      });

      return res;
    }).catch(err => {
      if (err.code === '55P03') throw new ConflictException('LOCK_CONTENTION');
      throw err;
    });
  }

  async getOutwardBills(queryOrLotId?: OutwardQueryDto | string, customerId?: string, dispatchDate?: string) {
    const query: OutwardQueryDto = typeof queryOrLotId === 'string'
      ? { lot_id: queryOrLotId, customer_id: customerId, dispatch_date: dispatchDate, all: 'true' }
      : queryOrLotId || {};

    if (query?.all === 'true' || query?.all === true) {
      const conditions: any[] = [];
      if (query.lot_id) conditions.push(eq(outwardSchema.outward_bills.lot_id, query.lot_id));
      if (query.customer_id) conditions.push(eq(outwardSchema.outward_bills.customer_id, query.customer_id));
      if (query.dispatch_date) conditions.push(eq(outwardSchema.outward_bills.dispatch_date, query.dispatch_date));
      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      return this.db.select().from(outwardSchema.outward_bills).where(whereClause).orderBy(desc(outwardSchema.outward_bills.created_at));
    }

    const { page, pageSize, offset } = getPaginationParams(query);
    const conditions: any[] = [];

    if (query.lot_id) conditions.push(eq(outwardSchema.outward_bills.lot_id, query.lot_id));
    if (query.customer_id) conditions.push(eq(outwardSchema.outward_bills.customer_id, query.customer_id));
    if (query.dispatch_date) conditions.push(eq(outwardSchema.outward_bills.dispatch_date, query.dispatch_date));

    if (query?.search && query.search.trim()) {
      const s = `%${query.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(${outwardSchema.outward_bills.outward_bill_id}) LIKE ${s} OR
          ${outwardSchema.outward_bills.customer_id} IN (
            SELECT id FROM customers WHERE LOWER(company_name) LIKE ${s} OR LOWER(customer_code) LIKE ${s}
          ) OR
          ${outwardSchema.outward_bills.lot_id} IN (
            SELECT id FROM inward_lots WHERE LOWER(lot_id) LIKE ${s} OR LOWER(COALESCE(lot_number, '')) LIKE ${s}
          )
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(outwardSchema.outward_bills)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await this.db
      .select()
      .from(outwardSchema.outward_bills)
      .where(whereClause)
      .orderBy(desc(outwardSchema.outward_bills.created_at), desc(outwardSchema.outward_bills.id))
      .limit(pageSize)
      .offset(offset);

    return buildPaginatedResult(rows, total, page, pageSize);
  }

  async getOutwardBillById(id: string) {
    const billRows = await this.db.select().from(outwardSchema.outward_bills).where(eq(outwardSchema.outward_bills.id, id));
    if (billRows.length === 0) throw new NotFoundException('Outward bill not found');
    
    const items = await this.db.select().from(outwardSchema.outward_items).where(eq(outwardSchema.outward_items.outward_bill_id, id));
    return { ...billRows[0], items };
  }
}
