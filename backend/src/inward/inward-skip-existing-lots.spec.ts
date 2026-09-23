import 'reflect-metadata';
import { InwardService } from './inward.service';

describe('Inward Excel Import — Skip Existing Lot IDs', () => {
  let service: InwardService;
  let mockDb: any;
  let existingLotsInDb: Array<{ customer_id?: string; lot_id: string; lot_number: string; challan_number?: string | null }>;
  let insertedRows: any[];

  let mockTxExistingLots: any[] = [];

  beforeEach(() => {
    insertedRows = [];
    mockTxExistingLots = [];
    existingLotsInDb = [
      { customer_id: 'cust-1', lot_id: '10706', lot_number: '10706' },
      { customer_id: 'cust-1', lot_id: '10821', lot_number: '10821' },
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
          select: jest.fn().mockImplementation(() => ({
            from: jest.fn().mockImplementation(() => ({
              where: jest.fn().mockImplementation(() => {
                const p: any = Promise.resolve(mockTxExistingLots);
                p.limit = jest.fn().mockImplementation(() => Promise.resolve(mockTxExistingLots));
                return p;
              }),
            })),
          })),
          insert: jest.fn().mockImplementation(() => ({
            values: jest.fn().mockImplementation((val) => {
              if (Array.isArray(val)) {
                insertedRows.push(...val);
                return {
                  returning: jest.fn().mockReturnValue(val.map((item, idx) => ({ id: `mock-piece-${insertedRows.length + idx}`, ...item }))),
                };
              }
              insertedRows.push(val);
              return {
                returning: jest.fn().mockReturnValue([{ id: `mock-lot-${insertedRows.length}`, ...val }]),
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
              { id: 'cust-2', company_name: 'Customer 2' },
              { id: 'cust-3', company_name: 'Customer 3' },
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

  describe('Customer + Lot No. Composite Uniqueness', () => {
    it('Different customer + same lot → allowed in Excel import', async () => {
      // cust-1 already has lot 10706 in existingLotsInDb
      const payload = {
        lots: [
          {
            customer_id: 'cust-2',
            quality_id: 'qual-1',
            lot_number: '10706',
            total_received_meters: '100.000',
            received_takas: 2,
          },
        ],
      };

      const result = await service.importExcelLots(payload as any, 'user-uuid');

      expect(result.success).toBe(true);
      expect(result.importedLotsCount).toBe(1);
      expect(result.skippedCount).toBe(0);
      expect(result.skippedEntries).toHaveLength(0);

      const childLots = insertedRows.filter((r) => r.parent_lot_id);
      expect(childLots).toHaveLength(1);
      expect(childLots[0].lot_id).toBe('10706');
      expect(childLots[0].customer_id).toBe('cust-2');
    });

    it('Same lot belonging to another customer is imported while existing customer + lot is skipped', async () => {
      // cust-1 has 10706 in DB. cust-2 importing 10706 should be allowed; cust-1 importing 10706 should be skipped.
      const payload = {
        lots: [
          {
            customer_id: 'cust-1',
            quality_id: 'qual-1',
            lot_number: '10706',
            total_received_meters: '100.000',
          },
          {
            customer_id: 'cust-2',
            quality_id: 'qual-1',
            lot_number: '10706',
            total_received_meters: '150.000',
          },
        ],
      };

      const result = await service.importExcelLots(payload as any, 'user-uuid');

      expect(result.success).toBe(true);
      expect(result.importedLotsCount).toBe(1);
      expect(result.skippedCount).toBe(1);
      expect(result.skippedEntries).toEqual([
        { lot_id: '10706', reason: 'Already exists' },
      ]);

      const childLots = insertedRows.filter((r) => r.parent_lot_id);
      expect(childLots).toHaveLength(1);
      expect(childLots[0].customer_id).toBe('cust-2');
      expect(childLots[0].lot_id).toBe('10706');
    });

    it('Excel duplicate check uses customer + lot: intra-batch different customers allowed, same customer skipped', async () => {
      const payload = {
        lots: [
          {
            customer_id: 'cust-1',
            quality_id: 'qual-1',
            lot_number: 'LOT-NEW-BATCH',
            total_received_meters: '100.000',
          },
          {
            customer_id: 'cust-2',
            quality_id: 'qual-1',
            lot_number: 'LOT-NEW-BATCH',
            total_received_meters: '120.000',
          },
          {
            customer_id: 'cust-1',
            quality_id: 'qual-1',
            lot_number: 'LOT-NEW-BATCH',
            total_received_meters: '100.000',
          },
        ],
      };

      const result = await service.importExcelLots(payload as any, 'user-uuid');

      expect(result.success).toBe(true);
      expect(result.importedLotsCount).toBe(2);
      expect(result.skippedCount).toBe(1);
      expect(result.skippedEntries).toEqual([
        { lot_id: 'LOT-NEW-BATCH', reason: 'Already exists' },
      ]);

      const childLots = insertedRows.filter((r) => r.parent_lot_id);
      expect(childLots).toHaveLength(2);
      expect(childLots.map((c) => c.customer_id).sort()).toEqual(['cust-1', 'cust-2']);
    });

    it('Manual createLot: Same customer + same lot → duplicate (throws ConflictException)', async () => {
      mockTxExistingLots = [{ id: 'existing-lot-id' }];

      await expect(
        service.createLot(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-1',
            quality_id: 'qual-1',
            lot_number: '10706',
            total_received_meters: '100.000',
          } as any,
          'user-uuid'
        )
      ).rejects.toThrow('already exists');
    });

    it('Manual createLot: Different customer + same lot → allowed', async () => {
      // When checking for cust-2 + 10706, no existing lot found
      mockTxExistingLots = [];

      const result = await service.createLot(
        {
          inward_type: 'MATERIAL_TRANSFER',
          customer_id: 'cust-2',
          quality_id: 'qual-1',
          lot_number: '10706',
          total_received_meters: '100.000',
        } as any,
        'user-uuid'
      );

      expect(result).toBeDefined();
      expect(result.lot_id).toBe('10706');
      expect(result.customer_id).toBe('cust-2');
    });

    it('Manual createMultipleLots: Same customer + same lot → duplicate (throws ConflictException)', async () => {
      mockTxExistingLots = [{ id: 'existing-lot-id' }];

      await expect(
        service.createMultipleLots(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-1',
            lots: [
              {
                quality_id: 'qual-1',
                lot_number: '10706',
                total_received_meters: '100.000',
              },
            ],
          } as any,
          'user-uuid'
        )
      ).rejects.toThrow('already exists');
    });

    it('Manual createMultipleLots: Different customer + same lot → allowed', async () => {
      mockTxExistingLots = [];

      const result = await service.createMultipleLots(
        {
          inward_type: 'MATERIAL_TRANSFER',
          customer_id: 'cust-2',
          lots: [
            {
              quality_id: 'qual-1',
              lot_number: '10706',
              total_received_meters: '100.000',
            },
          ],
        } as any,
        'user-uuid'
      );

      expect(result).toBeDefined();
      expect(result.children).toHaveLength(1);
      expect(result.children[0].lot_id).toBe('10706');
      expect(result.children[0].customer_id).toBe('cust-2');
    });
  });

  describe('Customer + Lot + Challan Uniqueness & Piece Barcode Global Uniqueness', () => {
    describe('Excel Import Challan Uniqueness', () => {
      it('Same customer + same lot + different challan → ALLOW import', async () => {
        // DB has cust-1, lot 5060 with challan CH-100
        existingLotsInDb = [
          { customer_id: 'cust-1', lot_id: '5060', lot_number: '5060', challan_number: 'CH-100' } as any,
        ];

        const payload = {
          lots: [
            {
              customer_id: 'cust-1',
              quality_id: 'qual-1',
              lot_number: '5060',
              challan_number: 'CH-200',
              total_received_meters: '500.000',
              received_takas: 2,
            },
          ],
        };

        const result = await service.importExcelLots(payload as any, 'user-uuid');

        expect(result.success).toBe(true);
        expect(result.importedLotsCount).toBe(1);
        expect(result.skippedCount).toBe(0);
        expect(result.skippedEntries).toHaveLength(0);

        const childLots = insertedRows.filter((r) => r.parent_lot_id);
        expect(childLots).toHaveLength(1);
        expect(childLots[0].lot_id).toBe('5060');
        expect(childLots[0].customer_id).toBe('cust-1');
        expect(childLots[0].challan_number).toBe('CH-200');
      });

      it('Same customer + same lot + same challan → DUPLICATE / SKIP', async () => {
        existingLotsInDb = [
          { customer_id: 'cust-1', lot_id: '5060', lot_number: '5060', challan_number: 'CH-100' } as any,
        ];

        const payload = {
          lots: [
            {
              customer_id: 'cust-1',
              quality_id: 'qual-1',
              lot_number: '5060',
              challan_number: 'CH-100',
              total_received_meters: '500.000',
            },
          ],
        };

        const result = await service.importExcelLots(payload as any, 'user-uuid');

        expect(result.success).toBe(true);
        expect(result.importedLotsCount).toBe(0);
        expect(result.skippedCount).toBe(1);
        expect(result.skippedEntries).toEqual([
          { lot_id: '5060', reason: 'Already exists' },
        ]);
      });

      it('Same customer + same lot + missing/blank challan on both → DUPLICATE / SKIP', async () => {
        existingLotsInDb = [
          { customer_id: 'cust-1', lot_id: '5060', lot_number: '5060', challan_number: '' } as any,
        ];

        const payload = {
          lots: [
            {
              customer_id: 'cust-1',
              quality_id: 'qual-1',
              lot_number: '5060',
              challan_number: '   ',
              total_received_meters: '500.000',
            },
          ],
        };

        const result = await service.importExcelLots(payload as any, 'user-uuid');

        expect(result.success).toBe(true);
        expect(result.importedLotsCount).toBe(0);
        expect(result.skippedCount).toBe(1);
        expect(result.skippedEntries).toEqual([
          { lot_id: '5060', reason: 'Already exists' },
        ]);
      });

      it('Same customer + same lot + one blank and one with challan → ALLOW', async () => {
        existingLotsInDb = [
          { customer_id: 'cust-1', lot_id: '5060', lot_number: '5060', challan_number: null } as any,
        ];

        const payload = {
          lots: [
            {
              customer_id: 'cust-1',
              quality_id: 'qual-1',
              lot_number: '5060',
              challan_number: 'CH-NEW',
              total_received_meters: '500.000',
            },
          ],
        };

        const result = await service.importExcelLots(payload as any, 'user-uuid');

        expect(result.success).toBe(true);
        expect(result.importedLotsCount).toBe(1);
        expect(result.skippedCount).toBe(0);
      });

      it('Intra-batch: same customer + same lot with different challans allowed; same challan skipped', async () => {
        existingLotsInDb = [];

        const payload = {
          lots: [
            {
              customer_id: 'cust-1',
              quality_id: 'qual-1',
              lot_number: '5060',
              challan_number: 'CH-A',
              total_received_meters: '100.000',
            },
            {
              customer_id: 'cust-1',
              quality_id: 'qual-1',
              lot_number: '5060',
              challan_number: 'CH-B',
              total_received_meters: '200.000',
            },
            {
              customer_id: 'cust-1',
              quality_id: 'qual-1',
              lot_number: '5060',
              challan_number: 'CH-A',
              total_received_meters: '300.000',
            },
          ],
        };

        const result = await service.importExcelLots(payload as any, 'user-uuid');

        expect(result.success).toBe(true);
        expect(result.importedLotsCount).toBe(2);
        expect(result.skippedCount).toBe(1);
        expect(result.skippedEntries).toEqual([
          { lot_id: '5060', reason: 'Already exists' },
        ]);
      });

      it('One Excel row = one lot: 4 valid rows with the same Challan Number but different lot/customer combinations create 4 independent inward lot records', async () => {
        existingLotsInDb = [];

        // Example from spec:
        // Row 1 → Lot 9701 → Challan 119 → Customer A (cust-1)
        // Row 2 → Lot 8837 → Challan 119 → Customer B (cust-2)
        // Row 3 → Lot 9549 → Challan 119 → Customer A (cust-1)
        // Row 4 → Lot 7948 → Challan 119 → Customer C (cust-3)
        const payload = {
          lots: [
            {
              customer_id: 'cust-1',
              quality_id: 'qual-1',
              lot_number: '9701',
              challan_number: '119',
              total_received_meters: '100.000',
              received_takas: 2,
            },
            {
              customer_id: 'cust-2',
              quality_id: 'qual-1',
              lot_number: '8837',
              challan_number: '119',
              total_received_meters: '200.000',
              received_takas: 3,
            },
            {
              customer_id: 'cust-1',
              quality_id: 'qual-1',
              lot_number: '9549',
              challan_number: '119',
              total_received_meters: '300.000',
              received_takas: 4,
            },
            {
              customer_id: 'cust-3',
              quality_id: 'qual-1',
              lot_number: '7948',
              challan_number: '119',
              total_received_meters: '400.000',
              received_takas: 5,
            },
          ],
        };

        const result = await service.importExcelLots(payload as any, 'user-uuid');

        expect(result.success).toBe(true);
        expect(result.importedLotsCount).toBe(4);
        expect(result.receiptsCount).toBe(4);
        expect(result.skippedCount).toBe(0);
        expect(result.parentReceipts).toHaveLength(4);

        // Verify 4 independent child lot records created
        const childLots = insertedRows.filter((r) => r.parent_lot_id);
        expect(childLots).toHaveLength(4);
        expect(childLots.map((c) => ({ lot: c.lot_number, cust: c.customer_id, challan: c.challan_number }))).toEqual([
          { lot: '9701', cust: 'cust-1', challan: '119' },
          { lot: '8837', cust: 'cust-2', challan: '119' },
          { lot: '9549', cust: 'cust-1', challan: '119' },
          { lot: '7948', cust: 'cust-3', challan: '119' },
        ]);

        // Verify 4 independent parent receipt records created, each matching its row's customer and lot
        const parentLots = insertedRows.filter((r) => r.parent_lot_id === null && r.lot_id?.startsWith('INW-'));
        expect(parentLots).toHaveLength(4);
        expect(parentLots.map((p) => ({ lot: p.lot_number, cust: p.customer_id, challan: p.challan_number }))).toEqual([
          { lot: '9701', cust: 'cust-1', challan: '119' },
          { lot: '8837', cust: 'cust-2', challan: '119' },
          { lot: '9549', cust: 'cust-1', challan: '119' },
          { lot: '7948', cust: 'cust-3', challan: '119' },
        ]);
      });

      it('Same Customer + same Lot + same Challan still follows existing duplicate behavior', async () => {
        existingLotsInDb = [];

        const payload = {
          lots: [
            {
              customer_id: 'cust-1',
              quality_id: 'qual-1',
              lot_number: '9701',
              challan_number: '119',
              total_received_meters: '100.000',
            },
            {
              customer_id: 'cust-1',
              quality_id: 'qual-1',
              lot_number: '9701',
              challan_number: '119',
              total_received_meters: '100.000',
            },
          ],
        };

        const result = await service.importExcelLots(payload as any, 'user-uuid');

        expect(result.success).toBe(true);
        expect(result.importedLotsCount).toBe(1);
        expect(result.receiptsCount).toBe(1);
        expect(result.skippedCount).toBe(1);
        expect(result.skippedEntries).toEqual([
          { lot_id: '9701', reason: 'Already exists' },
        ]);
      });
    });

    describe('Manual createLot Challan Uniqueness', () => {
      it('Same customer + same lot + different challan → ALLOW', async () => {
        // DB has existing lot with challan CH-100
        mockTxExistingLots = [{ id: 'ex-1', challan_number: 'CH-100' }];

        const result = await service.createLot(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-1',
            quality_id: 'qual-1',
            lot_number: '5060',
            challan_number: 'CH-200',
            total_received_meters: '100.000',
          } as any,
          'user-uuid'
        );

        expect(result).toBeDefined();
        expect(result.lot_id).toBe('5060');
      });

      it('Same customer + same lot + same challan → throws ConflictException', async () => {
        mockTxExistingLots = [{ id: 'ex-1', challan_number: 'CH-100' }];

        await expect(
          service.createLot(
            {
              inward_type: 'MATERIAL_TRANSFER',
              customer_id: 'cust-1',
              quality_id: 'qual-1',
              lot_number: '5060',
              challan_number: 'CH-100',
              total_received_meters: '100.000',
            } as any,
            'user-uuid'
          )
        ).rejects.toThrow('already exists');
      });

      it('Same customer + same lot + one blank and one non-blank challan → ALLOW', async () => {
        mockTxExistingLots = [{ id: 'ex-1', challan_number: 'CH-100' }];

        const result = await service.createLot(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-1',
            quality_id: 'qual-1',
            lot_number: '5060',
            challan_number: '',
            total_received_meters: '100.000',
          } as any,
          'user-uuid'
        );

        expect(result).toBeDefined();
      });

      it('Same customer + same lot + both blank challans → throws ConflictException', async () => {
        mockTxExistingLots = [{ id: 'ex-1', challan_number: null }];

        await expect(
          service.createLot(
            {
              inward_type: 'MATERIAL_TRANSFER',
              customer_id: 'cust-1',
              quality_id: 'qual-1',
              lot_number: '5060',
              challan_number: '  ',
              total_received_meters: '100.000',
            } as any,
            'user-uuid'
          )
        ).rejects.toThrow('already exists');
      });
    });

    describe('Manual createMultipleLots Challan Uniqueness', () => {
      it('Same customer + same lot + different challan → ALLOW', async () => {
        mockTxExistingLots = [{ id: 'ex-1', challan_number: 'CH-100' }];

        const result = await service.createMultipleLots(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-1',
            challan_number: 'CH-200',
            lots: [
              {
                quality_id: 'qual-1',
                lot_number: '5060',
                total_received_meters: '100.000',
              },
            ],
          } as any,
          'user-uuid'
        );

        expect(result).toBeDefined();
        expect(result.children).toHaveLength(1);
        expect(result.children[0].lot_id).toBe('5060');
      });

      it('Same customer + same lot + same challan → throws ConflictException', async () => {
        mockTxExistingLots = [{ id: 'ex-1', challan_number: 'CH-100' }];

        await expect(
          service.createMultipleLots(
            {
              inward_type: 'MATERIAL_TRANSFER',
              customer_id: 'cust-1',
              challan_number: 'CH-100',
              lots: [
                {
                  quality_id: 'qual-1',
                  lot_number: '5060',
                  total_received_meters: '100.000',
                },
              ],
            } as any,
            'user-uuid'
          )
        ).rejects.toThrow('already exists');
      });

      it('Intra-batch: same customer + same lot + different challans allowed; same challan throws ConflictException', async () => {
        mockTxExistingLots = [];

        // Different challans in same batch
        const result = await service.createMultipleLots(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-1',
            lots: [
              {
                quality_id: 'qual-1',
                lot_number: '5060',
                challan_number: 'CH-A',
                total_received_meters: '100.000',
              },
              {
                quality_id: 'qual-1',
                lot_number: '5060',
                challan_number: 'CH-B',
                total_received_meters: '100.000',
              },
            ],
          } as any,
          'user-uuid'
        );
        expect(result.children).toHaveLength(2);

        // Same challans in same batch
        await expect(
          service.createMultipleLots(
            {
              inward_type: 'MATERIAL_TRANSFER',
              customer_id: 'cust-1',
              lots: [
                {
                  quality_id: 'qual-1',
                  lot_number: '5060',
                  challan_number: 'CH-SAME',
                  total_received_meters: '100.000',
                },
                {
                  quality_id: 'qual-1',
                  lot_number: '5060',
                  challan_number: 'CH-SAME',
                  total_received_meters: '100.000',
                },
              ],
            } as any,
            'user-uuid'
          )
        ).rejects.toThrow('Duplicate Lot Number');
      });
    });

    describe('Piece Barcode Global Uniqueness (Collision Fix)', () => {
      it('Two different inward lots with the same display lot number 5060 generate different piece barcodes', async () => {
        mockTxExistingLots = [];

        // Create first lot with lot_number 5060 for cust-1
        const lot1Result = await service.createLot(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-1',
            quality_id: 'qual-1',
            lot_number: '5060',
            challan_number: 'CH-001',
            total_received_meters: '100.000',
            received_takas: 2,
          } as any,
          'user-uuid'
        );

        // Create second lot with lot_number 5060 for cust-2
        const lot2Result = await service.createLot(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-2',
            quality_id: 'qual-1',
            lot_number: '5060',
            challan_number: 'CH-002',
            total_received_meters: '100.000',
            received_takas: 2,
          } as any,
          'user-uuid'
        );

        // Both display lot numbers remain unchanged as '5060'
        expect(lot1Result.lot_id).toBe('5060');
        expect(lot2Result.lot_id).toBe('5060');
        expect(lot1Result.id).not.toBe(lot2Result.id);

        // Find rolls inserted for each lot
        const lot1Rolls = insertedRows.filter((r) => r.lot_id === lot1Result.id && r.barcode);
        const lot2Rolls = insertedRows.filter((r) => r.lot_id === lot2Result.id && r.barcode);

        expect(lot1Rolls.length).toBeGreaterThan(0);
        expect(lot2Rolls.length).toBeGreaterThan(0);

        // Piece barcodes must embed the lot record ID/UUID, not display lot number alone
        expect(lot1Rolls[0].barcode).toBe(`ROLL-${lot1Result.id}-1`);
        expect(lot2Rolls[0].barcode).toBe(`ROLL-${lot2Result.id}-1`);

        // Barcodes must be completely distinct, preventing any unique constraint violation
        expect(lot1Rolls[0].barcode).not.toBe(lot2Rolls[0].barcode);
      });
    });
  });
});
