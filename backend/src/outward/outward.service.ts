import { Injectable, Inject, NotFoundException, BadRequestException, UnprocessableEntityException, ConflictException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { eq, and, or, sql, asc, inArray } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import * as outwardSchema from '../drizzle/schema/outward.schema';
import * as inwardSchema from '../drizzle/schema/inward.schema';
import * as inventorySchema from '../drizzle/schema/inventory.schema';
import * as mastersSchema from '../drizzle/schema/masters.schema';
import { ImportOutwardLotsDto } from './dto/import-outward-lots.dto';
import { pgErrorCode } from '../common/utils/pg-error';

type Schema = typeof outwardSchema & typeof inwardSchema & typeof inventorySchema & typeof mastersSchema;

@Injectable()
export class OutwardService {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    private auditService: AuditService,
    private planningGateway: PlanningGateway,
  ) {}

  private parseOutwardDate(val?: string | null, rowNum?: number): Date {
    const rowPrefix = rowNum !== undefined ? `Row #${rowNum}: ` : '';
    if (!val || !String(val).trim()) {
      return new Date();
    }
    const trimmed = String(val).trim();
    // YYYY-MM-DD or YYYY/MM/DD
    const isoMatch = trimmed.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:T.*)?$/);
    if (isoMatch) {
      const y = parseInt(isoMatch[1], 10);
      const m = parseInt(isoMatch[2], 10);
      const d = parseInt(isoMatch[3], 10);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        const dt = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
        if (dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) {
          return dt;
        }
      }
    }
    // DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = trimmed.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
    if (dmyMatch) {
      const d = parseInt(dmyMatch[1], 10);
      const m = parseInt(dmyMatch[2], 10);
      const y = parseInt(dmyMatch[3], 10);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        const dt = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
        if (dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) {
          return dt;
        }
      }
    }
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      return parsed;
    }
    throw new BadRequestException(`${rowPrefix}Invalid Outward Date "${val}". Please use DD/MM/YYYY or YYYY-MM-DD format.`);
  }

  async importOutwardLots(dto: ImportOutwardLotsDto, userId: string) {
    if (!dto.rows || dto.rows.length === 0) {
      throw new BadRequestException('At least one outward row must be provided');
    }

    // 1. Pre-transaction row format validation
    for (let i = 0; i < dto.rows.length; i++) {
      const row = dto.rows[i];
      const rowNum = i + 1;
      if (!row.lot_number || !row.lot_number.trim()) {
        throw new BadRequestException(`Row #${rowNum}: Lot Number is required`);
      }
      this.parseOutwardDate(row.outward_date, rowNum);

      if (row.outward_takas !== undefined && row.outward_takas !== null && String(row.outward_takas).trim() !== '') {
        const takas = Number(row.outward_takas);
        if (isNaN(takas) || takas < 0 || !Number.isInteger(takas)) {
          throw new BadRequestException(`Row #${rowNum}: Outward Takas must be a non-negative integer`);
        }
      }

      const meters = parseFloat(row.outward_meters);
      if (isNaN(meters) || meters <= 0) {
        throw new BadRequestException(`Row #${rowNum}: Outward Meters is required and must be positive`);
      }
    }

    const batchId = randomUUID();

    // 2. Transaction execution
    return await this.db.transaction(async (tx) => {
      const results: any[] = [];
      const skippedLots: any[] = [];

      for (let i = 0; i < dto.rows.length; i++) {
        const row = dto.rows[i];
        const rowNum = i + 1;
        const lotNumTrim = row.lot_number.trim();
        const partyTrim = row.party_name?.trim();
        const qualityTrim = row.quality_name?.trim();
        const parsedDate = this.parseOutwardDate(row.outward_date, rowNum);
        const takas = row.outward_takas !== undefined && row.outward_takas !== null && String(row.outward_takas).trim() !== ''
          ? Number(row.outward_takas)
          : 0;
        const meters = parseFloat(row.outward_meters);
        const fMeters = row.f_meters !== undefined && row.f_meters !== null && String(row.f_meters).trim() !== ''
          ? parseFloat(String(row.f_meters)).toFixed(3)
          : null;
        const sMeters = row.s_meters !== undefined && row.s_meters !== null && String(row.s_meters).trim() !== ''
          ? parseFloat(String(row.s_meters)).toFixed(3)
          : null;
        const billNumber = (row.bill_number || row.challan_number || '').trim() || null;

        // Build lot matching conditions (Primary match: Lot No. + Customer)
        const conditions: any[] = [
          sql`${inwardSchema.inward_lots.parent_lot_id} IS NOT NULL`,
          or(
            sql`LOWER(TRIM(${inwardSchema.inward_lots.lot_id})) = LOWER(${lotNumTrim})`,
            sql`LOWER(TRIM(${inwardSchema.inward_lots.lot_number})) = LOWER(${lotNumTrim})`,
            sql`${inwardSchema.inward_lots.parent_lot_id} IN (
              SELECT id FROM inward_lots WHERE parent_lot_id IS NULL AND (
                LOWER(TRIM(lot_id)) = LOWER(${lotNumTrim}) OR
                LOWER(TRIM(COALESCE(lot_number, ''))) = LOWER(${lotNumTrim})
              )
            )`
          ),
        ];

        if (partyTrim) {
          conditions.push(
            or(
              sql`${inwardSchema.inward_lots.customer_id} IN (
                SELECT id FROM customers WHERE LOWER(TRIM(company_name)) = LOWER(${partyTrim}) OR LOWER(TRIM(customer_code)) = LOWER(${partyTrim})
              )`,
              sql`${inwardSchema.inward_lots.parent_lot_id} IN (
                SELECT id FROM inward_lots WHERE customer_id IN (
                  SELECT id FROM customers WHERE LOWER(TRIM(company_name)) = LOWER(${partyTrim}) OR LOWER(TRIM(customer_code)) = LOWER(${partyTrim})
                )
              )`
            )
          );
        }

        // Lock child lot record
        let lotRows: any[];
        try {
          lotRows = await tx
            .select()
            .from(inwardSchema.inward_lots)
            .where(and(...conditions))
            .for('update', { noWait: true });
        } catch (err: any) {
          if (pgErrorCode(err) === '55P03') {
            throw new ConflictException(`LOCK_CONTENTION: Lot "${lotNumTrim}" is currently being modified by another transaction.`);
          }
          throw err;
        }

        if (lotRows.length === 0) {
          const details = [
            `Lot "${lotNumTrim}"`,
            partyTrim ? `Customer "${partyTrim}"` : null,
          ].filter(Boolean).join(', ');
          throw new NotFoundException(`Row #${rowNum}: Inward child lot not found matching ${details}.`);
        }

        // Prefer child lots whose own Lot ID / Lot No. matches exactly. Matching through the parent
        // receipt is only a fallback for receipts that carry the lot number on the header alone;
        // otherwise every sibling of the intended lot would make the row ambiguous.
        if (lotRows.length > 1) {
          const key = lotNumTrim.toLowerCase();
          const direct = lotRows.filter(
            (l) => (l.lot_id || '').trim().toLowerCase() === key || (l.lot_number || '').trim().toLowerCase() === key,
          );
          if (direct.length > 0) {
            lotRows = direct;
          }
        }

        // Secondary check: If multiple child lots match Lot No. + Customer, disambiguate using quality
        if (lotRows.length > 1 && qualityTrim) {
          const qualityIds = lotRows.map((l) => l.quality_id).filter(Boolean);
          if (qualityIds.length > 0) {
            const qualities = await tx
              .select({
                id: mastersSchema.qualities.id,
                name: mastersSchema.qualities.quality_name,
                code: mastersSchema.qualities.quality_code,
              })
              .from(mastersSchema.qualities)
              .where(inArray(mastersSchema.qualities.id, qualityIds));
            const qualMap = new Map(qualities.map((q) => [q.id, q]));

            const norm = (s: string) =>
              s.toLowerCase().replace(/^dyed\s+/i, '').replace(/\s+/g, ' ').trim();
            const targetQ = norm(qualityTrim);

            const matches = lotRows.filter((l) => {
              const q = qualMap.get(l.quality_id);
              if (!q) return false;
              const qName = norm(q.name || (q as any).quality_name || '');
              const qCode = norm(q.code || (q as any).quality_code || '');
              return (
                qName === targetQ ||
                qCode === targetQ ||
                qName.includes(targetQ) ||
                targetQ.includes(qName)
              );
            });

            if (matches.length === 1) {
              lotRows = matches;
            }
          }
        }

        if (lotRows.length > 1) {
          const details = [
            `Lot "${lotNumTrim}"`,
            partyTrim ? `Customer "${partyTrim}"` : null,
            qualityTrim ? `Quality "${qualityTrim}"` : null,
          ].filter(Boolean).join(', ');
          throw new UnprocessableEntityException(`Row #${rowNum}: Ambiguous match - multiple child lots found matching ${details}.`);
        }

        const lot = lotRows[0];

        // Authoritative query: current outward totals from lot_outward_transactions
        const [sumRes] = await tx
          .select({
            total_takas: sql<number>`COALESCE(SUM(${inwardSchema.lot_outward_transactions.outward_takas}), 0)::int`,
            total_meters: sql<string>`COALESCE(SUM(${inwardSchema.lot_outward_transactions.outward_meters}), 0)::text`,
          })
          .from(inwardSchema.lot_outward_transactions)
          .where(eq(inwardSchema.lot_outward_transactions.lot_id, lot.id));

        const currentOutwardTakas = Number(sumRes?.total_takas || 0);
        const currentOutwardMeters = parseFloat(sumRes?.total_meters || '0');

        const receivedTakas = lot.received_takas !== null && lot.received_takas !== undefined ? Number(lot.received_takas) : 0;
        const receivedMeters = lot.total_received_meters ? parseFloat(lot.total_received_meters) : 0;

        const remainingTakas = Math.max(0, receivedTakas - currentOutwardTakas);
        const remainingMeters = Math.max(0, receivedMeters - currentOutwardMeters);

        // Check if lot is already fully outwarded:
        // Fully outwarded means FULLY_OUTWARDED OR remainingMeters <= 0.001; do not require receivedMeters > 0.
        const isAlreadyFullyOutwarded = lot.outward_status === 'FULLY_OUTWARDED' || remainingMeters <= 0.001;
        if (isAlreadyFullyOutwarded) {
          skippedLots.push({
            lot_number: lot.lot_number || lot.lot_id,
            reason: 'Already fully outwarded',
          });
          continue;
        }

        // Validations for manual outward flow: meters cannot exceed remaining
        if (row.balance_meters === undefined && meters > remainingMeters + 0.001) {
          throw new UnprocessableEntityException(
            `Row #${rowNum}: Outward Meters (${meters.toFixed(3)}m) exceeds current remaining meters (${remainingMeters.toFixed(3)}m) for lot "${lot.lot_number || lot.lot_id}". Received: ${receivedMeters.toFixed(3)}m, Already Outwarded: ${currentOutwardMeters.toFixed(3)}m.`
          );
        }

        // Insert into lot_outward_transactions
        const [insertedTx] = await tx
          .insert(inwardSchema.lot_outward_transactions)
          .values({
            lot_id: lot.id,
            outward_date: parsedDate,
            outward_takas: takas,
            outward_meters: meters.toFixed(3),
            f_meters: fMeters,
            s_meters: sMeters,
            challan_number: billNumber,
            remarks: row.remarks?.trim() || null,
            import_batch_id: batchId,
            created_by: userId,
          })
          .returning();

        // Calculate new outward status:
        // When balance_meters is supplied (from Excel import), it is the authoritative status source:
        // Bal gMts > 0 -> PARTIALLY_OUTWARDED
        // Bal gMts == 0 or blank/null -> FULLY_OUTWARDED
        // When balance_meters is not supplied (manual entry), status is determined by meters completion (Takas NEVER determine completion).
        let newOutwardStatus = 'AVAILABLE';
        if (row.balance_meters !== undefined) {
          const balTrimmed = String(row.balance_meters ?? '').trim();
          if (balTrimmed === '' || balTrimmed === null) {
            newOutwardStatus = 'FULLY_OUTWARDED';
          } else {
            const balNum = parseFloat(balTrimmed);
            if (isNaN(balNum) || balNum <= 0.001) {
              newOutwardStatus = 'FULLY_OUTWARDED';
            } else {
              newOutwardStatus = 'PARTIALLY_OUTWARDED';
            }
          }
        } else {
          const newTotalMeters = currentOutwardMeters + meters;
          const isMetersComplete = receivedMeters > 0 && newTotalMeters >= receivedMeters - 0.001;
          if (isMetersComplete) {
            newOutwardStatus = 'FULLY_OUTWARDED';
          } else if (newTotalMeters > 0) {
            newOutwardStatus = 'PARTIALLY_OUTWARDED';
          }
        }

        // Update lot's outward_status (keep status untouched)
        await tx
          .update(inwardSchema.inward_lots)
          .set({
            outward_status: newOutwardStatus,
            updated_at: new Date(),
          })
          .where(eq(inwardSchema.inward_lots.id, lot.id));

        // Insert into inventory_movements
        await tx.insert(inventorySchema.inventory_movements).values({
          lot_id: lot.id,
          piece_id: null,
          program_id: null,
          movement_type: 'LOT_OUTWARD',
          quantity_meters: meters.toFixed(3),
          quantity_kg: null,
          reference_type: 'lot_outward_transactions',
          reference_id: insertedTx.id,
          created_by: userId,
        });

        // Audit log
        await this.auditService.logTx(tx, {
          userId,
          action: 'LOT_OUTWARD_CREATED',
          entityType: 'lot_outward_transactions',
          entityId: insertedTx.id,
          newData: {
            lot_id: lot.id,
            lot_code: lot.lot_id,
            lot_number: lot.lot_number,
            outward_takas: takas,
            outward_meters: meters.toFixed(3),
            f_meters: fMeters,
            s_meters: sMeters,
            outward_date: parsedDate,
            challan_number: insertedTx.challan_number,
            outward_status: newOutwardStatus,
            party_name: partyTrim || null,
            quality_name: qualityTrim || null,
            balance_meters: row.balance_meters ?? null,
          },
          result: 'SUCCESS',
        });

        results.push(insertedTx);
      }

      return {
        success: true,
        message: `Successfully imported ${results.length} outward transaction(s).${skippedLots.length > 0 ? ` (${skippedLots.length} lot(s) skipped — already fully outwarded)` : ''}`,
        importedCount: results.length,
        skippedCount: skippedLots.length,
        skippedLots,
        errorCount: 0,
        batchId,
        transactions: results,
      };
    });
  }

  async getOutwardTransactionsForLot(lotId: string) {
    const lotRows = await this.db
      .select({
        id: inwardSchema.inward_lots.id,
        lot_id: inwardSchema.inward_lots.lot_id,
        lot_number: inwardSchema.inward_lots.lot_number,
        received_takas: inwardSchema.inward_lots.received_takas,
        total_received_meters: inwardSchema.inward_lots.total_received_meters,
        outward_status: inwardSchema.inward_lots.outward_status,
      })
      .from(inwardSchema.inward_lots)
      .where(eq(inwardSchema.inward_lots.id, lotId));

    if (lotRows.length === 0) {
      throw new NotFoundException('Inward lot not found');
    }

    const lot = lotRows[0];

    const transactions = await this.db
      .select()
      .from(inwardSchema.lot_outward_transactions)
      .where(
        or(
          eq(inwardSchema.lot_outward_transactions.lot_id, lotId),
          sql`${inwardSchema.lot_outward_transactions.lot_id} IN (
            SELECT id FROM inward_lots WHERE parent_lot_id = ${lotId}
          )`
        )
      )
      .orderBy(asc(inwardSchema.lot_outward_transactions.outward_date), asc(inwardSchema.lot_outward_transactions.created_at));

    const totalTakasOutwarded = transactions.reduce((sum, tx) => sum + tx.outward_takas, 0);
    const totalMetersOutwarded = transactions.reduce((sum, tx) => sum + parseFloat(tx.outward_meters), 0);

    const receivedTakas = lot.received_takas ?? 0;
    const receivedMeters = lot.total_received_meters ? parseFloat(lot.total_received_meters) : 0;

    const remainingTakas = Math.max(0, receivedTakas - totalTakasOutwarded);
    const remainingMeters = Math.max(0, receivedMeters - totalMetersOutwarded);

    let outwardStatus = lot.outward_status || 'AVAILABLE';
    if (receivedMeters > 0 && remainingMeters <= 0.001) {
      outwardStatus = 'FULLY_OUTWARDED';
    } else if (totalTakasOutwarded > 0 || totalMetersOutwarded > 0) {
      if (outwardStatus === 'AVAILABLE') {
        outwardStatus = 'PARTIALLY_OUTWARDED';
      }
    }

    return {
      lot,
      transactions,
      summary: {
        received_takas: receivedTakas,
        received_meters: receivedMeters.toFixed(3),
        outward_takas: totalTakasOutwarded,
        outward_meters: totalMetersOutwarded.toFixed(3),
        remaining_takas: remainingTakas,
        remaining_meters: remainingMeters.toFixed(3),
        outward_status: outwardStatus,
      },
    };
  }
}

