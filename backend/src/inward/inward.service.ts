import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as inwardSchema from '../drizzle/schema/inward.schema';
import * as inventorySchema from '../drizzle/schema/inventory.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import { eq, sql } from 'drizzle-orm';
import { CreateInwardLotDto } from './dto/create-inward-lot.dto';
import { CreateInwardPieceDto } from './dto/create-inward-piece.dto';
import { CreateShadeSplitDto } from './dto/create-shade-split.dto';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class InwardService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof inwardSchema & typeof inventorySchema & typeof mastersSchema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS lot_id_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS sample_id_seq START WITH 1 INCREMENT BY 1;`);
    } catch (err) {
      console.error('Failed to initialize inward sequences:', err);
    }
  }

  private formatDatePrefix(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
  }

  async createLot(createDto: CreateInwardLotDto, userId: string) {
    if (createDto.inward_type === 'MATERIAL_TRANSFER' && !createDto.voucher_number) {
      throw new BadRequestException('Voucher number is required for Material Transfer');
    }

    const totalMeters = parseFloat(createDto.total_received_meters);
    if (isNaN(totalMeters) || totalMeters <= 0) {
      throw new BadRequestException('Total received meters must be positive');
    }

    return await this.db.transaction(async (tx) => {
      try {
        const dateStr = this.formatDatePrefix();

        const lotSeqResult = await tx.execute(sql`SELECT 'LOT-' || ${dateStr} || '-' || lpad(nextval('lot_id_seq')::text, 4, '0') as code`);
        const firstLotRow = (lotSeqResult && lotSeqResult[0]) ? (lotSeqResult[0] as any) : null;
        const generatedLotId = firstLotRow?.code || `LOT-${dateStr}-0001`;

        const sampleSeqResult = await tx.execute(sql`SELECT 'SMP-' || ${dateStr} || '-' || lpad(nextval('sample_id_seq')::text, 4, '0') as code`);
        const firstSampleRow = (sampleSeqResult && sampleSeqResult[0]) ? (sampleSeqResult[0] as any) : null;
        const generatedSampleId = firstSampleRow?.code || `SMP-${dateStr}-0001`;

        const lotPayload = {
          lot_id: generatedLotId,
          sample_id: generatedSampleId,
          inward_type: createDto.inward_type,
          voucher_number: createDto.voucher_number || null,
          customer_id: createDto.customer_id,
          weaver_id: createDto.weaver_id,
          quality_id: createDto.quality_id,
          total_received_meters: createDto.total_received_meters,
          remaining_unassigned_meters: createDto.total_received_meters,
          status: 'RECEIVED',
          created_by: userId,
        };

        const lotResult = await tx.insert(inwardSchema.inward_lots).values(lotPayload as any).returning();
        const newLot = lotResult[0];

        // Transactional inventory RECEIPT creation
        await tx.insert(inventorySchema.inventory_movements).values({
          lot_id: newLot.id,
          piece_id: null,
          program_id: null,
          movement_type: 'RECEIPT',
          quantity_meters: createDto.total_received_meters,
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
        if (error.code === '23505') {
          throw new ConflictException('Lot ID or code already exists');
        }
        throw error;
      }
    });
  }

  async findAllLots() {
    return this.db.select().from(inwardSchema.inward_lots);
  }

  async findOneLot(id: string) {
    const lotResult = await this.db.select().from(inwardSchema.inward_lots).where(eq(inwardSchema.inward_lots.id, id));
    if (lotResult.length === 0) {
      throw new NotFoundException('Inward lot not found');
    }

    const pieces = await this.db.select().from(inwardSchema.inward_pieces).where(eq(inwardSchema.inward_pieces.lot_id, id));
    const shadeSplits = await this.db.select().from(inwardSchema.shade_splits).where(eq(inwardSchema.shade_splits.lot_id, id));

    return {
      ...lotResult[0],
      pieces,
      shade_splits: shadeSplits,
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
      throw new BadRequestException('Net weight must be positive');
    }
    if (length <= 0) {
      throw new BadRequestException('Measured length must be positive');
    }

    const lot = await this.findOneLot(lotId);

    return await this.db.transaction(async (tx) => {
      try {
        const barcode = `BAR-${lot.lot_id}-${createDto.piece_number}`;

        const piecePayload = {
          lot_id: lotId,
          piece_number: createDto.piece_number,
          gross_weight_kg: createDto.gross_weight_kg,
          tare_weight_kg: createDto.tare_weight_kg,
          net_weight_kg: net.toFixed(3),
          measured_length_m: createDto.measured_length_m,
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
        if (error.code === '23505') {
          throw new ConflictException('Piece number or barcode already exists');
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
    const allocated = parseFloat(createDto.allocated_meters);
    if (isNaN(allocated) || allocated <= 0) {
      throw new BadRequestException('Allocated meters must be positive');
    }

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
      const remainingUnassigned = parseFloat(lot.remaining_unassigned_meters);

      if (allocated > remainingUnassigned) {
        throw new BadRequestException('Allocated meters exceed remaining unassigned meters');
      }

      // Fetch color to derive shade code
      const colorResult = await tx
        .select()
        .from(mastersSchema.colors)
        .where(eq(mastersSchema.colors.id, createDto.color_id));

      if (colorResult.length === 0) {
        throw new NotFoundException('Color not found');
      }

      const color = colorResult[0];
      const shadeCode = `SHD-${lot.lot_id}-${color.color_code}`;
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
        color_id: createDto.color_id,
        shade_code: shadeCode,
        allocated_meters: createDto.allocated_meters,
        remaining_meters: createDto.allocated_meters,
        status: 'PENDING',
      };

      const splitResult = await tx.insert(inwardSchema.shade_splits).values(splitPayload as any).returning();
      const newSplit = splitResult[0];

      // Write transactional audit log
      await this.auditService.logTx(tx, {
        userId,
        action: 'SHADE_SPLIT_CREATED',
        entityType: 'shade_splits',
        entityId: newSplit.id,
        newData: newSplit,
      });

      return newSplit;
    });
  }

  async findShadeSplitsForLot(lotId: string) {
    await this.findOneLot(lotId);
    return this.db.select().from(inwardSchema.shade_splits).where(eq(inwardSchema.shade_splits.lot_id, lotId));
  }
}
