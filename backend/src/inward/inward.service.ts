import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as inwardSchema from '../drizzle/schema/inward.schema';
import * as inventorySchema from '../drizzle/schema/inventory.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import * as recipesSchema from '../drizzle/schema/recipes.schema';
import * as labSchema from '../drizzle/schema/lab.schema';
import * as programsSchema from '../drizzle/schema/programs.schema';
import * as outwardSchema from '../drizzle/schema/outward.schema';
import { eq, ne, sql, inArray, and, or, asc, desc } from 'drizzle-orm';
import { CreateInwardLotDto } from './dto/create-inward-lot.dto';
import { CreateMultipleInwardLotsDto } from './dto/create-multiple-inward-lots.dto';
import { CreateInwardPieceDto } from './dto/create-inward-piece.dto';
import { UpdateInwardPieceDto } from './dto/update-inward-piece.dto';
import { SavePiecesBatchDto } from './dto/save-pieces-batch.dto';
import { CreateShadeSplitDto } from './dto/create-shade-split.dto';
import { UpdateShadeSplitDto } from './dto/update-shade-split.dto';
import { ImportExcelLotsDto, ImportedLotRowDto } from './dto/import-excel-lots.dto';
import { UpdateInwardLotDto } from './dto/update-inward-lot.dto';
import { InwardQueryDto } from './dto/inward-query.dto';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import { getPaginationParams, buildPaginatedResult } from '../common/utils/pagination.util';
import { pgErrorCode } from '../common/utils/pg-error';

@Injectable()
export class InwardService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof inwardSchema & typeof inventorySchema & typeof mastersSchema & typeof recipesSchema & typeof programsSchema & typeof outwardSchema>,
    private auditService: AuditService,
    private planningGateway: PlanningGateway,
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS lot_id_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS sample_id_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS inward_receipt_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`ALTER TABLE inward_lots ADD COLUMN IF NOT EXISTS parent_lot_id uuid REFERENCES inward_lots(id);`);
      await this.db.execute(sql`ALTER TABLE inward_lots ADD COLUMN IF NOT EXISTS challan_number varchar(64);`);
      await this.db.execute(sql`ALTER TABLE inward_lots ADD COLUMN IF NOT EXISTS lot_number varchar(64);`);
      await this.db.execute(sql`ALTER TABLE inward_lots ADD COLUMN IF NOT EXISTS color_id uuid REFERENCES colors(id);`);
      await this.db.execute(sql`ALTER TABLE inward_lots ADD COLUMN IF NOT EXISTS glm numeric(10, 2);`);
      await this.db.execute(sql`ALTER TABLE inward_lots ADD COLUMN IF NOT EXISTS description text;`);
      await this.db.execute(sql`ALTER TABLE inward_lots ADD COLUMN IF NOT EXISTS remarks text;`);
      await this.db.execute(sql`ALTER TABLE inward_lots ADD COLUMN IF NOT EXISTS received_kg numeric(14,3);`);
      await this.db.execute(sql`ALTER TABLE inward_lots ADD COLUMN IF NOT EXISTS received_takas integer;`);
      await this.db.execute(sql`ALTER TABLE inward_lots ADD COLUMN IF NOT EXISTS group_code varchar(64);`);
      await this.db.execute(sql`ALTER TABLE inward_lots ADD COLUMN IF NOT EXISTS inward_date timestamp with time zone DEFAULT now();`);
      await this.db.execute(sql`ALTER TABLE inward_lots ALTER COLUMN total_received_meters DROP NOT NULL;`);
      await this.db.execute(sql`ALTER TABLE inward_lots ALTER COLUMN remaining_unassigned_meters DROP NOT NULL;`);
      await this.db.execute(sql`ALTER TABLE inward_pieces ALTER COLUMN measured_length_m DROP NOT NULL;`);
      await this.db.execute(sql`ALTER TABLE inward_pieces ALTER COLUMN gross_weight_kg DROP NOT NULL;`);
      await this.db.execute(sql`ALTER TABLE inward_pieces ALTER COLUMN tare_weight_kg DROP NOT NULL;`);
      await this.db.execute(sql`ALTER TABLE inward_pieces ALTER COLUMN net_weight_kg DROP NOT NULL;`);
      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS shade_split_pieces (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          shade_split_id uuid NOT NULL REFERENCES shade_splits(id) ON DELETE CASCADE,
          piece_id uuid NOT NULL REFERENCES inward_pieces(id),
          allocated_meters numeric(14, 3) NOT NULL,
          created_at timestamp with time zone NOT NULL DEFAULT now()
        );
      `);
      await this.db.execute(sql`ALTER TABLE programs ALTER COLUMN assigned_shade_meters DROP NOT NULL;`);
      await this.db.execute(sql`ALTER TABLE programs ADD COLUMN IF NOT EXISTS number_of_rolls integer;`);
      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS program_rolls (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          program_id uuid NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
          piece_id uuid NOT NULL REFERENCES inward_pieces(id),
          created_at timestamp with time zone NOT NULL DEFAULT now(),
          UNIQUE(program_id, piece_id)
        );
      `);
      await this.db.execute(sql`ALTER TABLE inward_lots ADD COLUMN IF NOT EXISTS outward_status varchar(32) DEFAULT 'AVAILABLE';`);
      await this.db.execute(sql`UPDATE inward_lots SET outward_status = 'AVAILABLE' WHERE outward_status IS NULL;`);
      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS lot_outward_transactions (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          lot_id uuid NOT NULL REFERENCES inward_lots(id),
          outward_date timestamp with time zone NOT NULL,
          outward_takas integer NOT NULL,
          outward_meters numeric(14, 3) NOT NULL,
          f_meters numeric(14, 3),
          s_meters numeric(14, 3),
          challan_number varchar(64),
          remarks text,
          import_batch_id uuid,
          created_by uuid REFERENCES users(id),
          created_at timestamp with time zone NOT NULL DEFAULT now()
        );
      `);
      await this.db.execute(sql`ALTER TABLE lot_outward_transactions ADD COLUMN IF NOT EXISTS f_meters numeric(14, 3);`);
      await this.db.execute(sql`ALTER TABLE lot_outward_transactions ADD COLUMN IF NOT EXISTS s_meters numeric(14, 3);`);
      await this.db.execute(sql`CREATE INDEX IF NOT EXISTS idx_lot_outward_tx_lot_id ON lot_outward_transactions(lot_id);`);
      await this.db.execute(sql`ALTER TABLE inward_lots DROP CONSTRAINT IF EXISTS inward_lots_lot_id_unique;`);
      await this.db.execute(sql`DROP INDEX IF EXISTS inward_lots_customer_lot_id_unique;`);
      await this.db.execute(sql`DROP INDEX IF EXISTS inward_lots_customer_lot_number_unique;`);
      await this.db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS inward_lots_customer_lot_challan_unique ON inward_lots (customer_id, lot_number, COALESCE(challan_number, '')) WHERE parent_lot_id IS NOT NULL;`);
      await this.db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS inward_lots_customer_lot_id_challan_unique ON inward_lots (customer_id, lot_id, COALESCE(challan_number, ''));`);
    } catch (err) {
      console.error('Failed to initialize inward sequences/tables:', err);
    }
  }

  private formatDatePrefix(date?: Date): string {
    const now = date || new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
  }

  private parseAndValidateImportDate(val?: string | null, rowNum?: number): { date: Date; dateStr: string } {
    const rowPrefix = rowNum !== undefined ? `Row #${rowNum}: ` : '';
    if (!val || !String(val).trim()) {
      const now = new Date();
      return { date: now, dateStr: this.formatDatePrefix(now) };
    }

    const trimmed = String(val).trim();
    // Check YYYY-MM-DD or YYYY/MM/DD
    const isoMatch = trimmed.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:T.*)?$/);
    if (isoMatch) {
      const y = parseInt(isoMatch[1], 10);
      const m = parseInt(isoMatch[2], 10);
      const d = parseInt(isoMatch[3], 10);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        const dt = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
        const dateStr = `${y}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`;
        return { date: dt, dateStr };
      }
    }

    // Check DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = trimmed.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/);
    if (dmyMatch) {
      const d = parseInt(dmyMatch[1], 10);
      const m = parseInt(dmyMatch[2], 10);
      const y = parseInt(dmyMatch[3], 10);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        const dt = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
        const dateStr = `${y}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`;
        return { date: dt, dateStr };
      }
    }

    // Standard Date parse fallback
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      const y = parsed.getUTCFullYear();
      const m = parsed.getUTCMonth() + 1;
      const d = parsed.getUTCDate();
      const dt = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
      const dateStr = `${y}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`;
      return { date: dt, dateStr };
    }

    throw new BadRequestException(`${rowPrefix}Invalid Lot Import Date: "${val}". Please use DD/MM/YYYY or YYYY-MM-DD format.`);
  }

  async createLot(createDto: CreateInwardLotDto, userId: string) {
    if (!createDto.customer_id) {
      throw new BadRequestException('Customer is required');
    }
    if (!createDto.quality_id) {
      throw new BadRequestException('Fabric quality is required');
    }

    const isSample = createDto.inward_type === 'SAMPLE';

    let totalMeters: string | null = null;
    let receivedKgFormatted: string | null = null;

    if (!isSample) {
      // MATERIAL_TRANSFER: Received Meters is MANDATORY and positive
      if (!createDto.total_received_meters || isNaN(parseFloat(createDto.total_received_meters)) || parseFloat(createDto.total_received_meters) <= 0) {
        throw new BadRequestException('Received meters is required and must be positive');
      }
      totalMeters = parseFloat(createDto.total_received_meters).toFixed(3);

      // Received KGs is OPTIONAL
      if (createDto.received_kg !== undefined && createDto.received_kg !== null && String(createDto.received_kg).trim() !== '') {
        const kg = parseFloat(createDto.received_kg);
        if (isNaN(kg) || kg <= 0) {
          throw new BadRequestException('Received KGs must be positive when provided');
        }
        receivedKgFormatted = kg.toFixed(3);
      }
    } else {
      // SAMPLE: Received KGs is required, Meters is optional (Preserve existing Sample workflow)
      if (!createDto.received_kg || isNaN(parseFloat(createDto.received_kg)) || parseFloat(createDto.received_kg) <= 0) {
        throw new BadRequestException('Received KGs is required and must be positive');
      }
      receivedKgFormatted = parseFloat(createDto.received_kg).toFixed(3);

      if (createDto.total_received_meters !== undefined && createDto.total_received_meters !== null && String(createDto.total_received_meters).trim() !== '') {
        const m = parseFloat(createDto.total_received_meters);
        if (isNaN(m) || m <= 0) {
          throw new BadRequestException('Total received meters must be positive when provided');
        }
        totalMeters = m.toFixed(3);
      }
    }

    let takas: number | null = null;
    if (createDto.received_takas !== undefined && createDto.received_takas !== null && String(createDto.received_takas).trim() !== '') {
      const parsedTakas = Number(createDto.received_takas);
      if (isNaN(parsedTakas) || !Number.isInteger(parsedTakas)) {
        throw new BadRequestException('Received Takas must be an integer');
      }
      takas = parsedTakas;
    }

    return await this.db.transaction(async (tx) => {
      try {
        const dateStr = this.formatDatePrefix();
        const userLotNumber = createDto.lot_number?.trim();
        let finalLotId: string;
        if (!userLotNumber) {
          const lotSeqResult = await tx.execute(sql`SELECT 'LOT-' || ${dateStr} || '-' || lpad(nextval('lot_id_seq')::text, 4, '0') as code`);
          const firstLotRow = (lotSeqResult && lotSeqResult[0]) ? (lotSeqResult[0] as any) : null;
          finalLotId = firstLotRow?.code || `LOT-${dateStr}-0001`;
        } else {
          finalLotId = userLotNumber;
          const newChallanNorm = (createDto.challan_number || '').trim().toLowerCase();
          const existing = await tx
            .select({
              id: inwardSchema.inward_lots.id,
              challan_number: inwardSchema.inward_lots.challan_number,
            })
            .from(inwardSchema.inward_lots)
            .where(
              and(
                eq(inwardSchema.inward_lots.customer_id, createDto.customer_id),
                or(
                  eq(inwardSchema.inward_lots.lot_id, userLotNumber),
                  eq(inwardSchema.inward_lots.lot_number, userLotNumber)
                )
              )
            );
          const hasDuplicate = (Array.isArray(existing) ? existing : []).some(
            (row) => (row.challan_number || '').trim().toLowerCase() === newChallanNorm
          );
          if (hasDuplicate) {
            throw new ConflictException(`Lot number "${userLotNumber}" already exists`);
          }
        }

        const sampleSeqResult = await tx.execute(sql`SELECT 'SMP-' || ${dateStr} || '-' || lpad(nextval('sample_id_seq')::text, 4, '0') as code`);
        const firstSampleRow = (sampleSeqResult && sampleSeqResult[0]) ? (sampleSeqResult[0] as any) : null;
        const generatedSampleId = firstSampleRow?.code || `SMP-${dateStr}-0001`;

        const lotPayload = {
          parent_lot_id: null,
          lot_id: finalLotId,
          sample_id: generatedSampleId,
          inward_type: createDto.inward_type,
          voucher_number: createDto.voucher_number || null,
          challan_number: createDto.challan_number?.trim() || null,
          lot_number: userLotNumber || finalLotId,
          customer_id: createDto.customer_id,
          weaver_id: createDto.weaver_id || null,
          quality_id: createDto.quality_id,
          remarks: createDto.remarks?.trim() || null,
          received_kg: receivedKgFormatted,
          received_takas: takas,
          total_received_meters: totalMeters,
          remaining_unassigned_meters: totalMeters,
          status: 'RECEIVED',
          created_by: userId,
        };

        const lotResult = await tx.insert(inwardSchema.inward_lots).values(lotPayload as any).returning();
        const newLot = lotResult[0];

        // Automatically create whole physical roll records (takas count) when takas > 0
        if (takas !== null && takas > 0) {
          const kgPerRoll = receivedKgFormatted ? (parseFloat(receivedKgFormatted) / takas).toFixed(3) : null;
          const metersPerRoll = totalMeters ? (parseFloat(totalMeters) / takas).toFixed(3) : null;

          for (let i = 1; i <= takas; i++) {
            const pieceNumber = i.toString();
            const barcode = `ROLL-${newLot.id}-${pieceNumber}`;
            await tx.insert(inwardSchema.inward_pieces).values({
              lot_id: newLot.id,
              piece_number: pieceNumber,
              gross_weight_kg: kgPerRoll,
              tare_weight_kg: '0.000',
              net_weight_kg: kgPerRoll,
              measured_length_m: metersPerRoll,
              barcode,
              status: 'ACTIVE',
              lineage_status: 'ACTIVE',
            } as any);
          }
        }

        // Transactional inventory RECEIPT creation
        await tx.insert(inventorySchema.inventory_movements).values({
          lot_id: newLot.id,
          piece_id: null,
          program_id: null,
          movement_type: 'RECEIPT',
          quantity_meters: totalMeters,
          quantity_kg: receivedKgFormatted,
          reference_type: 'INWARD_LOT',
          reference_id: newLot.id,
          created_by: userId,
        } as any);

        // Audit log
        await this.auditService.logTx(tx, {
          userId,
          action: 'CREATE_INWARD_LOT',
          entityType: 'inward_lots',
          entityId: newLot.id,
          newData: newLot,
        });

        return newLot;
      } catch (error: any) {
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Lot ID or code already exists');
        }
        throw error;
      }
    });
  }

  async createMultipleLots(createDto: CreateMultipleInwardLotsDto, userId: string) {
    if (!createDto.lots || createDto.lots.length === 0) {
      throw new BadRequestException('At least one inward lot row must be provided');
    }
    if (!createDto.customer_id) {
      throw new BadRequestException('Customer is required');
    }

    const isSample = createDto.inward_type === 'SAMPLE';

    // Pre-validate all rows
    let sumKg = 0;
    let hasAnyKg = false;
    let sumTakas = 0;
    let hasAnyTakas = false;
    let sumMeters = 0;
    let hasAnyMeters = false;

    for (let i = 0; i < createDto.lots.length; i++) {
      const row = createDto.lots[i];
      if (!row.quality_id) {
        throw new BadRequestException(`Row #${i + 1}: Fabric quality is required`);
      }

      if (row.received_takas !== undefined && row.received_takas !== null && String(row.received_takas).trim() !== '') {
        const takas = Number(row.received_takas);
        if (isNaN(takas) || !Number.isInteger(takas)) {
          throw new BadRequestException(`Row #${i + 1}: Received Takas must be an integer`);
        }
        hasAnyTakas = true;
        sumTakas += takas;
      }

      if (!isSample) {
        // MATERIAL_TRANSFER: Received Meters is mandatory
        if (!row.total_received_meters || isNaN(parseFloat(row.total_received_meters)) || parseFloat(row.total_received_meters) <= 0) {
          throw new BadRequestException(`Row #${i + 1}: Received meters is required and must be positive`);
        }
        const m = parseFloat(row.total_received_meters);
        hasAnyMeters = true;
        sumMeters += m;

        // Received KGs is optional
        if (row.received_kg !== undefined && row.received_kg !== null && String(row.received_kg).trim() !== '') {
          const kg = parseFloat(row.received_kg);
          if (isNaN(kg) || kg <= 0) {
            throw new BadRequestException(`Row #${i + 1}: Received KGs must be positive when provided`);
          }
          hasAnyKg = true;
          sumKg += kg;
        }
      } else {
        // SAMPLE: Received KGs is required, meters optional
        if (!row.received_kg || isNaN(parseFloat(row.received_kg)) || parseFloat(row.received_kg) <= 0) {
          throw new BadRequestException(`Row #${i + 1}: Received KGs is required and must be positive`);
        }
        hasAnyKg = true;
        sumKg += parseFloat(row.received_kg);

        if (row.total_received_meters !== undefined && row.total_received_meters !== null && String(row.total_received_meters).trim() !== '') {
          const m = parseFloat(row.total_received_meters);
          if (isNaN(m) || m <= 0) {
            throw new BadRequestException(`Row #${i + 1}: Total received meters must be positive when provided`);
          }
          hasAnyMeters = true;
          sumMeters += m;
        }
      }
    }

    // Check intra-submission duplicate lot numbers (scoped by challan)
    const seenUserLots = new Set<string>();
    const headerChallan = (createDto.lots[0]?.challan_number || '').trim().toLowerCase();
    if (createDto.lot_number?.trim()) {
      seenUserLots.add(`${createDto.lot_number.trim().toLowerCase()}::${headerChallan}`);
    }
    for (const row of createDto.lots) {
      const userLot = row.lot_number?.trim();
      if (userLot) {
        const rowChallan = (row.challan_number || '').trim().toLowerCase();
        const key = `${userLot.toLowerCase()}::${rowChallan}`;
        if (seenUserLots.has(key)) {
          throw new BadRequestException(`Duplicate Lot Number "${userLot}" in submission`);
        }
        seenUserLots.add(key);
      }
    }

    return await this.db.transaction(async (tx) => {
      try {
        const dateStr = this.formatDatePrefix();

        // 1. Generate Parent Receipt Code
        const receiptSeqResult = await tx.execute(sql`SELECT 'INW-' || ${dateStr} || '-' || lpad(nextval('inward_receipt_seq')::text, 4, '0') as code`);
        const firstReceiptRow = (receiptSeqResult && receiptSeqResult[0]) ? (receiptSeqResult[0] as any) : null;
        const generatedReceiptId = firstReceiptRow?.code || `INW-${dateStr}-0001`;

        const sampleSeqResult = await tx.execute(sql`SELECT 'SMP-' || ${dateStr} || '-' || lpad(nextval('sample_id_seq')::text, 4, '0') as code`);
        const firstSampleRow = (sampleSeqResult && sampleSeqResult[0]) ? (sampleSeqResult[0] as any) : null;
        const generatedSampleId = firstSampleRow?.code || `SMP-${dateStr}-0001`;

        const parentTotalMeters = hasAnyMeters ? sumMeters.toFixed(3) : (createDto.total_received_meters ? parseFloat(createDto.total_received_meters).toFixed(3) : null);
        const parentTotalKg = hasAnyKg ? sumKg.toFixed(3) : (createDto.received_kg ? parseFloat(createDto.received_kg).toFixed(3) : null);

        // Only inherit a child's lot number on the receipt header when there is a single child lot.
        // With several children, copying the first child's number made the receipt (and therefore
        // all of its children) match that lot number, breaking outward lot matching.
        const headerLotNumber =
          createDto.lot_number?.trim() ||
          (createDto.lots.length === 1 ? createDto.lots[0]?.lot_number?.trim() : null) ||
          null;
        const headerRemarks = createDto.remarks?.trim() || createDto.lots[0]?.remarks?.trim() || null;

        const parentTakas = hasAnyTakas
          ? sumTakas
          : (createDto.received_takas !== undefined && createDto.received_takas !== null && String(createDto.received_takas).trim() !== ''
              ? Number(createDto.received_takas)
              : null);

        // 2. Insert Parent Record (quality_id = null, parent_lot_id = null)
        const parentPayload = {
          parent_lot_id: null,
          lot_id: generatedReceiptId,
          sample_id: generatedSampleId,
          inward_type: createDto.inward_type,
          voucher_number: createDto.lots[0]?.voucher_number?.trim() || null,
          challan_number: createDto.challan_number?.trim() || createDto.lots[0]?.challan_number?.trim() || null,
          lot_number: headerLotNumber,
          customer_id: createDto.customer_id,
          weaver_id: createDto.weaver_id || null,
          quality_id: null,
          remarks: headerRemarks,
          received_kg: parentTotalKg,
          received_takas: parentTakas,
          total_received_meters: parentTotalMeters,
          remaining_unassigned_meters: parentTotalMeters,
          status: 'RECEIVED',
          created_by: userId,
        };

        const [parentLot] = await tx.insert(inwardSchema.inward_lots).values(parentPayload as any).returning();

        const createdChildren: any[] = [];

        for (const row of createDto.lots) {
          const userLotNumber = row.lot_number?.trim() || (createDto.lots.length === 1 && createDto.lot_number?.trim() ? createDto.lot_number.trim() : undefined);
          let finalLotId: string;
          if (!userLotNumber) {
            const lotSeqResult = await tx.execute(sql`SELECT 'LOT-' || ${dateStr} || '-' || lpad(nextval('lot_id_seq')::text, 4, '0') as code`);
            const firstLotRow = (lotSeqResult && lotSeqResult[0]) ? (lotSeqResult[0] as any) : null;
            finalLotId = firstLotRow?.code || `LOT-${dateStr}-0001`;
          } else {
            finalLotId = userLotNumber;
            const rowChallanNorm = (row.challan_number?.trim() || createDto.challan_number?.trim() || '').toLowerCase();
            const existing = await tx
              .select({
                id: inwardSchema.inward_lots.id,
                challan_number: inwardSchema.inward_lots.challan_number,
              })
              .from(inwardSchema.inward_lots)
              .where(
                and(
                  eq(inwardSchema.inward_lots.customer_id, createDto.customer_id),
                  ne(inwardSchema.inward_lots.id, parentLot.id),
                  or(
                    eq(inwardSchema.inward_lots.lot_id, userLotNumber),
                    eq(inwardSchema.inward_lots.lot_number, userLotNumber)
                  )
                )
              );
            const hasDuplicate = (Array.isArray(existing) ? existing : []).some(
              (ex) => (ex.challan_number || '').trim().toLowerCase() === rowChallanNorm
            );
            if (hasDuplicate) {
              throw new ConflictException(`Lot number "${userLotNumber}" already exists`);
            }
          }

        const childTakas = (row.received_takas !== undefined && row.received_takas !== null && String(row.received_takas).trim() !== '')
          ? Number(row.received_takas)
          : null;
        let childMeters: string | null = null;
        if (row.total_received_meters !== undefined && row.total_received_meters !== null && String(row.total_received_meters).trim() !== '') {
          childMeters = parseFloat(row.total_received_meters).toFixed(3);
        }

        let childKg: string | null = null;
        if (row.received_kg !== undefined && row.received_kg !== null && String(row.received_kg).trim() !== '') {
          childKg = parseFloat(row.received_kg).toFixed(3);
        }

        const childPayload = {
          parent_lot_id: parentLot.id,
          lot_id: finalLotId,
          sample_id: generatedSampleId,
          inward_type: createDto.inward_type,
          voucher_number: row.voucher_number?.trim() || row.reference_number?.trim() || null,
          challan_number: row.challan_number?.trim() || createDto.challan_number?.trim() || null,
          lot_number: userLotNumber || finalLotId,
          customer_id: createDto.customer_id,
          weaver_id: createDto.weaver_id || null,
          quality_id: row.quality_id,
          remarks: row.remarks?.trim() || headerRemarks || null,
          received_kg: childKg,
          received_takas: childTakas,
          total_received_meters: childMeters,
          remaining_unassigned_meters: childMeters,
          status: 'RECEIVED',
          created_by: userId,
        };

        const [childLot] = await tx.insert(inwardSchema.inward_lots).values(childPayload as any).returning();

        // Auto-create whole physical rolls for child lot when childTakas > 0
        if (childTakas !== null && childTakas > 0) {
          const kgPerRoll = childKg ? (parseFloat(childKg) / childTakas).toFixed(3) : null;
          const metersPerRoll = childMeters ? (parseFloat(childMeters) / childTakas).toFixed(3) : null;

          for (let i = 1; i <= childTakas; i++) {
            const pieceNumber = i.toString();
            const barcode = `ROLL-${childLot.id}-${pieceNumber}`;
            await tx.insert(inwardSchema.inward_pieces).values({
              lot_id: childLot.id,
              piece_number: pieceNumber,
              gross_weight_kg: kgPerRoll,
              tare_weight_kg: '0.000',
              net_weight_kg: kgPerRoll,
              measured_length_m: metersPerRoll,
              barcode,
              status: 'ACTIVE',
              lineage_status: 'ACTIVE',
            } as any);
          }
        }

        // Transactional inventory RECEIPT creation for CHILD LOT ONLY
        await tx.insert(inventorySchema.inventory_movements).values({
          lot_id: childLot.id,
          piece_id: null,
          program_id: null,
          movement_type: 'RECEIPT',
          quantity_meters: childMeters,
          quantity_kg: childKg,
          reference_type: 'INWARD_LOT',
          reference_id: childLot.id,
          created_by: userId,
        } as any);

        // Audit log for child
        await this.auditService.logTx(tx, {
          userId,
          action: 'CREATE_INWARD_LOT',
          entityType: 'inward_lots',
          entityId: childLot.id,
          newData: childLot,
        });

        createdChildren.push(childLot);
      }

      // Audit log for parent
      await this.auditService.logTx(tx, {
        userId,
        action: 'CREATE_PARENT_INWARD',
        entityType: 'inward_lots',
        entityId: parentLot.id,
        newData: { ...parentLot, childrenCount: createdChildren.length },
      });

        return {
          ...parentLot,
          id: parentLot.id,
          parent: parentLot,
          children: createdChildren,
        };
      } catch (error: any) {
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Lot Number or ID already exists');
        }
        throw error;
      }
    });
  }

  async importExcelLots(dto: ImportExcelLotsDto, userId: string) {
    if (!dto.lots || dto.lots.length === 0) {
      throw new BadRequestException('At least one inward lot row must be provided for import');
    }

    // 0. Pre-check candidate Lot ID / Lot Number against inward_lots table
    const candidateLotIds = Array.from(
      new Set(
        dto.lots
          .map((r) => (r.lot_id?.trim() || r.lot_number?.trim() || ''))
          .filter((id) => id.length > 0)
      )
    );

    const existingDbLotKeys = new Set<string>();
    const existingDbLotMap = new Map<string, string>(); // composite key -> display casing

    if (candidateLotIds.length > 0) {
      const chunkSize = 500;
      for (let i = 0; i < candidateLotIds.length; i += chunkSize) {
        const chunk = candidateLotIds.slice(i, i + chunkSize);
        const chunkLower = chunk.map((c) => c.toLowerCase());

        const matches = await this.db
          .select({
            customer_id: inwardSchema.inward_lots.customer_id,
            lot_id: inwardSchema.inward_lots.lot_id,
            lot_number: inwardSchema.inward_lots.lot_number,
            challan_number: inwardSchema.inward_lots.challan_number,
          })
          .from(inwardSchema.inward_lots)
          .where(
            or(
              inArray(sql`LOWER(TRIM(${inwardSchema.inward_lots.lot_id}))`, chunkLower),
              inArray(sql`LOWER(TRIM(${inwardSchema.inward_lots.lot_number}))`, chunkLower)
            )
          );

        for (const m of matches) {
          const custKey = m.customer_id ? m.customer_id.trim().toLowerCase() : '';
          const challanNorm = (m.challan_number || '').trim().toLowerCase();
          if (m.lot_id) {
            const norm = m.lot_id.trim().toLowerCase();
            if (custKey) {
              const compKey = `${custKey}::${norm}::${challanNorm}`;
              existingDbLotKeys.add(compKey);
              if (!existingDbLotMap.has(compKey)) existingDbLotMap.set(compKey, m.lot_id.trim());
            } else if (m.customer_id === undefined) {
              existingDbLotKeys.add(`*::${norm}::${challanNorm}`);
              existingDbLotKeys.add(`*::${norm}::*`);
              if (!existingDbLotMap.has(`*::${norm}::${challanNorm}`)) existingDbLotMap.set(`*::${norm}::${challanNorm}`, m.lot_id.trim());
              if (!existingDbLotMap.has(`*::${norm}::*`)) existingDbLotMap.set(`*::${norm}::*`, m.lot_id.trim());
            }
          }
          if (m.lot_number) {
            const norm = m.lot_number.trim().toLowerCase();
            if (custKey) {
              const compKey = `${custKey}::${norm}::${challanNorm}`;
              existingDbLotKeys.add(compKey);
              if (!existingDbLotMap.has(compKey)) existingDbLotMap.set(compKey, m.lot_number.trim());
            } else if (m.customer_id === undefined) {
              existingDbLotKeys.add(`*::${norm}::${challanNorm}`);
              existingDbLotKeys.add(`*::${norm}::*`);
              if (!existingDbLotMap.has(`*::${norm}::${challanNorm}`)) existingDbLotMap.set(`*::${norm}::${challanNorm}`, m.lot_number.trim());
              if (!existingDbLotMap.has(`*::${norm}::*`)) existingDbLotMap.set(`*::${norm}::*`, m.lot_number.trim());
            }
          }
        }
      }
    }

    // Partition dto.lots into skippedEntries vs rowsToImport
    const skippedEntries: Array<{ lot_id: string; reason: string }> = [];
    const skippedLotSet = new Set<string>();
    const acceptedBatchLotKeys = new Set<string>();
    const rowsToImport: ImportedLotRowDto[] = [];

    for (let i = 0; i < dto.lots.length; i++) {
      const row = dto.lots[i];
      const customerId = (row.customer_id || '').trim().toLowerCase();
      const lotId = (row.lot_id?.trim() || row.lot_number?.trim() || '');
      const lotIdLower = lotId.toLowerCase();
      const challanNorm = (row.challan_number || '').trim().toLowerCase();
      const compositeKey = `${customerId}::${lotIdLower}::${challanNorm}`;

      if (lotId && customerId) {
        const isDuplicateInDb =
          existingDbLotKeys.has(compositeKey) ||
          existingDbLotKeys.has(`*::${lotIdLower}::${challanNorm}`) ||
          existingDbLotKeys.has(`*::${lotIdLower}::*`);
        const isDuplicateInBatch = acceptedBatchLotKeys.has(compositeKey);

        if (isDuplicateInDb || isDuplicateInBatch) {
          // Duplicate in DB for this customer+challan or duplicate within current batch -> SKIP
          if (!skippedLotSet.has(compositeKey)) {
            skippedLotSet.add(compositeKey);
            skippedEntries.push({
              lot_id:
                existingDbLotMap.get(compositeKey) ||
                existingDbLotMap.get(`*::${lotIdLower}::${challanNorm}`) ||
                existingDbLotMap.get(`*::${lotIdLower}::*`) ||
                lotId,
              reason: 'Already exists',
            });
          }
          continue;
        }
        acceptedBatchLotKeys.add(compositeKey);
      }

      rowsToImport.push(row);
    }

    // If all rows were duplicates/skipped, complete successfully with Imported = 0
    if (rowsToImport.length === 0) {
      return {
        success: true,
        message: `Import completed. 0 lots imported, ${skippedEntries.length} lot(s) skipped because they already exist.`,
        importedLotsCount: 0,
        skippedCount: skippedEntries.length,
        skippedEntries,
        errorCount: 0,
        receiptsCount: 0,
        rollsCount: 0,
        parentReceipts: [],
      };
    }

    // 1. Authoritative Backend Validation of rows to import
    const customerIds = new Set<string>();
    const weaverIds = new Set<string>();
    const qualityIds = new Set<string>();
    const colorIds = new Set<string>();
    const intraFileKeys = new Set<string>();

    for (let i = 0; i < rowsToImport.length; i++) {
      const row = rowsToImport[i];
      const rowNum = i + 1;

      if (!row.customer_id) {
        throw new BadRequestException(`Row #${rowNum}: Customer is required`);
      }
      customerIds.add(row.customer_id);

      if (row.weaver_id) {
        weaverIds.add(row.weaver_id);
      }

      if (!row.quality_id) {
        throw new BadRequestException(`Row #${rowNum}: Fabric Quality is required`);
      }
      qualityIds.add(row.quality_id);

      if (row.color_id) {
        colorIds.add(row.color_id);
      }

      // Validate import_date (if provided, otherwise defaults safely)
      this.parseAndValidateImportDate(row.import_date, rowNum);

      // Validate group_code if provided
      if (row.group_code && row.group_code.trim().length > 64) {
        throw new BadRequestException(`Row #${rowNum}: Group Code cannot exceed 64 characters`);
      }

      // Received Meters is mandatory and must be positive
      if (!row.total_received_meters || isNaN(parseFloat(row.total_received_meters)) || parseFloat(row.total_received_meters) <= 0) {
        throw new BadRequestException(`Row #${rowNum}: Received meters is required and must be positive`);
      }

      // Received Takas is optional, must be an integer if provided
      if (row.received_takas !== undefined && row.received_takas !== null && String(row.received_takas).trim() !== '') {
        const takas = Number(row.received_takas);
        if (isNaN(takas) || !Number.isInteger(takas)) {
          throw new BadRequestException(`Row #${rowNum}: Received Takas must be an integer`);
        }
      }

      // Received KGs is optional but must be positive if provided
      if (row.received_kg !== undefined && row.received_kg !== null && String(row.received_kg).trim() !== '') {
        const kg = parseFloat(row.received_kg);
        if (isNaN(kg) || kg <= 0) {
          throw new BadRequestException(`Row #${rowNum}: Received KGs must be positive when provided`);
        }
      }

      // GLM is optional but must be positive if provided
      if (row.glm !== undefined && row.glm !== null && String(row.glm).trim() !== '') {
        const glmVal = parseFloat(row.glm);
        if (isNaN(glmVal) || glmVal <= 0) {
          throw new BadRequestException(`Row #${rowNum}: GLM must be positive when provided`);
        }
      }

      // Intra-file duplicate check: if customer, challan, and lot number are present
      const challanNorm = (row.challan_number || '').trim().toLowerCase();
      const lotNumNorm = (row.lot_number || '').trim().toLowerCase();
      if (challanNorm && lotNumNorm) {
        const dupKey = `${row.customer_id}|${challanNorm}|${lotNumNorm}`;
        if (intraFileKeys.has(dupKey)) {
          throw new ConflictException(`Duplicate lot detected within file: Customer, Challan (${row.challan_number}), and Lot (${row.lot_number}) combination is repeated at Row #${rowNum}`);
        }
        intraFileKeys.add(dupKey);
      }
    }

    // 2. Validate Master Data Existence against DB
    if (customerIds.size > 0) {
      const dbCusts = await this.db.select({ id: mastersSchema.customers.id }).from(mastersSchema.customers).where(inArray(mastersSchema.customers.id, Array.from(customerIds)));
      const validCustIds = new Set(dbCusts.map((c) => c.id));
      for (const cid of customerIds) {
        if (!validCustIds.has(cid)) {
          throw new BadRequestException(`Customer with ID "${cid}" does not exist in master data`);
        }
      }
    }

    if (weaverIds.size > 0) {
      const dbWeavers = await this.db.select({ id: mastersSchema.weavers.id }).from(mastersSchema.weavers).where(inArray(mastersSchema.weavers.id, Array.from(weaverIds)));
      const validWeaverIds = new Set(dbWeavers.map((w) => w.id));
      for (const wid of weaverIds) {
        if (!validWeaverIds.has(wid)) {
          throw new BadRequestException(`Weaver with ID "${wid}" does not exist in master data`);
        }
      }
    }

    if (qualityIds.size > 0) {
      const dbQualities = await this.db
        .select({
          id: mastersSchema.qualities.id,
          quality_name: mastersSchema.qualities.quality_name,
          customer_scope: mastersSchema.qualities.customer_scope,
          is_active: mastersSchema.qualities.is_active,
        })
        .from(mastersSchema.qualities)
        .where(inArray(mastersSchema.qualities.id, Array.from(qualityIds)));

      const qualityMap = new Map(dbQualities.map((q) => [q.id, q]));
      for (const qid of qualityIds) {
        if (!qualityMap.has(qid)) {
          throw new BadRequestException(`Fabric Quality with ID "${qid}" does not exist in master data`);
        }
        if (qualityMap.get(qid)!.is_active === false) {
          throw new BadRequestException(`Fabric Quality "${qualityMap.get(qid)!.quality_name}" is deactivated`);
        }
      }

      // Check customer-specific assignments
      const customerSpecificQualityIds = dbQualities
        .filter((q) => q.customer_scope === 'CUSTOMER_SPECIFIC')
        .map((q) => q.id);

      const qualityCustomerAssignments = new Set<string>();
      if (customerSpecificQualityIds.length > 0) {
        const assignments = await this.db
          .select({
            quality_id: mastersSchema.quality_customers.quality_id,
            customer_id: mastersSchema.quality_customers.customer_id,
          })
          .from(mastersSchema.quality_customers)
          .where(inArray(mastersSchema.quality_customers.quality_id, customerSpecificQualityIds));

        for (const a of assignments) {
          qualityCustomerAssignments.add(`${a.quality_id}::${a.customer_id}`);
        }
      }

      // Authoritatively enforce: Quality must be GLOBAL or assigned to row.customer_id
      for (let i = 0; i < rowsToImport.length; i++) {
        const row = rowsToImport[i];
        const rowNum = i + 1;
        const q = qualityMap.get(row.quality_id);
        if (!q) continue;

        if (q.customer_scope === 'CUSTOMER_SPECIFIC') {
          const isAssigned = qualityCustomerAssignments.has(`${row.quality_id}::${row.customer_id}`);
          if (!isAssigned) {
            throw new BadRequestException(
              `Row #${rowNum}: Fabric Quality "${q.quality_name}" is customer-specific and is not assigned to the selected customer.`
            );
          }
        }
      }
    }

    if (colorIds.size > 0) {
      const dbColors = await this.db
        .select({ id: mastersSchema.colors.id })
        .from(mastersSchema.colors)
        .where(inArray(mastersSchema.colors.id, Array.from(colorIds)));
      const validColorIds = new Set(dbColors.map((c) => c.id));
      for (const cid of colorIds) {
        if (!validColorIds.has(cid)) {
          throw new BadRequestException(`Color with ID "${cid}" does not exist in master data`);
        }
      }
    }

    // 2. Each valid Excel row represents ONE independent inward lot (no grouping by Challan Number)
    const groups: Array<{ challan_number: string | null; customer_id: string; weaver_id: string | null; rows: ImportedLotRowDto[] }> = [];

    for (let i = 0; i < rowsToImport.length; i++) {
      const row = rowsToImport[i];
      const challanTrim = (row.challan_number || '').trim();
      groups.push({
        challan_number: challanTrim || null,
        customer_id: row.customer_id,
        weaver_id: row.weaver_id || null,
        rows: [row],
      });
    }

    // 5. Execute single all-or-nothing database transaction
    return await this.db.transaction(async (tx) => {
      const createdParentLots: any[] = [];
      let totalCreatedLots = 0;
      let totalCreatedPieces = 0;

      for (const group of groups) {
        // Group totals
        let sumTakas = 0;
        let hasAnyTakas = false;
        let sumMeters = 0;
        let sumKg = 0;
        let hasAnyKg = false;

        for (const row of group.rows) {
          if (row.received_takas !== undefined && row.received_takas !== null && String(row.received_takas).trim() !== '') {
            hasAnyTakas = true;
            sumTakas += Number(row.received_takas);
          }
          sumMeters += parseFloat(row.total_received_meters);
          if (row.received_kg !== undefined && row.received_kg !== null && String(row.received_kg).trim() !== '') {
            hasAnyKg = true;
            sumKg += parseFloat(row.received_kg);
          }
        }

        // Parent import date and group code
        const parentDateInfo = this.parseAndValidateImportDate(group.rows[0]?.import_date);
        const parentDate = parentDateInfo.date;
        const parentDateStr = parentDateInfo.dateStr;
        const parentGroupCode = group.rows.find((r) => r.group_code?.trim())?.group_code?.trim() || null;

        // Generate Parent Receipt Code
        const receiptSeqResult = await tx.execute(sql`SELECT 'INW-' || ${parentDateStr} || '-' || lpad(nextval('inward_receipt_seq')::text, 4, '0') as code`);
        const firstReceiptRow = (receiptSeqResult && receiptSeqResult[0]) ? (receiptSeqResult[0] as any) : null;
        const generatedReceiptId = firstReceiptRow?.code || `INW-${parentDateStr}-0001`;

        const sampleSeqResult = await tx.execute(sql`SELECT 'SMP-' || ${parentDateStr} || '-' || lpad(nextval('sample_id_seq')::text, 4, '0') as code`);
        const firstSampleRow = (sampleSeqResult && sampleSeqResult[0]) ? (sampleSeqResult[0] as any) : null;
        const generatedSampleId = firstSampleRow?.code || `SMP-${parentDateStr}-0001`;

        const parentTotalMeters = sumMeters.toFixed(3);
        const parentTotalKg = hasAnyKg ? sumKg.toFixed(3) : null;

        // Insert Parent Record
        const parentPayload = {
          parent_lot_id: null,
          lot_id: generatedReceiptId,
          sample_id: generatedSampleId,
          inward_type: 'MATERIAL_TRANSFER',
          voucher_number: null,
          challan_number: group.challan_number || group.rows[0]?.challan_number?.trim() || null,
          lot_number: group.rows.length === 1 ? (group.rows[0]?.lot_number?.trim() || null) : null,
          group_code: parentGroupCode,
          inward_date: parentDate,
          customer_id: group.rows[0]?.customer_id,
          weaver_id: group.rows[0]?.weaver_id || null,
          quality_id: null,
          color_id: null,
          glm: null,
          description: group.rows[0]?.description?.trim() || null,
          remarks: group.rows[0]?.remarks?.trim() || group.rows[0]?.description?.trim() || null,
          received_kg: parentTotalKg,
          received_takas: hasAnyTakas ? sumTakas : null,
          total_received_meters: parentTotalMeters,
          remaining_unassigned_meters: parentTotalMeters,
          status: 'RECEIVED',
          created_by: userId,
          created_at: parentDate,
        };

        const [parentLot] = await tx.insert(inwardSchema.inward_lots).values(parentPayload as any).returning();

        const createdChildren: any[] = [];

        for (const row of group.rows) {
          const childDateInfo = this.parseAndValidateImportDate(row.import_date);
          const childDate = childDateInfo.date;
          const childDateStr = childDateInfo.dateStr;
          const childGroupCode = row.group_code?.trim() || null;

          const userLotNumber = row.lot_number?.trim() || null;
          let finalLotId = (row.lot_id?.trim() || userLotNumber);
          if (!finalLotId) {
            const lotSeqResult = await tx.execute(sql`SELECT 'LOT-' || ${childDateStr} || '-' || lpad(nextval('lot_id_seq')::text, 4, '0') as code`);
            const firstLotRow = (lotSeqResult && lotSeqResult[0]) ? (lotSeqResult[0] as any) : null;
            finalLotId = firstLotRow?.code || `LOT-${childDateStr}-0001`;
          }

          const childTakas = (row.received_takas !== undefined && row.received_takas !== null && String(row.received_takas).trim() !== '')
            ? Number(row.received_takas)
            : null;
          const childMeters = parseFloat(row.total_received_meters).toFixed(3);
          const childKg = (row.received_kg !== undefined && row.received_kg !== null && String(row.received_kg).trim() !== '')
            ? parseFloat(row.received_kg).toFixed(3)
            : null;
          const childGlm = (row.glm !== undefined && row.glm !== null && String(row.glm).trim() !== '')
            ? parseFloat(row.glm).toFixed(2)
            : null;
          const childDesc = row.description?.trim() || null;

          const childPayload = {
            parent_lot_id: parentLot.id,
            lot_id: finalLotId,
            sample_id: generatedSampleId,
            inward_type: 'MATERIAL_TRANSFER',
            voucher_number: null,
            challan_number: row.challan_number?.trim() || group.challan_number || null,
            lot_number: userLotNumber || finalLotId,
            group_code: childGroupCode,
            inward_date: childDate,
            customer_id: row.customer_id,
            weaver_id: row.weaver_id || null,
            quality_id: row.quality_id,
            color_id: null,
            glm: childGlm,
            description: childDesc,
            remarks: row.remarks?.trim() || childDesc || null,
            received_kg: childKg,
            received_takas: childTakas,
            total_received_meters: childMeters,
            remaining_unassigned_meters: childMeters,
            status: 'RECEIVED',
            created_by: userId,
            created_at: childDate,
          };

          const [childLot] = await tx.insert(inwardSchema.inward_lots).values(childPayload as any).returning();

          // Auto-create whole physical rolls for child lot when childTakas > 0
          if (childTakas !== null && childTakas > 0) {
            const kgPerRoll = childKg ? (parseFloat(childKg) / childTakas).toFixed(3) : null;
            const metersPerRoll = (parseFloat(childMeters) / childTakas).toFixed(3);

            for (let i = 1; i <= childTakas; i++) {
              const pieceNumber = i.toString();
              const barcode = `ROLL-${childLot.id}-${pieceNumber}`;
              await tx.insert(inwardSchema.inward_pieces).values({
                lot_id: childLot.id,
                piece_number: pieceNumber,
                gross_weight_kg: kgPerRoll,
                tare_weight_kg: '0.000',
                net_weight_kg: kgPerRoll,
                measured_length_m: metersPerRoll,
                barcode,
                status: 'ACTIVE',
                lineage_status: 'ACTIVE',
                created_at: childDate,
              } as any);
              totalCreatedPieces++;
            }
          }

          // Transactional inventory RECEIPT creation for CHILD LOT ONLY
          await tx.insert(inventorySchema.inventory_movements).values({
            lot_id: childLot.id,
            piece_id: null,
            program_id: null,
            movement_type: 'RECEIPT',
            quantity_meters: childMeters,
            quantity_kg: childKg,
            reference_type: 'INWARD_LOT',
            reference_id: childLot.id,
            created_by: userId,
            created_at: childDate,
          } as any);

          // Audit log for child
          await this.auditService.logTx(tx, {
            userId,
            action: 'CREATE_INWARD_LOT',
            entityType: 'inward_lots',
            entityId: childLot.id,
            newData: childLot,
          });

          createdChildren.push(childLot);
          totalCreatedLots++;
        }

        // Audit log for parent
        await this.auditService.logTx(tx, {
          userId,
          action: 'CREATE_PARENT_INWARD',
          entityType: 'inward_lots',
          entityId: parentLot.id,
          newData: { ...parentLot, childrenCount: createdChildren.length },
        });

        createdParentLots.push({
          ...parentLot,
          children: createdChildren,
        });
      }

      return {
        success: true,
        message: `Successfully imported ${totalCreatedLots} inward lots across ${createdParentLots.length} receipt group(s) with ${totalCreatedPieces} physical rolls created.${skippedEntries.length > 0 ? ` (${skippedEntries.length} lot(s) skipped — already exist)` : ''}`,
        importedLotsCount: totalCreatedLots,
        skippedCount: skippedEntries.length,
        skippedEntries,
        errorCount: 0,
        receiptsCount: createdParentLots.length,
        rollsCount: totalCreatedPieces,
        parentReceipts: createdParentLots,
      };
    });
  }

  private async attachChildrenToParents(parents: any[], filterQualityId?: string) {
    if (parents.length === 0) return [];

    const parentIds = parents.map((p) => p.id);
    const childConditions: any[] = [
      sql`${inwardSchema.inward_lots.parent_lot_id} IS NOT NULL`,
      inArray(inwardSchema.inward_lots.parent_lot_id, parentIds),
    ];

    const allChildren = await this.db
      .select({
        id: inwardSchema.inward_lots.id,
        parent_lot_id: inwardSchema.inward_lots.parent_lot_id,
        lot_id: inwardSchema.inward_lots.lot_id,
        customer_id: inwardSchema.inward_lots.customer_id,
        weaver_id: inwardSchema.inward_lots.weaver_id,
        quality_id: inwardSchema.inward_lots.quality_id,
        color_id: inwardSchema.inward_lots.color_id,
        glm: inwardSchema.inward_lots.glm,
        description: inwardSchema.inward_lots.description,
        remarks: inwardSchema.inward_lots.remarks,
        voucher_number: inwardSchema.inward_lots.voucher_number,
        challan_number: inwardSchema.inward_lots.challan_number,
        lot_number: inwardSchema.inward_lots.lot_number,
        group_code: inwardSchema.inward_lots.group_code,
        inward_date: inwardSchema.inward_lots.inward_date,
        received_kg: inwardSchema.inward_lots.received_kg,
        received_takas: inwardSchema.inward_lots.received_takas,
        total_received_meters: inwardSchema.inward_lots.total_received_meters,
        remaining_unassigned_meters: inwardSchema.inward_lots.remaining_unassigned_meters,
        status: inwardSchema.inward_lots.status,
        outward_status: inwardSchema.inward_lots.outward_status,
        quality_name: mastersSchema.qualities.quality_name,
        quality_code: mastersSchema.qualities.quality_code,
        color_name: mastersSchema.colors.color_name,
        color_code: mastersSchema.colors.color_code,
        total_outward_meters: sql<string>`COALESCE((SELECT SUM(outward_meters) FROM lot_outward_transactions WHERE lot_id = ${inwardSchema.inward_lots.id}), 0)::text`,
      })
      .from(inwardSchema.inward_lots)
      .leftJoin(mastersSchema.qualities, eq(inwardSchema.inward_lots.quality_id, mastersSchema.qualities.id))
      .leftJoin(mastersSchema.colors, eq(inwardSchema.inward_lots.color_id, mastersSchema.colors.id))
      .where(and(...childConditions));

    const childrenByParent = new Map<string, any[]>();
    for (const c of allChildren) {
      if (c.parent_lot_id) {
        const arr = childrenByParent.get(c.parent_lot_id) || [];
        const childReceivedM = c.total_received_meters ? parseFloat(c.total_received_meters) : 0;
        const childOutwardM = c.total_outward_meters ? parseFloat(c.total_outward_meters) : 0;
        const childRemM = Math.max(0, childReceivedM - childOutwardM);
        const isChildFullyOutwarded = c.outward_status === 'FULLY_OUTWARDED' || childRemM <= 0.001;

        arr.push({
          ...c,
          outwarded_meters: childOutwardM.toFixed(3),
          remaining_outward_meters: childRemM.toFixed(3),
          is_fully_outwarded: isChildFullyOutwarded,
        });
        childrenByParent.set(c.parent_lot_id, arr);
      }
    }

    const results: any[] = [];
    for (const p of parents) {
      const children = childrenByParent.get(p.id) || [];
      if (children.length > 0) {
        const qualityNames = Array.from(new Set(children.map((c) => c.quality_name).filter(Boolean)));
        const challanList = Array.from(new Set(children.map((c) => c.challan_number).filter(Boolean)));
        const lotNumList = Array.from(new Set(children.map((c) => c.lot_number).filter(Boolean)));
        const childLotIds = Array.from(new Set(children.map((c) => c.lot_id).filter(Boolean)));
        const resolvedChallan = p.challan_number || (challanList.length > 0 ? challanList.join(', ') : null);
        const resolvedLotNum = p.lot_number || (lotNumList.length > 0 ? lotNumList.join(', ') : null);
        const groupCodeList = Array.from(new Set(children.map((c) => c.group_code).filter(Boolean)));
        const resolvedGroupCode = p.group_code || (groupCodeList.length > 0 ? groupCodeList.join(', ') : null);
        const primaryLotId = childLotIds.length === 1 ? childLotIds[0] : (childLotIds.length > 1 ? childLotIds.join(', ') : p.lot_id);
        const remainingSum = children.reduce((sum, c) => sum + (c.remaining_unassigned_meters ? parseFloat(c.remaining_unassigned_meters) : 0), 0);
        let parentOutwardStatus = 'AVAILABLE';
        if (children.length > 0) {
          if (children.every((c) => c.outward_status === 'FULLY_OUTWARDED')) {
            parentOutwardStatus = 'FULLY_OUTWARDED';
          } else if (children.some((c) => c.outward_status === 'PARTIALLY_OUTWARDED' || c.outward_status === 'FULLY_OUTWARDED')) {
            parentOutwardStatus = 'PARTIALLY_OUTWARDED';
          }
        }
        results.push({
          ...p,
          is_parent: true,
          display_lot_id: primaryLotId,
          child_lot_ids: childLotIds,
          receipt_id: p.lot_id,
          challan_number: resolvedChallan,
          lot_number: resolvedLotNum,
          group_code: resolvedGroupCode,
          quality_lots_count: children.length,
          qualities_summary: qualityNames.join(', '),
          remaining_unassigned_meters: p.total_received_meters ? remainingSum.toFixed(3) : null,
          outward_status: children.length > 0 ? parentOutwardStatus : (p.outward_status || 'AVAILABLE'),
          children,
        });
      } else if (p.quality_id !== null) {
        if (filterQualityId && p.quality_id !== filterQualityId) {
          continue;
        }
        results.push({
          ...p,
          is_parent: false,
          display_lot_id: p.lot_id,
          child_lot_ids: [p.lot_id],
          receipt_id: p.lot_id,
          quality_lots_count: 1,
          qualities_summary: p.quality_name || 'N/A',
          children: [],
        });
      }
    }

    return results;
  }

  async findAllLots(
    queryOrType?: InwardQueryDto | string,
    customerId?: string,
    qualityId?: string,
    weaverId?: string,
  ) {
    let query: InwardQueryDto;
    if (typeof queryOrType === 'string' || !queryOrType) {
      query = {
        type: queryOrType,
        customer_id: customerId,
        quality_id: qualityId,
        weaver_id: weaverId,
        all: 'true',
      };
    } else {
      query = queryOrType;
    }

    const conditions: any[] = [sql`${inwardSchema.inward_lots.parent_lot_id} IS NULL`];
    if (query.type) {
      const normalized = query.type.toUpperCase() === 'MATERIAL' ? 'MATERIAL_TRANSFER' : query.type.toUpperCase();
      conditions.push(eq(inwardSchema.inward_lots.inward_type, normalized));
    }
    const isUuid = (val: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

    const custFilter = query.customer_id || (query as any).customer;
    if (custFilter && custFilter !== 'ALL') {
      const trimmed = custFilter.trim();
      if (isUuid(trimmed)) {
        conditions.push(eq(inwardSchema.inward_lots.customer_id, trimmed));
      } else {
        const s = `%${trimmed.toLowerCase()}%`;
        conditions.push(sql`${inwardSchema.inward_lots.customer_id} IN (SELECT id FROM customers WHERE LOWER(company_name) LIKE ${s} OR LOWER(customer_code) LIKE ${s})`);
      }
    }

    const weaverFilter = query.weaver_id || (query as any).weaver;
    if (weaverFilter && weaverFilter !== 'ALL') {
      const trimmed = weaverFilter.trim();
      if (trimmed === 'UNASSIGNED') {
        conditions.push(sql`${inwardSchema.inward_lots.weaver_id} IS NULL`);
      } else if (isUuid(trimmed)) {
        conditions.push(eq(inwardSchema.inward_lots.weaver_id, trimmed));
      } else {
        const s = `%${trimmed.toLowerCase()}%`;
        conditions.push(sql`${inwardSchema.inward_lots.weaver_id} IN (SELECT id FROM weavers WHERE LOWER(weaver_name) LIKE ${s} OR LOWER(weaver_code) LIKE ${s})`);
      }
    }

    if (query.status && query.status !== 'ALL') {
      conditions.push(eq(inwardSchema.inward_lots.status, query.status));
    }

    if (query.outward_status && query.outward_status !== 'ALL') {
      conditions.push(
        sql`(${inwardSchema.inward_lots.outward_status} = ${query.outward_status} OR ${inwardSchema.inward_lots.id} IN (
          SELECT parent_lot_id FROM inward_lots WHERE outward_status = ${query.outward_status} AND parent_lot_id IS NOT NULL
        ))`
      );
    }

    const qualFilter = query.quality_id || (query as any).quality;
    if (qualFilter && qualFilter !== 'ALL') {
      const trimmed = qualFilter.trim();
      if (isUuid(trimmed)) {
        conditions.push(
          sql`(${inwardSchema.inward_lots.quality_id} = ${trimmed} OR ${inwardSchema.inward_lots.id} IN (
            SELECT parent_lot_id FROM inward_lots WHERE quality_id = ${trimmed} AND parent_lot_id IS NOT NULL
          ))`
        );
      } else {
        const s = `%${trimmed.toLowerCase()}%`;
        conditions.push(
          sql`(${inwardSchema.inward_lots.quality_id} IN (SELECT id FROM qualities WHERE LOWER(quality_name) LIKE ${s} OR LOWER(quality_code) LIKE ${s}) OR ${inwardSchema.inward_lots.id} IN (
            SELECT parent_lot_id FROM inward_lots WHERE quality_id IN (SELECT id FROM qualities WHERE LOWER(quality_name) LIKE ${s} OR LOWER(quality_code) LIKE ${s}) AND parent_lot_id IS NOT NULL
          ))`
        );
      }
    }
    if (query.search && query.search.trim()) {
      const s = `%${query.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`(
          LOWER(${inwardSchema.inward_lots.lot_id}) LIKE ${s} OR
          LOWER(COALESCE(${inwardSchema.inward_lots.voucher_number}, '')) LIKE ${s} OR
          LOWER(COALESCE(${inwardSchema.inward_lots.challan_number}, '')) LIKE ${s} OR
          LOWER(COALESCE(${inwardSchema.inward_lots.lot_number}, '')) LIKE ${s} OR
          LOWER(COALESCE(${inwardSchema.inward_lots.group_code}, '')) LIKE ${s} OR
          LOWER(COALESCE(${inwardSchema.inward_lots.sample_id}, '')) LIKE ${s} OR
          LOWER(COALESCE(${inwardSchema.inward_lots.description}, '')) LIKE ${s} OR
          ${inwardSchema.inward_lots.customer_id} IN (SELECT id FROM customers WHERE LOWER(company_name) LIKE ${s} OR LOWER(customer_code) LIKE ${s}) OR
          ${inwardSchema.inward_lots.weaver_id} IN (SELECT id FROM weavers WHERE LOWER(weaver_name) LIKE ${s} OR LOWER(weaver_code) LIKE ${s}) OR
          ${inwardSchema.inward_lots.quality_id} IN (SELECT id FROM qualities WHERE LOWER(quality_name) LIKE ${s} OR LOWER(quality_code) LIKE ${s}) OR
          ${inwardSchema.inward_lots.id} IN (
            SELECT parent_lot_id FROM inward_lots
            WHERE parent_lot_id IS NOT NULL AND (
              LOWER(lot_id) LIKE ${s} OR
              LOWER(COALESCE(lot_number, '')) LIKE ${s} OR
              LOWER(COALESCE(challan_number, '')) LIKE ${s} OR
              LOWER(COALESCE(group_code, '')) LIKE ${s} OR
              quality_id IN (SELECT id FROM qualities WHERE LOWER(quality_name) LIKE ${s} OR LOWER(quality_code) LIKE ${s})
            )
          )
        )`
      );
    }

    const whereClause = and(...conditions);

    // If unpaginated requested (e.g. all === 'true')
    if (query.all === 'true' || query.all === true) {
      const parents = await this.db
        .select({
          id: inwardSchema.inward_lots.id,
          parent_lot_id: inwardSchema.inward_lots.parent_lot_id,
          lot_id: inwardSchema.inward_lots.lot_id,
          inward_type: inwardSchema.inward_lots.inward_type,
          voucher_number: inwardSchema.inward_lots.voucher_number,
          challan_number: inwardSchema.inward_lots.challan_number,
          lot_number: inwardSchema.inward_lots.lot_number,
          group_code: inwardSchema.inward_lots.group_code,
          inward_date: inwardSchema.inward_lots.inward_date,
          sample_id: inwardSchema.inward_lots.sample_id,
          customer_id: inwardSchema.inward_lots.customer_id,
          weaver_id: inwardSchema.inward_lots.weaver_id,
          quality_id: inwardSchema.inward_lots.quality_id,
          color_id: inwardSchema.inward_lots.color_id,
          glm: inwardSchema.inward_lots.glm,
          description: inwardSchema.inward_lots.description,
          remarks: inwardSchema.inward_lots.remarks,
          received_kg: inwardSchema.inward_lots.received_kg,
          received_takas: inwardSchema.inward_lots.received_takas,
          total_received_meters: inwardSchema.inward_lots.total_received_meters,
          remaining_unassigned_meters: inwardSchema.inward_lots.remaining_unassigned_meters,
          status: inwardSchema.inward_lots.status,
          outward_status: inwardSchema.inward_lots.outward_status,
          created_by: inwardSchema.inward_lots.created_by,
          created_at: inwardSchema.inward_lots.created_at,
          updated_at: inwardSchema.inward_lots.updated_at,
          customer_name: mastersSchema.customers.company_name,
          customer_code: mastersSchema.customers.customer_code,
          weaver_name: mastersSchema.weavers.weaver_name,
          weaver_code: mastersSchema.weavers.weaver_code,
          quality_name: mastersSchema.qualities.quality_name,
          quality_code: mastersSchema.qualities.quality_code,
          color_name: mastersSchema.colors.color_name,
          color_code: mastersSchema.colors.color_code,
        })
        .from(inwardSchema.inward_lots)
        .leftJoin(mastersSchema.customers, eq(inwardSchema.inward_lots.customer_id, mastersSchema.customers.id))
        .leftJoin(mastersSchema.weavers, eq(inwardSchema.inward_lots.weaver_id, mastersSchema.weavers.id))
        .leftJoin(mastersSchema.qualities, eq(inwardSchema.inward_lots.quality_id, mastersSchema.qualities.id))
        .leftJoin(mastersSchema.colors, eq(inwardSchema.inward_lots.color_id, mastersSchema.colors.id))
        .where(whereClause)
        .orderBy(desc(inwardSchema.inward_lots.created_at), desc(inwardSchema.inward_lots.id));

      return await this.attachChildrenToParents(parents, query.quality_id);
    }

    // Paginated flow
    const { page, pageSize, offset } = getPaginationParams(query);

    const [countRes] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(inwardSchema.inward_lots)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const parents = await this.db
      .select({
        id: inwardSchema.inward_lots.id,
        parent_lot_id: inwardSchema.inward_lots.parent_lot_id,
        lot_id: inwardSchema.inward_lots.lot_id,
        inward_type: inwardSchema.inward_lots.inward_type,
        voucher_number: inwardSchema.inward_lots.voucher_number,
        challan_number: inwardSchema.inward_lots.challan_number,
        lot_number: inwardSchema.inward_lots.lot_number,
        group_code: inwardSchema.inward_lots.group_code,
        inward_date: inwardSchema.inward_lots.inward_date,
        sample_id: inwardSchema.inward_lots.sample_id,
        customer_id: inwardSchema.inward_lots.customer_id,
        weaver_id: inwardSchema.inward_lots.weaver_id,
        quality_id: inwardSchema.inward_lots.quality_id,
        color_id: inwardSchema.inward_lots.color_id,
        glm: inwardSchema.inward_lots.glm,
        description: inwardSchema.inward_lots.description,
        remarks: inwardSchema.inward_lots.remarks,
        received_kg: inwardSchema.inward_lots.received_kg,
        received_takas: inwardSchema.inward_lots.received_takas,
        total_received_meters: inwardSchema.inward_lots.total_received_meters,
        remaining_unassigned_meters: inwardSchema.inward_lots.remaining_unassigned_meters,
        status: inwardSchema.inward_lots.status,
        outward_status: inwardSchema.inward_lots.outward_status,
        created_by: inwardSchema.inward_lots.created_by,
        created_at: inwardSchema.inward_lots.created_at,
        updated_at: inwardSchema.inward_lots.updated_at,
        customer_name: mastersSchema.customers.company_name,
        customer_code: mastersSchema.customers.customer_code,
        weaver_name: mastersSchema.weavers.weaver_name,
        weaver_code: mastersSchema.weavers.weaver_code,
        quality_name: mastersSchema.qualities.quality_name,
        quality_code: mastersSchema.qualities.quality_code,
        color_name: mastersSchema.colors.color_name,
        color_code: mastersSchema.colors.color_code,
      })
      .from(inwardSchema.inward_lots)
      .leftJoin(mastersSchema.customers, eq(inwardSchema.inward_lots.customer_id, mastersSchema.customers.id))
      .leftJoin(mastersSchema.weavers, eq(inwardSchema.inward_lots.weaver_id, mastersSchema.weavers.id))
      .leftJoin(mastersSchema.qualities, eq(inwardSchema.inward_lots.quality_id, mastersSchema.qualities.id))
      .leftJoin(mastersSchema.colors, eq(inwardSchema.inward_lots.color_id, mastersSchema.colors.id))
      .where(whereClause)
      .orderBy(desc(inwardSchema.inward_lots.created_at), desc(inwardSchema.inward_lots.id))
      .limit(pageSize)
      .offset(offset);

    const enrichedResults = await this.attachChildrenToParents(parents, query.quality_id);
    return buildPaginatedResult(enrichedResults, total, page, pageSize);
  }

  async findOneLot(id: string) {
    const lotResult = await this.db
      .select({
        id: inwardSchema.inward_lots.id,
        parent_lot_id: inwardSchema.inward_lots.parent_lot_id,
        lot_id: inwardSchema.inward_lots.lot_id,
        inward_type: inwardSchema.inward_lots.inward_type,
        voucher_number: inwardSchema.inward_lots.voucher_number,
        challan_number: inwardSchema.inward_lots.challan_number,
        lot_number: inwardSchema.inward_lots.lot_number,
        group_code: inwardSchema.inward_lots.group_code,
        inward_date: inwardSchema.inward_lots.inward_date,
        sample_id: inwardSchema.inward_lots.sample_id,
        customer_id: inwardSchema.inward_lots.customer_id,
        weaver_id: inwardSchema.inward_lots.weaver_id,
        quality_id: inwardSchema.inward_lots.quality_id,
        color_id: inwardSchema.inward_lots.color_id,
        glm: inwardSchema.inward_lots.glm,
        description: inwardSchema.inward_lots.description,
        remarks: inwardSchema.inward_lots.remarks,
        received_kg: inwardSchema.inward_lots.received_kg,
        received_takas: inwardSchema.inward_lots.received_takas,
        total_received_meters: inwardSchema.inward_lots.total_received_meters,
        remaining_unassigned_meters: inwardSchema.inward_lots.remaining_unassigned_meters,
        status: inwardSchema.inward_lots.status,
        outward_status: inwardSchema.inward_lots.outward_status,
        created_by: inwardSchema.inward_lots.created_by,
        created_at: inwardSchema.inward_lots.created_at,
        updated_at: inwardSchema.inward_lots.updated_at,
        customer_name: mastersSchema.customers.company_name,
        customer_code: mastersSchema.customers.customer_code,
        weaver_name: mastersSchema.weavers.weaver_name,
        weaver_code: mastersSchema.weavers.weaver_code,
        quality_name: mastersSchema.qualities.quality_name,
        quality_code: mastersSchema.qualities.quality_code,
        color_name: mastersSchema.colors.color_name,
        color_code: mastersSchema.colors.color_code,
      })
      .from(inwardSchema.inward_lots)
      .leftJoin(mastersSchema.customers, eq(inwardSchema.inward_lots.customer_id, mastersSchema.customers.id))
      .leftJoin(mastersSchema.weavers, eq(inwardSchema.inward_lots.weaver_id, mastersSchema.weavers.id))
      .leftJoin(mastersSchema.qualities, eq(inwardSchema.inward_lots.quality_id, mastersSchema.qualities.id))
      .leftJoin(mastersSchema.colors, eq(inwardSchema.inward_lots.color_id, mastersSchema.colors.id))
      .where(eq(inwardSchema.inward_lots.id, id));

    if (lotResult.length === 0) {
      throw new NotFoundException('Inward lot not found');
    }

    const currentLot = lotResult[0];

    // Check if this is a parent stock receipt
    const childLots = await this.db
      .select({
        id: inwardSchema.inward_lots.id,
        parent_lot_id: inwardSchema.inward_lots.parent_lot_id,
        lot_id: inwardSchema.inward_lots.lot_id,
        inward_type: inwardSchema.inward_lots.inward_type,
        voucher_number: inwardSchema.inward_lots.voucher_number,
        challan_number: inwardSchema.inward_lots.challan_number,
        lot_number: inwardSchema.inward_lots.lot_number,
        group_code: inwardSchema.inward_lots.group_code,
        inward_date: inwardSchema.inward_lots.inward_date,
        sample_id: inwardSchema.inward_lots.sample_id,
        customer_id: inwardSchema.inward_lots.customer_id,
        weaver_id: inwardSchema.inward_lots.weaver_id,
        quality_id: inwardSchema.inward_lots.quality_id,
        color_id: inwardSchema.inward_lots.color_id,
        glm: inwardSchema.inward_lots.glm,
        description: inwardSchema.inward_lots.description,
        remarks: inwardSchema.inward_lots.remarks,
        received_kg: inwardSchema.inward_lots.received_kg,
        received_takas: inwardSchema.inward_lots.received_takas,
        total_received_meters: inwardSchema.inward_lots.total_received_meters,
        remaining_unassigned_meters: inwardSchema.inward_lots.remaining_unassigned_meters,
        status: inwardSchema.inward_lots.status,
        outward_status: inwardSchema.inward_lots.outward_status,
        created_at: inwardSchema.inward_lots.created_at,
        quality_name: mastersSchema.qualities.quality_name,
        quality_code: mastersSchema.qualities.quality_code,
        color_name: mastersSchema.colors.color_name,
        color_code: mastersSchema.colors.color_code,
      })
      .from(inwardSchema.inward_lots)
      .leftJoin(mastersSchema.qualities, eq(inwardSchema.inward_lots.quality_id, mastersSchema.qualities.id))
      .leftJoin(mastersSchema.colors, eq(inwardSchema.inward_lots.color_id, mastersSchema.colors.id))
      .where(eq(inwardSchema.inward_lots.parent_lot_id, id))
      .orderBy(inwardSchema.inward_lots.created_at);

    if (childLots.length > 0 || (currentLot.parent_lot_id === null && currentLot.quality_id === null)) {
      // It's a PARENT RECEIPT
      const childIds = childLots.map((c) => c.id);
      let allPieces: any[] = [];
      let allShadeSplits: any[] = [];
      let allAllocations: any[] = [];

      if (childIds.length > 0) {
        allPieces = await this.db
          .select()
          .from(inwardSchema.inward_pieces)
          .where(inArray(inwardSchema.inward_pieces.lot_id, childIds));

        // Find pieces already allocated to active programs
        const allocatedRows = await this.db
          .select({ piece_id: programsSchema.program_rolls.piece_id })
          .from(programsSchema.program_rolls)
          .innerJoin(programsSchema.programs, eq(programsSchema.program_rolls.program_id, programsSchema.programs.id))
          .where(and(
            inArray(programsSchema.programs.lot_id, childIds),
            sql`${programsSchema.programs.status} NOT IN ('CANCELLED', 'DELETED')`
          ));
        const allocatedPieceIds = new Set(allocatedRows.map((r: any) => r.piece_id));

        // Find active programs to compute consumed meters per child lot
        const activeProgramsForLots = await this.db
          .select({
            lot_id: programsSchema.programs.lot_id,
            meters_used: programsSchema.programs.meters_used,
            assigned_shade_meters: programsSchema.programs.assigned_shade_meters,
          })
          .from(programsSchema.programs)
          .where(and(
            inArray(programsSchema.programs.lot_id, childIds),
            sql`${programsSchema.programs.status} NOT IN ('CANCELLED', 'DELETED')`
          ));

        const lotConsumedMap = new Map<string, number>();
        for (const p of activeProgramsForLots) {
          if (p.lot_id) {
            const m = p.meters_used ? parseFloat(p.meters_used) : (p.assigned_shade_meters ? parseFloat(p.assigned_shade_meters) : 0);
            lotConsumedMap.set(p.lot_id, (lotConsumedMap.get(p.lot_id) || 0) + m);
          }
        }

        const outwardRowsForLots = await this.db
          .select({
            lot_id: inwardSchema.lot_outward_transactions.lot_id,
            outward_meters: inwardSchema.lot_outward_transactions.outward_meters,
          })
          .from(inwardSchema.lot_outward_transactions)
          .where(inArray(inwardSchema.lot_outward_transactions.lot_id, childIds));

        const lotOutwardMap = new Map<string, number>();
        for (const o of outwardRowsForLots) {
          if (o.lot_id) {
            const m = parseFloat(o.outward_meters || '0');
            lotOutwardMap.set(o.lot_id, (lotOutwardMap.get(o.lot_id) || 0) + m);
          }
        }

        allShadeSplits = await this.db
          .select({
            id: inwardSchema.shade_splits.id,
            lot_id: inwardSchema.shade_splits.lot_id,
            color_id: inwardSchema.shade_splits.color_id,
            shade_code: inwardSchema.shade_splits.shade_code,
            allocated_meters: inwardSchema.shade_splits.allocated_meters,
            remaining_meters: inwardSchema.shade_splits.remaining_meters,
            status: inwardSchema.shade_splits.status,
            created_at: inwardSchema.shade_splits.created_at,
            updated_at: inwardSchema.shade_splits.updated_at,
            color_name: mastersSchema.colors.color_name,
            color_code: mastersSchema.colors.color_code,
          })
          .from(inwardSchema.shade_splits)
          .leftJoin(mastersSchema.colors, eq(inwardSchema.shade_splits.color_id, mastersSchema.colors.id))
          .where(inArray(inwardSchema.shade_splits.lot_id, childIds));

        const splitIds = allShadeSplits.map((s) => s.id);
        if (splitIds.length > 0) {
          allAllocations = await this.db
            .select({
              id: inwardSchema.shade_split_pieces.id,
              shade_split_id: inwardSchema.shade_split_pieces.shade_split_id,
              piece_id: inwardSchema.shade_split_pieces.piece_id,
              allocated_meters: inwardSchema.shade_split_pieces.allocated_meters,
              piece_number: inwardSchema.inward_pieces.piece_number,
              barcode: inwardSchema.inward_pieces.barcode,
              original_length_m: inwardSchema.inward_pieces.measured_length_m,
            })
            .from(inwardSchema.shade_split_pieces)
            .leftJoin(inwardSchema.inward_pieces, eq(inwardSchema.shade_split_pieces.piece_id, inwardSchema.inward_pieces.id))
            .where(inArray(inwardSchema.shade_split_pieces.shade_split_id, splitIds));
        }

        // Enrich each child with its whole-roll statistics, pieces, and shade splits
        const enrichedChildren = childLots.map((child) => {
          const cPieces = allPieces.filter((p) => p.lot_id === child.id);
          const cSplits = allShadeSplits.filter((s) => s.lot_id === child.id);

          const enrichedPieces = cPieces.map((p) => {
            const totalAllocated = allAllocations
              .filter((a) => a.piece_id === p.id)
              .reduce((sum, a) => sum + parseFloat(a.allocated_meters), 0);
            const measured = p.measured_length_m ? parseFloat(p.measured_length_m) : 0;
            const avail = Math.max(0, measured - totalAllocated);
            return {
              ...p,
              allocated_meters: totalAllocated.toFixed(3),
              available_meters: avail.toFixed(3),
              is_allocated: allocatedPieceIds.has(p.id),
            };
          });

          const pieceAvailMap = new Map(enrichedPieces.map((p) => [p.id, p.available_meters]));

          const enrichedSplits = cSplits.map((s) => {
            const sAllocations = allAllocations
              .filter((a) => a.shade_split_id === s.id)
              .map((a) => ({
                id: a.id,
                piece_id: a.piece_id,
                piece_number: a.piece_number || 'Unknown Roll',
                barcode: a.barcode || '',
                original_length_m: a.original_length_m || '0.000',
                allocated_meters: a.allocated_meters,
                roll_remaining_meters: pieceAvailMap.get(a.piece_id) || '0.000',
              }));
            return {
              ...s,
              roll_allocations: sAllocations,
            };
          });

          const regMeters = cPieces.reduce((sum, p) => sum + (p.measured_length_m ? parseFloat(p.measured_length_m) : 0), 0);
          const childTotal = child.total_received_meters ? parseFloat(child.total_received_meters) : null;
          const isRollsExact = childTotal !== null ? (Math.abs(regMeters - childTotal) < 0.0001 && cPieces.length > 0) : (cPieces.length > 0);

          const cAllocatedPieces = cPieces.filter((p) => allocatedPieceIds.has(p.id));
          const totalRolls = child.received_takas ?? cPieces.length;
          const allocatedRolls = cAllocatedPieces.length;
          const availableRolls = Math.max(0, totalRolls - allocatedRolls);

          const childConsumed = lotConsumedMap.get(child.id) || 0;
          const childOutwarded = lotOutwardMap.get(child.id) || 0;
          const childRemaining = childTotal !== null ? Math.max(0, childTotal - childConsumed - childOutwarded) : null;

          return {
            ...child,
            customer_name: currentLot.customer_name,
            customer_code: currentLot.customer_code,
            weaver_name: currentLot.weaver_name,
            weaver_code: currentLot.weaver_code,
            total_rolls_received: totalRolls,
            total_rolls: totalRolls,
            allocated_rolls: allocatedRolls,
            available_for_allocation: availableRolls,
            available_rolls: availableRolls,
            total_received_meters: child.total_received_meters,
            remaining_meters: childRemaining !== null ? childRemaining.toFixed(3) : null,
            remaining_unassigned_meters: childRemaining !== null ? childRemaining.toFixed(3) : null,
            pieces: enrichedPieces,
            shade_splits: enrichedSplits,
            registered_rolls_count: cPieces.length,
            registered_roll_meters: regMeters.toFixed(3),
            is_rolls_registered: isRollsExact,
          };
        });

        const parentReceived = currentLot.total_received_meters ? parseFloat(currentLot.total_received_meters) : enrichedChildren.reduce((sum, c) => sum + (c.total_received_meters ? parseFloat(c.total_received_meters) : 0), 0);
        const parentRemaining = enrichedChildren.reduce((sum, c) => sum + (c.remaining_meters ? parseFloat(c.remaining_meters) : 0), 0);
        const childTotal = enrichedChildren.reduce((sum, c) => sum + (c.total_received_meters ? parseFloat(c.total_received_meters) : 0), 0);
        const diff = parentReceived - childTotal;

        const totalParentRolls = currentLot.received_takas ?? allPieces.length;
        const totalParentAllocated = allPieces.filter((p) => allocatedPieceIds.has(p.id)).length;
        const totalParentAvailable = Math.max(0, totalParentRolls - totalParentAllocated);

        return {
          ...currentLot,
          is_parent: true,
          total_rolls_received: totalParentRolls,
          total_rolls: totalParentRolls,
          allocated_rolls: totalParentAllocated,
          available_for_allocation: totalParentAvailable,
          available_rolls: totalParentAvailable,
          total_received_meters: parentReceived > 0 ? parentReceived.toFixed(3) : currentLot.total_received_meters,
          remaining_meters: parentRemaining.toFixed(3),
          remaining_unassigned_meters: parentRemaining.toFixed(3),
          children: enrichedChildren,
          summary: {
            parent_received_meters: parentReceived.toFixed(3),
            child_allocated_meters: childTotal.toFixed(3),
            difference_meters: diff.toFixed(3),
          },
          pieces: allPieces,
          shade_splits: allShadeSplits,
        };
      }

      return {
        ...currentLot,
        is_parent: true,
        children: [],
        pieces: [],
        shade_splits: [],
      };
    } else {
      // It's a Child Lot or Standalone Legacy Lot
      const pieces = await this.db.select().from(inwardSchema.inward_pieces).where(eq(inwardSchema.inward_pieces.lot_id, id));

      const allocatedRows = await this.db
        .select({ piece_id: programsSchema.program_rolls.piece_id })
        .from(programsSchema.program_rolls)
        .innerJoin(programsSchema.programs, eq(programsSchema.program_rolls.program_id, programsSchema.programs.id))
        .where(and(
          eq(programsSchema.programs.lot_id, id),
          sql`${programsSchema.programs.status} NOT IN ('CANCELLED', 'DELETED')`
        ));
      const allocatedPieceIds = new Set(allocatedRows.map((r: any) => r.piece_id));
      const totalRolls = currentLot.received_takas ?? pieces.length;
      const allocatedRolls = pieces.filter((p) => allocatedPieceIds.has(p.id)).length;
      const availableRolls = Math.max(0, totalRolls - allocatedRolls);

      // Find active programs to compute remaining meters
      const activePrograms = await this.db
        .select({
          meters_used: programsSchema.programs.meters_used,
          assigned_shade_meters: programsSchema.programs.assigned_shade_meters,
        })
        .from(programsSchema.programs)
        .where(and(
          eq(programsSchema.programs.lot_id, id),
          sql`${programsSchema.programs.status} NOT IN ('CANCELLED', 'DELETED')`
        ));

      const totalConsumed = activePrograms.reduce((sum, p) => {
        const m = p.meters_used ? parseFloat(p.meters_used) : (p.assigned_shade_meters ? parseFloat(p.assigned_shade_meters) : 0);
        return sum + m;
      }, 0);

      const outwardTx = await this.db
        .select({ outward_meters: inwardSchema.lot_outward_transactions.outward_meters })
        .from(inwardSchema.lot_outward_transactions)
        .where(eq(inwardSchema.lot_outward_transactions.lot_id, id));
      const totalOutwarded = outwardTx.reduce((sum, tx) => sum + parseFloat(tx.outward_meters || '0'), 0);

      const totalReceived = currentLot.total_received_meters ? parseFloat(currentLot.total_received_meters) : 0;
      const remainingM = Math.max(0, totalReceived - totalConsumed - totalOutwarded);

      const shadeSplits = await this.db
        .select({
          id: inwardSchema.shade_splits.id,
          lot_id: inwardSchema.shade_splits.lot_id,
          color_id: inwardSchema.shade_splits.color_id,
          shade_code: inwardSchema.shade_splits.shade_code,
          allocated_meters: inwardSchema.shade_splits.allocated_meters,
          remaining_meters: inwardSchema.shade_splits.remaining_meters,
          status: inwardSchema.shade_splits.status,
          created_at: inwardSchema.shade_splits.created_at,
          updated_at: inwardSchema.shade_splits.updated_at,
          color_name: mastersSchema.colors.color_name,
          color_code: mastersSchema.colors.color_code,
        })
        .from(inwardSchema.shade_splits)
        .leftJoin(mastersSchema.colors, eq(inwardSchema.shade_splits.color_id, mastersSchema.colors.id))
        .where(eq(inwardSchema.shade_splits.lot_id, id));

      const splitIds = shadeSplits.map((s) => s.id);
      let allAllocations: any[] = [];
      if (splitIds.length > 0) {
        allAllocations = await this.db
          .select({
            id: inwardSchema.shade_split_pieces.id,
            shade_split_id: inwardSchema.shade_split_pieces.shade_split_id,
            piece_id: inwardSchema.shade_split_pieces.piece_id,
            allocated_meters: inwardSchema.shade_split_pieces.allocated_meters,
            piece_number: inwardSchema.inward_pieces.piece_number,
            barcode: inwardSchema.inward_pieces.barcode,
            original_length_m: inwardSchema.inward_pieces.measured_length_m,
          })
          .from(inwardSchema.shade_split_pieces)
          .leftJoin(inwardSchema.inward_pieces, eq(inwardSchema.shade_split_pieces.piece_id, inwardSchema.inward_pieces.id))
          .where(inArray(inwardSchema.shade_split_pieces.shade_split_id, splitIds));
      }

      const enrichedPieces = pieces.map((p) => {
        const totalAllocated = allAllocations
          .filter((a) => a.piece_id === p.id)
          .reduce((sum, a) => sum + parseFloat(a.allocated_meters), 0);
        const measured = p.measured_length_m ? parseFloat(p.measured_length_m) : 0;
        const avail = Math.max(0, measured - totalAllocated);
        return {
          ...p,
          allocated_meters: totalAllocated.toFixed(3),
          available_meters: avail.toFixed(3),
          is_allocated: allocatedPieceIds.has(p.id),
        };
      });

      const pieceAvailMap = new Map(enrichedPieces.map((p) => [p.id, p.available_meters]));

      const enrichedShadeSplits = shadeSplits.map((s) => {
        const sAllocations = allAllocations
          .filter((a) => a.shade_split_id === s.id)
          .map((a) => ({
            id: a.id,
            piece_id: a.piece_id,
            piece_number: a.piece_number || 'Unknown Roll',
            barcode: a.barcode || '',
            original_length_m: a.original_length_m || '0.000',
            allocated_meters: a.allocated_meters,
            roll_remaining_meters: pieceAvailMap.get(a.piece_id) || '0.000',
          }));
        return {
          ...s,
          roll_allocations: sAllocations,
        };
      });

      let parentInfo: any = null;
      if (currentLot.parent_lot_id) {
        const parentRes = await this.db.select().from(inwardSchema.inward_lots).where(eq(inwardSchema.inward_lots.id, currentLot.parent_lot_id));
        if (parentRes.length > 0) parentInfo = parentRes[0];
      }

      return {
        ...currentLot,
        is_parent: false,
        parent: parentInfo,
        total_rolls_received: totalRolls,
        total_rolls: totalRolls,
        allocated_rolls: allocatedRolls,
        available_for_allocation: availableRolls,
        available_rolls: availableRolls,
        total_received_meters: currentLot.total_received_meters,
        remaining_meters: remainingM.toFixed(3),
        remaining_unassigned_meters: remainingM.toFixed(3),
        pieces: enrichedPieces,
        shade_splits: enrichedShadeSplits,
      };
    }
  }

  async getAvailableRolls(lotId: string) {
    const lot = await this.findOneLot(lotId);
    // Find all active pieces for this lot
    const allPieces = await this.db
      .select()
      .from(inwardSchema.inward_pieces)
      .where(and(eq(inwardSchema.inward_pieces.lot_id, lotId), eq(inwardSchema.inward_pieces.status, 'ACTIVE')))
      .orderBy(asc(inwardSchema.inward_pieces.created_at), asc(inwardSchema.inward_pieces.piece_number));

    // Find pieces already assigned to active programs via program_rolls
    const allocatedRolls = await this.db
      .select({ piece_id: programsSchema.program_rolls.piece_id })
      .from(programsSchema.program_rolls)
      .innerJoin(programsSchema.programs, eq(programsSchema.program_rolls.program_id, programsSchema.programs.id))
      .where(and(
        eq(programsSchema.programs.lot_id, lotId),
        sql`${programsSchema.programs.status} NOT IN ('CANCELLED', 'DELETED')`
      ));

    const allocatedPieceIds = new Set(allocatedRolls.map((r: any) => r.piece_id));
    const availablePieces = allPieces.filter((p) => !allocatedPieceIds.has(p.id));

    // Calculate active programs meters consumed
    const activePrograms = await this.db
      .select({
        meters_used: programsSchema.programs.meters_used,
        assigned_shade_meters: programsSchema.programs.assigned_shade_meters,
      })
      .from(programsSchema.programs)
      .where(and(
        eq(programsSchema.programs.lot_id, lotId),
        sql`${programsSchema.programs.status} NOT IN ('CANCELLED', 'DELETED')`
      ));

    const totalConsumedMeters = activePrograms.reduce((sum, p) => {
      const m = p.meters_used ? parseFloat(p.meters_used) : (p.assigned_shade_meters ? parseFloat(p.assigned_shade_meters) : 0);
      return sum + m;
    }, 0);

    const totalReceivedMeters = lot.total_received_meters ? parseFloat(lot.total_received_meters) : 0;
    const remainingMeters = Math.max(0, totalReceivedMeters - totalConsumedMeters);

    return {
      total_rolls: allPieces.length,
      available_rolls: availablePieces.length,
      allocated_rolls: allocatedPieceIds.size,
      total_received_meters: totalReceivedMeters.toFixed(3),
      remaining_meters: remainingMeters.toFixed(3),
      remaining_unassigned_meters: remainingMeters.toFixed(3),
      rolls: availablePieces,
    };
  }

  async addPiece(lotId: string, createDto: CreateInwardPieceDto, userId: string) {
    const gross = parseFloat(createDto.gross_weight_kg);
    const tare = parseFloat(createDto.tare_weight_kg);
    const length = parseFloat(createDto.measured_length_m);

    if (isNaN(gross) || isNaN(tare) || isNaN(length)) {
      throw new BadRequestException('Gross weight, tare weight, and length must be numeric');
    }

    const net = gross - tare;
    if (net <= 0) {
      throw new BadRequestException('Net weight must be positive (gross weight must be greater than tare weight)');
    }
    if (length <= 0) {
      throw new BadRequestException('Measured length must be positive');
    }

    const lot = await this.findOneLot(lotId);
    if (lot.is_parent || !lot.quality_id) {
      throw new BadRequestException('Cannot register rolls directly on a parent stock receipt. Please select a child quality lot.');
    }
    const existingPieces: any[] = lot.pieces || [];
    const currentSum = existingPieces.reduce((acc: number, p: any) => acc + parseFloat(p.measured_length_m || '0'), 0);
    const totalReceived = lot.total_received_meters ? parseFloat(lot.total_received_meters) : 0;

    if (totalReceived > 0 && currentSum + length > totalReceived + 0.0001) {
      throw new BadRequestException(
        `Total piece meters (${(currentSum + length).toFixed(3)}m) would exceed lot received meters (${totalReceived.toFixed(3)}m)`
      );
    }

    return await this.db.transaction(async (tx) => {
      try {
        const barcode = `ROLL-${lotId}-${createDto.piece_number.trim()}`;

        const piecePayload = {
          lot_id: lotId,
          piece_number: createDto.piece_number.trim(),
          gross_weight_kg: gross.toFixed(3),
          tare_weight_kg: tare.toFixed(3),
          net_weight_kg: net.toFixed(3),
          measured_length_m: length.toFixed(3),
          barcode,
          status: 'ACTIVE',
          lineage_status: 'ACTIVE',
        };

        const pieceResult = await tx.insert(inwardSchema.inward_pieces).values(piecePayload as any).returning();
        const newPiece = pieceResult[0];

        await this.auditService.logTx(tx, {
          userId,
          action: 'INWARD_PIECE_ADDED',
          entityType: 'inward_pieces',
          entityId: newPiece.id,
          newData: newPiece,
        });

        return newPiece;
      } catch (error: any) {
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Piece number or barcode already exists');
        }
        throw error;
      }
    });
  }

  async updatePiece(lotId: string, pieceId: string, updateDto: UpdateInwardPieceDto, userId: string) {
    const lot = await this.findOneLot(lotId);
    const piece = (lot.pieces || []).find((p: any) => p.id === pieceId);
    if (!piece) {
      throw new NotFoundException('Piece not found in lot');
    }

    const gross = updateDto.gross_weight_kg ? parseFloat(updateDto.gross_weight_kg) : parseFloat(piece.gross_weight_kg);
    const tare = updateDto.tare_weight_kg ? parseFloat(updateDto.tare_weight_kg) : parseFloat(piece.tare_weight_kg);
    const length = updateDto.measured_length_m ? parseFloat(updateDto.measured_length_m) : parseFloat(piece.measured_length_m);

    if (isNaN(gross) || isNaN(tare) || isNaN(length)) {
      throw new BadRequestException('Gross weight, tare weight, and length must be numeric');
    }

    const net = gross - tare;
    if (net <= 0) {
      throw new BadRequestException('Net weight must be positive (gross weight must be greater than tare weight)');
    }
    if (length <= 0) {
      throw new BadRequestException('Measured length must be positive');
    }

    const otherPiecesSum = (lot.pieces || [])
      .filter((p: any) => p.id !== pieceId)
      .reduce((sum: number, p: any) => sum + parseFloat(p.measured_length_m || '0'), 0);
    const totalReceived = lot.total_received_meters ? parseFloat(lot.total_received_meters) : 0;

    if (totalReceived > 0 && otherPiecesSum + length > totalReceived + 0.0001) {
      throw new BadRequestException(
        `Total piece meters (${(otherPiecesSum + length).toFixed(3)}m) would exceed lot received meters (${totalReceived.toFixed(3)}m)`
      );
    }

    const pieceNumber = updateDto.piece_number ? updateDto.piece_number.trim() : piece.piece_number;
    const barcode = `ROLL-${lotId}-${pieceNumber}`;

    return await this.db.transaction(async (tx) => {
      try {
        const updatePayload: any = {
          piece_number: pieceNumber,
          gross_weight_kg: gross.toFixed(3),
          tare_weight_kg: tare.toFixed(3),
          net_weight_kg: net.toFixed(3),
          measured_length_m: length.toFixed(3),
          barcode,
        };

        const result = await tx
          .update(inwardSchema.inward_pieces)
          .set(updatePayload)
          .where(eq(inwardSchema.inward_pieces.id, pieceId))
          .returning();

        const updatedPiece = result[0];

        await this.auditService.logTx(tx, {
          userId,
          action: 'INWARD_PIECE_UPDATED',
          entityType: 'inward_pieces',
          entityId: pieceId,
          oldData: piece,
          newData: updatedPiece,
        });

        return updatedPiece;
      } catch (error: any) {
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Piece number or barcode already exists');
        }
        throw error;
      }
    });
  }

  async deletePiece(lotId: string, pieceId: string, userId: string) {
    const lot = await this.findOneLot(lotId);
    const piece = (lot.pieces || []).find((p: any) => p.id === pieceId);
    if (!piece) {
      throw new NotFoundException('Piece not found in lot');
    }

    return await this.db.transaction(async (tx) => {
      const result = await tx
        .delete(inwardSchema.inward_pieces)
        .where(eq(inwardSchema.inward_pieces.id, pieceId))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'INWARD_PIECE_DELETED',
        entityType: 'inward_pieces',
        entityId: pieceId,
        oldData: piece,
      });

      return result[0];
    });
  }

  async savePiecesBatch(lotId: string, batchDto: SavePiecesBatchDto, userId: string) {
    const lot = await this.findOneLot(lotId);
    if (lot.is_parent || !lot.quality_id) {
      throw new BadRequestException('Cannot register rolls directly on a parent stock receipt. Please select a child quality lot.');
    }
    const totalReceived = lot.total_received_meters ? parseFloat(lot.total_received_meters) : 0;

    let totalBatchMeters = 0;
    for (const p of batchDto.pieces) {
      const g = parseFloat(p.gross_weight_kg);
      const t = parseFloat(p.tare_weight_kg);
      const l = parseFloat(p.measured_length_m);

      if (isNaN(g) || isNaN(t) || isNaN(l)) {
        throw new BadRequestException('All piece weights and lengths must be numeric');
      }
      if (g - t <= 0) {
        throw new BadRequestException(`Piece ${p.piece_number}: Net weight must be positive (gross must be > tare)`);
      }
      if (l <= 0) {
        throw new BadRequestException(`Piece ${p.piece_number}: Measured length must be positive`);
      }
      totalBatchMeters += l;
    }

    if (Math.abs(totalBatchMeters - totalReceived) > 0.001) {
      throw new BadRequestException(
        `Total piece meters (${totalBatchMeters.toFixed(3)}m) must exactly equal total received meters (${totalReceived.toFixed(3)}m)`
      );
    }

    return await this.db.transaction(async (tx) => {
      try {
        // Delete existing pieces for lot
        await tx.delete(inwardSchema.inward_pieces).where(eq(inwardSchema.inward_pieces.lot_id, lotId));

        const insertedPieces: any[] = [];
        for (const p of batchDto.pieces) {
          const g = parseFloat(p.gross_weight_kg);
          const t = parseFloat(p.tare_weight_kg);
          const l = parseFloat(p.measured_length_m);
          const net = g - t;
          const barcode = `ROLL-${lotId}-${p.piece_number.trim()}`;

          const payload = {
            lot_id: lotId,
            piece_number: p.piece_number.trim(),
            gross_weight_kg: g.toFixed(3),
            tare_weight_kg: t.toFixed(3),
            net_weight_kg: net.toFixed(3),
            measured_length_m: l.toFixed(3),
            barcode,
            status: 'ACTIVE',
            lineage_status: 'ACTIVE',
          };

          const res = await tx.insert(inwardSchema.inward_pieces).values(payload as any).returning();
          insertedPieces.push(res[0]);
        }

        await this.auditService.logTx(tx, {
          userId,
          action: 'INWARD_PIECES_BATCH_SAVED',
          entityType: 'inward_pieces',
          entityId: lotId,
          newData: insertedPieces,
        });

        return insertedPieces;
      } catch (error: any) {
        if (pgErrorCode(error) === '23505') {
          throw new ConflictException('Duplicate piece number or barcode in batch');
        }
        throw error;
      }
    });
  }

  async findPiecesForLot(lotId: string) {
    await this.findOneLot(lotId);
    return this.db.select().from(inwardSchema.inward_pieces).where(eq(inwardSchema.inward_pieces.lot_id, lotId));
  }

  async createShadeSplit(lotId: string, createDto: CreateShadeSplitDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      // Row-level lock on inward_lots row
      const lockedLotResult = await tx
        .select()
        .from(inwardSchema.inward_lots)
        .where(eq(inwardSchema.inward_lots.id, lotId))
        .for('update');

      if (lockedLotResult.length === 0) {
        throw new NotFoundException('Inward lot not found');
      }

      const lot = lockedLotResult[0];
      if (!lot.quality_id) {
        throw new BadRequestException('Cannot create shade split on a parent stock receipt. Please select a child quality lot.');
      }
      const remainingUnassigned = lot.remaining_unassigned_meters ? parseFloat(lot.remaining_unassigned_meters) : 0;

      let targetColorId = createDto.color_id;
      let recipe: any = null;

      // Recipe/Lab Trial is mandatory
      if (!createDto.recipe_id) {
        throw new BadRequestException('Recipe/Lab Trial is required');
      }

      const recipeResult = await tx
        .select()
        .from(recipesSchema.recipes)
        .where(eq(recipesSchema.recipes.id, createDto.recipe_id));

      if (recipeResult.length > 0) {
        recipe = recipeResult[0];
      } else {
        const trialResult = await tx
          .select()
          .from(labSchema.lab_trials)
          .where(eq(labSchema.lab_trials.id, createDto.recipe_id));
        if (trialResult.length > 0) {
          recipe = trialResult[0];
        } else {
          throw new NotFoundException('Recipe or Lab Trial not found');
        }
      }

      // Validate recipe compatibility for master recipes
      if (
        recipe.recipe_id &&
        recipe.recipe_id.startsWith('REC-') &&
        (
          (recipe.customer_id && lot.customer_id && recipe.customer_id !== lot.customer_id) ||
          (recipe.weaver_id && lot.weaver_id && recipe.weaver_id !== lot.weaver_id) ||
          (recipe.quality_id && lot.quality_id && recipe.quality_id !== lot.quality_id)
        )
      ) {
        throw new ConflictException('INCOMPATIBLE_RECIPE: Recipe customer, weaver, or fabric quality does not match inward lot');
      }

      targetColorId = recipe.color_id || targetColorId;

      if (!targetColorId) {
        throw new BadRequestException('Color or compatible Recipe must be provided');
      }

      // Fetch color to derive shade code
      const colorResult = await tx
        .select()
        .from(mastersSchema.colors)
        .where(eq(mastersSchema.colors.id, targetColorId));

      if (colorResult.length === 0) {
        throw new NotFoundException('Color not found');
      }

      const color = colorResult[0];
      const shadeCode = `SHD-${lot.lot_id}-${color.color_code}`;

      // Lock all pieces of this lot
      const pieceQuery = tx
        .select()
        .from(inwardSchema.inward_pieces)
        .where(eq(inwardSchema.inward_pieces.lot_id, lotId));
      const lotPiecesRaw = typeof (pieceQuery as any)?.for === 'function' ? await (pieceQuery as any).for('update') : await pieceQuery;
      const lotPieces = Array.isArray(lotPiecesRaw) ? lotPiecesRaw : [];

      // Fetch existing allocations across all pieces of this lot
      let existingAllocations: any[] = [];
      if (lotPieces.length > 0) {
        const pieceIds = lotPieces.map((p) => p.id);
        const allocQuery = tx
          .select()
          .from(inwardSchema.shade_split_pieces)
          .where(inArray(inwardSchema.shade_split_pieces.piece_id, pieceIds));
        const allocRes = await allocQuery;
        existingAllocations = Array.isArray(allocRes) ? allocRes : [];
      }

      // Compute allocation map per piece
      const pieceAllocMap = new Map<string, number>();
      for (const p of lotPieces) {
        const allocSum = existingAllocations
          .filter((a) => a && a.piece_id === p.id)
          .reduce((sum, a) => sum + parseFloat(a.allocated_meters || '0'), 0);
        pieceAllocMap.set(p.id, allocSum);
      }

      // Extract selected roll IDs
      let selectedPieceIds: string[] = [];
      if (createDto.roll_ids && createDto.roll_ids.length > 0) {
        selectedPieceIds = createDto.roll_ids;
      } else if (createDto.roll_allocations && createDto.roll_allocations.length > 0) {
        selectedPieceIds = createDto.roll_allocations.map((a) => a.piece_id);
      }

      const allocationsToInsert: { piece_id: string; allocated_meters: string }[] = [];
      let totalAllocatedFromRolls = 0;

      if (selectedPieceIds.length > 0) {
        for (const pieceId of selectedPieceIds) {
          const piece = lotPieces.find((p) => p.id === pieceId);
          if (!piece) {
            throw new BadRequestException(`Physical roll ${pieceId} does not belong to inward lot ${lot.lot_id}`);
          }

          // Exclusivity & Concurrency Enforcement
          const currentAlloc = pieceAllocMap.get(piece.id) || 0;
          if (currentAlloc > 0.0001) {
            throw new ConflictException(
              `CONFLICT: Roll "${piece.piece_number}" is already allocated to another Shade Split.`
            );
          }

          const rollLength = parseFloat(piece.measured_length_m);
          if (rollLength <= 0) {
            throw new BadRequestException(`Roll ${piece.piece_number} measured length must be positive`);
          }

          // Whole-roll allocation: entire measured length is allocated
          totalAllocatedFromRolls += rollLength;
          pieceAllocMap.set(piece.id, currentAlloc + rollLength);

          allocationsToInsert.push({
            piece_id: piece.id,
            allocated_meters: piece.measured_length_m,
          });
        }
      } else if (lotPieces.length > 0) {
        throw new BadRequestException('Please select at least one physical roll to allocate to this Shade Split.');
      } else {
        // Fallback for legacy lot with zero registered physical rolls
        totalAllocatedFromRolls = parseFloat(createDto.allocated_meters || '0');
      }

      const allocated = totalAllocatedFromRolls;
      if (isNaN(allocated) || allocated <= 0) {
        throw new BadRequestException('Total allocated meters must be positive');
      }

      if (allocated > remainingUnassigned + 0.0001) {
        throw new BadRequestException(
          `Allocated meters (${allocated.toFixed(3)}m) exceed remaining unassigned meters (${remainingUnassigned.toFixed(3)}m) on this quality lot`
        );
      }

      const newRemaining = (remainingUnassigned - allocated).toFixed(3);

      // Atomically update lot remaining_unassigned_meters
      await tx
        .update(inwardSchema.inward_lots)
        .set({
          remaining_unassigned_meters: newRemaining,
          updated_at: new Date(),
        })
        .where(eq(inwardSchema.inward_lots.id, lotId));

      // Insert shade_splits record
      const splitPayload = {
        lot_id: lotId,
        color_id: targetColorId,
        shade_code: shadeCode,
        allocated_meters: allocated.toFixed(3),
        remaining_meters: recipe ? '0.000' : allocated.toFixed(3),
        status: 'PENDING',
      };

      const splitResult = await tx.insert(inwardSchema.shade_splits).values(splitPayload as any).returning();
      const newSplit = splitResult[0];

      // Insert shade_split_pieces records
      const insertedAllocations: any[] = [];
      for (const alloc of allocationsToInsert) {
        const res = await tx
          .insert(inwardSchema.shade_split_pieces)
          .values({
            shade_split_id: newSplit.id,
            piece_id: alloc.piece_id,
            allocated_meters: alloc.allocated_meters,
          } as any)
          .returning();
        insertedAllocations.push(res[0]);
      }

      // Write transactional audit log for Shade Split
      await this.auditService.logTx(tx, {
        userId,
        action: 'SHADE_SPLIT_CREATED',
        entityType: 'shade_splits',
        entityId: newSplit.id,
        newData: {
          ...newSplit,
          roll_allocations: insertedAllocations,
        },
      });

      let createdProgram: any = null;

      // Automatically create Program if recipe is provided
      if (recipe) {
        const isRecipeApproved = recipe.status === 'ACTIVE' || recipe.status === 'APPROVED';
        const programStatus = isRecipeApproved ? 'PENDING_ALLOTMENT' : 'PENDING_RECIPE_APPROVAL';
        const firstStepStatus = isRecipeApproved ? 'PENDING_ALLOTMENT' : 'PENDING_RECIPE_APPROVAL';

        const now = new Date();
        const dateStr = this.formatDatePrefix();
        const seqResult = await tx.execute(sql`SELECT 'PRG-' || ${dateStr} || '-' || lpad(nextval('program_id_seq')::text, 4, '0') as code`);
        const firstRow = (seqResult && seqResult[0]) ? (seqResult[0] as any) : null;
        const programCode = firstRow?.code || `PRG-${dateStr}-0001`;

        let expectedCompletionDate: string;
        if (createDto.expected_completion_date) {
          expectedCompletionDate = createDto.expected_completion_date.split('T')[0];
        } else {
          const futureDate = new Date();
          futureDate.setDate(futureDate.getDate() + 7);
          expectedCompletionDate = futureDate.toISOString().split('T')[0];
        }

        const insertedPrograms = await tx.insert(programsSchema.programs).values({
          program_id: programCode,
          lot_id: lot.id,
          shade_split_id: newSplit.id,
          recipe_id: recipe.id,
          assigned_shade_meters: createDto.allocated_meters || allocated.toFixed(3),
          expected_completion_date: expectedCompletionDate,
          status: programStatus,
          priority: createDto.priority ?? 0,
          created_by: userId,
          version: 1,
        } as any).returning();
        createdProgram = insertedPrograms[0];

        // Fetch recipe steps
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

        if (steps.length > 0) {
          const programStepsToInsert = steps.map((s, idx) => ({
            program_id: createdProgram.id,
            sequence_no: s.sequence_no,
            process_id: s.process_id,
            recipe_revision_no: recipe.revision_no || 1,
            required_machine_class: s.required_machine_class,
            status: (idx === 0) ? firstStepStatus : 'PENDING',
          }));

          await tx.insert(programsSchema.program_steps).values(programStepsToInsert as any);
        }

        await this.auditService.logTx(tx, {
          userId,
          action: 'PROGRAM_CREATED',
          entityType: 'programs',
          entityId: createdProgram.id,
          newData: createdProgram,
          result: 'SUCCESS',
        });
      }

      return {
        ...newSplit,
        roll_allocations: insertedAllocations,
        program: createdProgram,
      };
    }).then((res) => {
      if (res.program && res.program.status === 'PENDING_ALLOTMENT') {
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

  async updateShadeSplit(lotId: string, splitId: string, updateDto: UpdateShadeSplitDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      // Row-level lock on lot
      const lockedLotResult = await tx
        .select()
        .from(inwardSchema.inward_lots)
        .where(eq(inwardSchema.inward_lots.id, lotId))
        .for('update');

      if (lockedLotResult.length === 0) {
        throw new NotFoundException('Inward lot not found');
      }

      const lot = lockedLotResult[0];

      // Lock target shade split
      const lockedSplitResult = await tx
        .select()
        .from(inwardSchema.shade_splits)
        .where(and(eq(inwardSchema.shade_splits.id, splitId), eq(inwardSchema.shade_splits.lot_id, lotId)))
        .for('update');

      if (lockedSplitResult.length === 0) {
        throw new NotFoundException('Shade split not found');
      }

      const oldSplit = lockedSplitResult[0];

      if (oldSplit.status !== 'PENDING') {
        throw new ConflictException(`Only PENDING shade splits can be edited (current status: ${oldSplit.status})`);
      }

      const oldAllocated = parseFloat(oldSplit.allocated_meters);

      // Effective lot balance available before this split was created
      const effectiveLotRemaining = (lot.remaining_unassigned_meters ? parseFloat(lot.remaining_unassigned_meters) : 0) + oldAllocated;

      // Color and shade code resolution
      const targetColorId = updateDto.color_id || oldSplit.color_id;
      let shadeCode = oldSplit.shade_code;

      if (updateDto.color_id && updateDto.color_id !== oldSplit.color_id) {
        const colorResult = await tx
          .select()
          .from(mastersSchema.colors)
          .where(eq(mastersSchema.colors.id, updateDto.color_id));

        if (colorResult.length === 0) {
          throw new NotFoundException('Color not found');
        }

        const color = colorResult[0];
        shadeCode = `SHD-${lot.lot_id}-${color.color_code}`;
      }

      // Lock all pieces of this lot
      const pieceQuery = tx
        .select()
        .from(inwardSchema.inward_pieces)
        .where(eq(inwardSchema.inward_pieces.lot_id, lotId));
      const lotPiecesRaw = typeof (pieceQuery as any)?.for === 'function' ? await (pieceQuery as any).for('update') : await pieceQuery;
      const lotPieces = Array.isArray(lotPiecesRaw) ? lotPiecesRaw : [];

      // Fetch existing allocations across all pieces EXCEPT this split's allocations
      let otherAllocations: any[] = [];
      if (lotPieces.length > 0) {
        const pieceIds = lotPieces.map((p) => p.id);
        const allPieceAllocations = (await tx
          .select()
          .from(inwardSchema.shade_split_pieces)
          .where(inArray(inwardSchema.shade_split_pieces.piece_id, pieceIds))) || [];
        if (Array.isArray(allPieceAllocations)) {
          otherAllocations = allPieceAllocations.filter((a) => a && a.shade_split_id !== splitId);
        }
      }

      // Extract selected roll IDs
      let selectedPieceIds: string[] = [];
      if (updateDto.roll_ids && updateDto.roll_ids.length > 0) {
        selectedPieceIds = updateDto.roll_ids;
      } else if (updateDto.roll_allocations && updateDto.roll_allocations.length > 0) {
        selectedPieceIds = updateDto.roll_allocations.map((a) => a.piece_id);
      }

      const allocationsToInsert: { piece_id: string; allocated_meters: string }[] = [];
      let totalAllocatedFromRolls = 0;

      if (selectedPieceIds.length > 0) {
        for (const pieceId of selectedPieceIds) {
          const piece = lotPieces.find((p) => p.id === pieceId);
          if (!piece) {
            throw new BadRequestException(`Piece ${pieceId} does not belong to inward lot ${lot.lot_id}`);
          }

          // Check if allocated to other shade splits
          const isAllocatedToOther = otherAllocations.some((a) => a.piece_id === piece.id);
          if (isAllocatedToOther) {
            throw new ConflictException(
              `CONFLICT: Roll "${piece.piece_number}" is already allocated to another Shade Split.`
            );
          }

          const rollLength = parseFloat(piece.measured_length_m);
          totalAllocatedFromRolls += rollLength;
          allocationsToInsert.push({
            piece_id: piece.id,
            allocated_meters: piece.measured_length_m,
          });
        }
      } else if (lotPieces.length > 0 && (updateDto.roll_ids || updateDto.roll_allocations)) {
        throw new BadRequestException('Please select at least one physical roll for this Shade Split.');
      } else {
        totalAllocatedFromRolls = updateDto.allocated_meters ? parseFloat(updateDto.allocated_meters) : oldAllocated;
      }

      const newAllocated = totalAllocatedFromRolls;
      if (isNaN(newAllocated) || newAllocated <= 0) {
        throw new BadRequestException('Allocated meters must be positive');
      }

      if (newAllocated > effectiveLotRemaining + 0.0001) {
        throw new BadRequestException(
          `Allocated meters (${newAllocated.toFixed(3)}m) exceeds lot available unassigned balance (${effectiveLotRemaining.toFixed(3)}m)`
        );
      }

      // Reconcile and update lot remaining_unassigned_meters
      const newRemaining = (effectiveLotRemaining - newAllocated).toFixed(3);
      await tx
        .update(inwardSchema.inward_lots)
        .set({
          remaining_unassigned_meters: newRemaining,
          updated_at: new Date(),
        })
        .where(eq(inwardSchema.inward_lots.id, lotId));

      // Delete old shade_split_pieces records for this split
      await tx
        .delete(inwardSchema.shade_split_pieces)
        .where(eq(inwardSchema.shade_split_pieces.shade_split_id, splitId));

      // Insert new shade_split_pieces records
      const insertedAllocations: any[] = [];
      for (const alloc of allocationsToInsert) {
        const res = await tx
          .insert(inwardSchema.shade_split_pieces)
          .values({
            shade_split_id: splitId,
            piece_id: alloc.piece_id,
            allocated_meters: alloc.allocated_meters,
          } as any)
          .returning();
        insertedAllocations.push(res[0]);
      }

      // Update shade_splits row
      const updatePayload = {
        color_id: targetColorId,
        shade_code: shadeCode,
        allocated_meters: newAllocated.toFixed(3),
        remaining_meters: newAllocated.toFixed(3),
        updated_at: new Date(),
      };

      const updatedSplitResult = await tx
        .update(inwardSchema.shade_splits)
        .set(updatePayload as any)
        .where(eq(inwardSchema.shade_splits.id, splitId))
        .returning();

      // Update associated programs meters if unallocated
      await tx
        .update(programsSchema.programs)
        .set({
          assigned_shade_meters: newAllocated.toFixed(3),
          updated_at: new Date(),
        })
        .where(
          and(
            eq(programsSchema.programs.shade_split_id, splitId),
            inArray(programsSchema.programs.status, ['PENDING_ALLOTMENT', 'PENDING_RECIPE_APPROVAL', 'BLOCKED'])
          )
        );

      const updatedSplit = updatedSplitResult[0];

      // Audit log
      await this.auditService.logTx(tx, {
        userId,
        action: 'SHADE_SPLIT_UPDATED',
        entityType: 'shade_splits',
        entityId: splitId,
        oldData: oldSplit,
        newData: {
          ...updatedSplit,
          roll_allocations: insertedAllocations,
        },
      });

      return {
        ...updatedSplit,
        roll_allocations: insertedAllocations,
      };
    });
  }

  async deleteShadeSplit(lotId: string, splitId: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      // Row-level lock on lot
      const lockedLotResult = await tx
        .select()
        .from(inwardSchema.inward_lots)
        .where(eq(inwardSchema.inward_lots.id, lotId))
        .for('update');

      if (lockedLotResult.length === 0) {
        throw new NotFoundException('Inward lot not found');
      }

      const lot = lockedLotResult[0];

      // Lock target shade split
      const lockedSplitResult = await tx
        .select()
        .from(inwardSchema.shade_splits)
        .where(and(eq(inwardSchema.shade_splits.id, splitId), eq(inwardSchema.shade_splits.lot_id, lotId)))
        .for('update');

      if (lockedSplitResult.length === 0) {
        throw new NotFoundException('Shade split not found');
      }

      const split = lockedSplitResult[0];

      if (split.status !== 'PENDING') {
        throw new ConflictException(`Only PENDING shade splits can be deleted (current status: ${split.status})`);
      }

      // Fetch roll allocations for audit log
      const oldAllocations = await tx
        .select()
        .from(inwardSchema.shade_split_pieces)
        .where(eq(inwardSchema.shade_split_pieces.shade_split_id, splitId));

      // Check and delete any associated unallocated programs
      const associatedPrograms = await tx
        .select()
        .from(programsSchema.programs)
        .where(eq(programsSchema.programs.shade_split_id, splitId));

      for (const prog of associatedPrograms) {
        if (
          prog.status !== 'PENDING_ALLOTMENT' &&
          prog.status !== 'PENDING_RECIPE_APPROVAL' &&
          prog.status !== 'BLOCKED'
        ) {
          throw new ConflictException(
            `Cannot delete shade split because associated program ${prog.program_id} is in status ${prog.status}`
          );
        }

        // Delete program steps
        await tx
          .delete(programsSchema.program_steps)
          .where(eq(programsSchema.program_steps.program_id, prog.id));

        // Delete program
        await tx
          .delete(programsSchema.programs)
          .where(eq(programsSchema.programs.id, prog.id));

        // Audit log program deletion
        await this.auditService.logTx(tx, {
          userId,
          action: 'PROGRAM_DELETED',
          entityType: 'programs',
          entityId: prog.id,
          oldData: prog,
        });
      }

      // Calculate restored unassigned balance
      const restoredUnassigned = ((lot.remaining_unassigned_meters ? parseFloat(lot.remaining_unassigned_meters) : 0) + parseFloat(split.allocated_meters)).toFixed(3);

      // Update lot remaining_unassigned_meters
      await tx
        .update(inwardSchema.inward_lots)
        .set({
          remaining_unassigned_meters: restoredUnassigned,
          updated_at: new Date(),
        })
        .where(eq(inwardSchema.inward_lots.id, lotId));

      // Delete shade_split_pieces allocations
      await tx
        .delete(inwardSchema.shade_split_pieces)
        .where(eq(inwardSchema.shade_split_pieces.shade_split_id, splitId));

      // Delete shade split record
      await tx
        .delete(inwardSchema.shade_splits)
        .where(eq(inwardSchema.shade_splits.id, splitId));

      // Audit log
      await this.auditService.logTx(tx, {
        userId,
        action: 'SHADE_SPLIT_DELETED',
        entityType: 'shade_splits',
        entityId: splitId,
        oldData: {
          ...split,
          roll_allocations: oldAllocations,
        },
      });

      return {
        message: 'Shade split deleted and meters successfully restored',
        deleted_shade_split_id: splitId,
        restored_meters: split.allocated_meters,
        remaining_unassigned_meters: restoredUnassigned,
      };
    });
  }

  async findShadeSplitsForLot(lotId: string) {
    const lot = await this.findOneLot(lotId);
    return lot.shade_splits || [];
  }

  async removeLot(lotId: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(inwardSchema.inward_lots).where(eq(inwardSchema.inward_lots.id, lotId));
      if (existing.length === 0) throw new NotFoundException('Inward lot not found');

      const lot = existing[0];

      // Check if this is a parent stock receipt
      const childLots = await tx.select().from(inwardSchema.inward_lots).where(eq(inwardSchema.inward_lots.parent_lot_id, lotId));
      if (childLots.length > 0) {
        const childIds = childLots.map((c) => c.id);
        const [pieces, splits, programs, outward] = await Promise.all([
          tx.select({ id: inwardSchema.inward_pieces.id }).from(inwardSchema.inward_pieces).where(inArray(inwardSchema.inward_pieces.lot_id, childIds)),
          tx.select({ id: inwardSchema.shade_splits.id }).from(inwardSchema.shade_splits).where(inArray(inwardSchema.shade_splits.lot_id, childIds)),
          tx.select({ id: programsSchema.programs.id }).from(programsSchema.programs).where(inArray(programsSchema.programs.lot_id, childIds)),
          tx.select({ id: outwardSchema.outward_bills.id }).from(outwardSchema.outward_bills).where(inArray(outwardSchema.outward_bills.lot_id, childIds)),
        ]);

        const refCounts: string[] = [];
        if (pieces.length > 0) refCounts.push(`${pieces.length} physical piece(s)`);
        if (splits.length > 0) refCounts.push(`${splits.length} shade split(s)`);
        if (programs.length > 0) refCounts.push(`${programs.length} program(s)`);
        if (outward.length > 0) refCounts.push(`${outward.length} outward bill(s)`);

        if (refCounts.length > 0) {
          throw new ConflictException(`Cannot delete parent inward receipt because child quality lots have ${refCounts.join(', ')}.`);
        }

        // Delete child inventory movements and children
        await tx.delete(inventorySchema.inventory_movements).where(inArray(inventorySchema.inventory_movements.lot_id, childIds));
        await tx.delete(inwardSchema.inward_lots).where(inArray(inwardSchema.inward_lots.id, childIds));
      } else {
        // Standalone lot or child lot
        const [pieces, splits, programs, outward] = await Promise.all([
          tx.select({ id: inwardSchema.inward_pieces.id }).from(inwardSchema.inward_pieces).where(eq(inwardSchema.inward_pieces.lot_id, lotId)),
          tx.select({ id: inwardSchema.shade_splits.id }).from(inwardSchema.shade_splits).where(eq(inwardSchema.shade_splits.lot_id, lotId)),
          tx.select({ id: programsSchema.programs.id }).from(programsSchema.programs).where(eq(programsSchema.programs.lot_id, lotId)),
          tx.select({ id: outwardSchema.outward_bills.id }).from(outwardSchema.outward_bills).where(eq(outwardSchema.outward_bills.lot_id, lotId)),
        ]);

        const refCounts: string[] = [];
        if (pieces.length > 0) refCounts.push(`${pieces.length} physical piece(s)`);
        if (splits.length > 0) refCounts.push(`${splits.length} shade split(s)`);
        if (programs.length > 0) refCounts.push(`${programs.length} program(s)`);
        if (outward.length > 0) refCounts.push(`${outward.length} outward bill(s)`);

        if (refCounts.length > 0) {
          throw new ConflictException(`Cannot delete inward lot because it has ${refCounts.join(', ')}.`);
        }

        // Delete inventory movements if any draft exists
        await tx.delete(inventorySchema.inventory_movements).where(eq(inventorySchema.inventory_movements.lot_id, lotId));
      }

      const deleted = await tx.delete(inwardSchema.inward_lots).where(eq(inwardSchema.inward_lots.id, lotId)).returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DELETE_INWARD_LOT',
        entityType: 'inward_lots',
        entityId: lotId,
        oldData: lot,
        newData: null,
      });

      return { success: true, message: 'Inward lot deleted successfully', deleted: deleted[0] };
    });
  }

  async updateLot(id: string, updateDto: UpdateInwardLotDto, userId: string) {
    const existing = await this.db
      .select()
      .from(inwardSchema.inward_lots)
      .where(eq(inwardSchema.inward_lots.id, id))
      .limit(1);

    if (existing.length === 0) {
      throw new NotFoundException('Inward lot not found');
    }

    const currentLot = existing[0];
    const updateData: Partial<typeof inwardSchema.inward_lots.$inferInsert> = {
      updated_at: new Date(),
    };

    if (updateDto.remarks !== undefined) {
      updateData.remarks = updateDto.remarks ? updateDto.remarks.trim() : null;
    }
    if (updateDto.description !== undefined) {
      updateData.description = updateDto.description ? updateDto.description.trim() : null;
    }
    if (updateDto.lot_number !== undefined) {
      updateData.lot_number = updateDto.lot_number ? updateDto.lot_number.trim() : null;
    }
    if (updateDto.challan_number !== undefined) {
      updateData.challan_number = updateDto.challan_number ? updateDto.challan_number.trim() : null;
    }

    const [updated] = await this.db
      .update(inwardSchema.inward_lots)
      .set(updateData)
      .where(eq(inwardSchema.inward_lots.id, id))
      .returning();

    await this.auditService.log({
      userId,
      action: 'UPDATE_INWARD_LOT',
      entityType: 'inward_lots',
      entityId: id,
      oldData: currentLot,
      newData: updated,
    });

    return updated;
  }
}
