import 'reflect-metadata';
import { InwardService } from './inward.service';

describe('Inward Excel Import — Skip Existing Lot IDs', () => {
  let service: InwardService;
  let mockDb: any;
  let existingLotsInDb: Array<{ lot_id: string; lot_number: string }>;
  let insertedRows: any[];

  beforeEach(() => {
    insertedRows = [];
    existingLotsInDb = [
      { lot_id: '10706', lot_number: '10706' },
      { lot_id: '10821', lot_number: '10821' },
    ];

    mockDb = {
      execute: jest.fn().mockResolvedValue([]),
      transaction: jest.fn(async (cb) => {
        const mockTx = {
          execute: jest.fn().mockImplementation((query) => {
            const str = query.queryChunks ? query.queryChunks.join('') : String(query);
            if (str.includes('inward_receipt_seq')) return [{ code: 'INW-20260922-0001' }];
            if (str.includes('lot_id_seq')) return [{ code: 'LOT-20260922-0001' }];
            if (str.includes('sample_id_seq')) return [{ code: 'SMP-20260922-0001' }];
            return [];
          }),
          insert: jest.fn().mockImplementation(() => ({
            values: jest.fn().mockImplementation((val) => {
              insertedRows.push(val);
              return {
                returning: jest.fn().mockReturnValue([{ id: 'mock-id', ...val }]),
              };
            }),
          })),
        };
        return cb(mockTx);
      }),
      select: jest.fn().mockImplementation((fields) => ({
        from: jest.fn().mockImplementation((table) => ({
          where: jest.fn().mockImplementation(() => {
            // If selecting from inward_lots (Step 0)
            if (fields && fields.lot_id && fields.lot_number) {
              return Promise.resolve(existingLotsInDb);
            }
            // If selecting masters (customers, qualities, etc.)
            return Promise.resolve([
              { id: 'cust-1', company_name: 'Customer 1' },
              { id: 'qual-1', quality_name: 'Quality 1', customer_scope: 'GLOBAL', is_active: true },
            ]);
          }),
        })),
      })),
    };

    service = new InwardService(
      mockDb,
      { logTx: jest.fn().mockResolvedValue(undefined) } as any,
      {} as any,
    );
  });

  it('skips existing lot IDs in inward_lots, imports new lots, and returns Skipped Entries with summary counts', async () => {
    const payload = {
      lots: [
        {
          customer_id: 'cust-1',
          quality_id: 'qual-1',
          lot_number: '10706',
          total_received_meters: '100.000',
          received_takas: 2,
        },
        {
          customer_id: 'cust-1',
          quality_id: 'qual-1',
          lot_number: '10821',
          total_received_meters: '200.000',
          received_takas: 3,
        },
        {
          customer_id: 'cust-1',
          quality_id: 'qual-1',
          lot_number: '10999',
          total_received_meters: '300.000',
          received_takas: 4,
        },
      ],
    };

    const result = await service.importExcelLots(payload as any, 'user-uuid');

    expect(result.success).toBe(true);
    expect(result.importedLotsCount).toBe(1);
    expect(result.skippedCount).toBe(2);
    expect(result.errorCount).toBe(0);
    expect(result.skippedEntries).toEqual([
      { lot_id: '10706', reason: 'Already exists' },
      { lot_id: '10821', reason: 'Already exists' },
    ]);

    // Check inserted lot is only the new lot (10999)
    const childLots = insertedRows.filter((r) => r.parent_lot_id);
    expect(childLots).toHaveLength(1);
    expect(childLots[0].lot_id).toBe('10999');
  });

  it('skips duplicate lot ID within the same Excel batch', async () => {
    const payload = {
      lots: [
        {
          customer_id: 'cust-1',
          quality_id: 'qual-1',
          lot_number: '10999',
          total_received_meters: '100.000',
          received_takas: 1,
        },
        {
          customer_id: 'cust-1',
          quality_id: 'qual-1',
          lot_number: '10999',
          total_received_meters: '100.000',
          received_takas: 1,
        },
      ],
    };

    const result = await service.importExcelLots(payload as any, 'user-uuid');

    expect(result.success).toBe(true);
    expect(result.importedLotsCount).toBe(1);
    expect(result.skippedCount).toBe(1);
    expect(result.skippedEntries).toEqual([
      { lot_id: '10999', reason: 'Already exists' },
    ]);
  });

  it('completes successfully with Imported = 0 when all rows are duplicates/already exist', async () => {
    const payload = {
      lots: [
        {
          customer_id: 'cust-1',
          quality_id: 'qual-1',
          lot_id: '10706',
          lot_number: '10706',
          total_received_meters: '100.000',
        },
        {
          customer_id: 'cust-1',
          quality_id: 'qual-1',
          lot_id: '10821',
          lot_number: '10821',
          total_received_meters: '200.000',
        },
      ],
    };

    const result = await service.importExcelLots(payload as any, 'user-uuid');

    expect(result.success).toBe(true);
    expect(result.importedLotsCount).toBe(0);
    expect(result.skippedCount).toBe(2);
    expect(result.errorCount).toBe(0);
    expect(result.receiptsCount).toBe(0);
    expect(result.rollsCount).toBe(0);
    expect(result.skippedEntries).toEqual([
      { lot_id: '10706', reason: 'Already exists' },
      { lot_id: '10821', reason: 'Already exists' },
    ]);
    expect(insertedRows).toHaveLength(0);
  });

  it('handles case-insensitive and trimmed lot IDs correctly', async () => {
    const payload = {
      lots: [
        {
          customer_id: 'cust-1',
          quality_id: 'qual-1',
          lot_number: '  10706  ',
          total_received_meters: '100.000',
        },
      ],
    };

    const result = await service.importExcelLots(payload as any, 'user-uuid');

    expect(result.success).toBe(true);
    expect(result.importedLotsCount).toBe(0);
    expect(result.skippedCount).toBe(1);
    expect(result.skippedEntries[0].reason).toBe('Already exists');
  });

  it('imports all rows when none exist in inward_lots', async () => {
    existingLotsInDb = [];

    const payload = {
      lots: [
        {
          customer_id: 'cust-1',
          quality_id: 'qual-1',
          lot_number: 'LOT-NEW-1',
          total_received_meters: '100.000',
          received_takas: 1,
        },
        {
          customer_id: 'cust-1',
          quality_id: 'qual-1',
          lot_number: 'LOT-NEW-2',
          total_received_meters: '150.000',
          received_takas: 2,
        },
      ],
    };

    const result = await service.importExcelLots(payload as any, 'user-uuid');

    expect(result.success).toBe(true);
    expect(result.importedLotsCount).toBe(2);
    expect(result.skippedCount).toBe(0);
    expect(result.skippedEntries).toHaveLength(0);
    expect(result.errorCount).toBe(0);
  });
});
