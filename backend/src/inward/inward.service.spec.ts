import { Test, TestingModule } from '@nestjs/testing';
import { InwardService } from './inward.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import { BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';

describe('InwardService', () => {
  let service: InwardService;
  let mockDb: any;
  let mockAuditService: any;
  let mockPlanningGateway: any;

  beforeEach(async () => {
    mockDb = {
      execute: jest.fn().mockResolvedValue([]),
      transaction: jest.fn(async (cb) => {
        const mockTx = {
          execute: jest.fn().mockImplementation((query) => {
            const str = query.queryChunks ? query.queryChunks.join('') : String(query);
            if (str.includes('inward_receipt_seq')) {
              return [{ code: 'INW-20260829-0001' }];
            }
            if (str.includes('lot_id_seq')) {
              return [{ code: 'LOT-20260829-0001' }];
            }
            if (str.includes('sample_id_seq')) {
              return [{ code: 'SMP-20260829-0001' }];
            }
            return [];
          }),
          select: jest.fn().mockImplementation(() => {
            const chain: any = {};
            chain.from = jest.fn().mockReturnValue(chain);
            chain.leftJoin = jest.fn().mockReturnValue(chain);
            chain.where = jest.fn().mockImplementation(() => {
              const resObj: any = [
                {
                  id: 'mock-lot-uuid',
                  lot_id: 'LOT-20260829-0001',
                  quality_id: 'qual-uuid',
                  total_received_meters: '1000.000',
                  remaining_unassigned_meters: '1000.000',
                },
              ];
              resObj.for = jest.fn().mockResolvedValue([
                {
                  id: 'mock-lot-uuid',
                  lot_id: 'LOT-20260829-0001',
                  quality_id: 'qual-uuid',
                  total_received_meters: '1000.000',
                  remaining_unassigned_meters: '1000.000',
                },
              ]);
              resObj.then = (resolve: any) => resolve([{ id: 'color-uuid', color_code: 'NAVY', color_name: 'Navy Blue' }]);
              return resObj;
            });
            chain.for = jest.fn().mockResolvedValue([
              {
                id: 'mock-lot-uuid',
                lot_id: 'LOT-20260829-0001',
                quality_id: 'qual-uuid',
                total_received_meters: '1000.000',
                remaining_unassigned_meters: '1000.000',
              },
            ]);
            return chain;
          }),
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                returning: jest.fn().mockResolvedValue([{ id: 'mock-piece-1', piece_number: 'ROLL-01', measured_length_m: '500.000' }]),
              }),
            }),
          }),
          delete: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([{ id: 'mock-piece-1' }]),
            }),
          }),
          insert: jest.fn().mockReturnValue({
            values: jest.fn().mockImplementation((val) => ({
              returning: jest.fn().mockReturnValue([
                {
                  id: 'mock-uuid',
                  ...val,
                },
              ]),
            })),
          }),
        };

        return cb(mockTx);
      }),
      select: jest.fn().mockImplementation(() => {
        const chain: any = {};
        chain.from = jest.fn().mockReturnValue(chain);
        chain.leftJoin = jest.fn().mockReturnValue(chain);
        chain.where = jest.fn().mockImplementation(() => [
          {
            id: 'mock-lot-uuid',
            lot_id: 'LOT-20260829-0001',
            quality_id: 'qual-uuid',
            total_received_meters: '1000.000',
            remaining_unassigned_meters: '1000.000',
            status: 'RECEIVED',
          },
        ]);
        return chain;
      }),
    };

    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
      log: jest.fn().mockResolvedValue(undefined),
    };

    mockPlanningGateway = {
      emitToRoom: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InwardService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
        { provide: PlanningGateway, useValue: mockPlanningGateway },
      ],
    }).compile();

    service = module.get<InwardService>(InwardService);
  });

  it('should initialize sequences and tables on module init', async () => {
    await service.onModuleInit();
    expect(mockDb.execute).toHaveBeenCalled();
  });

  describe('createLot', () => {
    it('TEST A: METERS AND KGS PROVIDED - stores meters, kg, takas, and creates takas whole rolls', async () => {
      const insertedPieces: any[] = [];
      mockDb.transaction = jest.fn(async (cb) => {
        const mockTx: any = {
          execute: jest.fn().mockImplementation((query) => {
            const str = query.queryChunks ? query.queryChunks.join('') : String(query);
            if (str.includes('lot_id_seq')) return [{ code: 'LOT-20260831-0001' }];
            if (str.includes('sample_id_seq')) return [{ code: 'SMP-20260831-0001' }];
            return [];
          }),
          insert: jest.fn().mockImplementation((table) => ({
            values: jest.fn().mockImplementation((val) => {
              if (val.piece_number) {
                insertedPieces.push(val);
              }
              return {
                returning: jest.fn().mockReturnValue([{ id: 'mock-uuid', ...val }]),
              };
            }),
          })),
        };
        return cb(mockTx);
      });

      const result = await service.createLot(
        {
          inward_type: 'MATERIAL_TRANSFER',
          customer_id: 'cust-uuid',
          quality_id: 'qual-uuid',
          total_received_meters: '2000.000',
          received_kg: '500.000',
          received_takas: 10,
        },
        'user-uuid'
      );

      expect(result.total_received_meters).toBe('2000.000');
      expect(result.received_kg).toBe('500.000');
      expect(result.received_takas).toBe(10);
      expect(insertedPieces).toHaveLength(10);
      expect(insertedPieces[0].measured_length_m).toBe('200.000');
      expect(insertedPieces[0].net_weight_kg).toBe('50.000');
    });

    it('TEST B: METERS PROVIDED, KG NOT PROVIDED - stores meters, received_kg strictly NULL and creates takas rolls with NULL kg', async () => {
      const insertedPieces: any[] = [];
      mockDb.transaction = jest.fn(async (cb) => {
        const mockTx: any = {
          execute: jest.fn().mockImplementation((query) => {
            const str = query.queryChunks ? query.queryChunks.join('') : String(query);
            if (str.includes('lot_id_seq')) return [{ code: 'LOT-20260831-0001' }];
            if (str.includes('sample_id_seq')) return [{ code: 'SMP-20260831-0001' }];
            return [];
          }),
          insert: jest.fn().mockImplementation((table) => ({
            values: jest.fn().mockImplementation((val) => {
              if (val.piece_number) {
                insertedPieces.push(val);
              }
              return {
                returning: jest.fn().mockReturnValue([{ id: 'mock-uuid', ...val }]),
              };
            }),
          })),
        };
        return cb(mockTx);
      });

      const result = await service.createLot(
        {
          inward_type: 'MATERIAL_TRANSFER',
          customer_id: 'cust-uuid',
          quality_id: 'qual-uuid',
          total_received_meters: '2000.000',
          received_takas: 10,
        },
        'user-uuid'
      );

      expect(result.total_received_meters).toBe('2000.000');
      expect(result.received_kg).toBeNull();
      expect(result.received_takas).toBe(10);
      expect(insertedPieces).toHaveLength(10);
      expect(insertedPieces[0].measured_length_m).toBe('200.000');
      expect(insertedPieces[0].net_weight_kg).toBeNull();
    });

    it('TEST C: METERS REQUIRED FOR MATERIAL_TRANSFER - throws BadRequestException when total_received_meters is empty or invalid', async () => {
      await expect(
        service.createLot(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-uuid',
            quality_id: 'qual-uuid',
            total_received_meters: '',
            received_takas: 10,
          },
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('TEST D: TAKAS VALIDATION - accepts positive (10), zero (0), negative (-10), blank, null and rejects decimals, non-numeric', async () => {
      const insertedPieces: any[] = [];
      mockDb.transaction = jest.fn(async (cb) => {
        const mockTx: any = {
          execute: jest.fn().mockImplementation((query) => {
            const str = query.queryChunks ? query.queryChunks.join('') : String(query);
            if (str.includes('lot_id_seq')) return [{ code: 'LOT-20260831-0001' }];
            if (str.includes('sample_id_seq')) return [{ code: 'SMP-20260831-0001' }];
            return [];
          }),
          insert: jest.fn().mockImplementation((table) => ({
            values: jest.fn().mockImplementation((val) => {
              if (val.piece_number) {
                insertedPieces.push(val);
              }
              return {
                returning: jest.fn().mockReturnValue([{ id: 'mock-uuid', ...val }]),
              };
            }),
          })),
        };
        return cb(mockTx);
      });

      // 1. Positive takas (10) -> accepted and creates 10 pieces
      insertedPieces.length = 0;
      const res10 = await service.createLot(
        {
          inward_type: 'MATERIAL_TRANSFER',
          customer_id: 'cust-uuid',
          quality_id: 'qual-uuid',
          total_received_meters: '1000.000',
          received_takas: 10,
        },
        'user-uuid'
      );
      expect(res10.received_takas).toBe(10);
      expect(insertedPieces).toHaveLength(10);

      // 2. Zero takas (0) -> accepted, no pieces created, no Infinity / division-by-zero
      insertedPieces.length = 0;
      const res0 = await service.createLot(
        {
          inward_type: 'MATERIAL_TRANSFER',
          customer_id: 'cust-uuid',
          quality_id: 'qual-uuid',
          total_received_meters: '1000.000',
          received_takas: 0,
        },
        'user-uuid'
      );
      expect(res0.received_takas).toBe(0);
      expect(insertedPieces).toHaveLength(0);

      // 3. Negative takas (-10) -> accepted, no pieces created, no division-by-zero
      insertedPieces.length = 0;
      const resNeg = await service.createLot(
        {
          inward_type: 'MATERIAL_TRANSFER',
          customer_id: 'cust-uuid',
          quality_id: 'qual-uuid',
          total_received_meters: '1000.000',
          received_takas: -10,
        },
        'user-uuid'
      );
      expect(resNeg.received_takas).toBe(-10);
      expect(insertedPieces).toHaveLength(0);

      // 4. Decimal (10.5) -> rejected
      await expect(
        service.createLot(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-uuid',
            quality_id: 'qual-uuid',
            total_received_meters: '1000.000',
            received_takas: 10.5,
          },
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);

      // 5. Non-numeric ('abc') -> rejected
      await expect(
        service.createLot(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-uuid',
            quality_id: 'qual-uuid',
            total_received_meters: '1000.000',
            received_takas: 'abc' as any,
          },
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);

      // 6. Empty string ('') -> accepted, received_takas is null, no pieces created
      insertedPieces.length = 0;
      const resBlank = await service.createLot(
        {
          inward_type: 'MATERIAL_TRANSFER',
          customer_id: 'cust-uuid',
          quality_id: 'qual-uuid',
          total_received_meters: '1000.000',
          received_takas: '' as any,
        },
        'user-uuid'
      );
      expect(resBlank.received_takas).toBeNull();
      expect(insertedPieces).toHaveLength(0);

      // 7. Null -> accepted, received_takas is null, no pieces created
      insertedPieces.length = 0;
      const resNull = await service.createLot(
        {
          inward_type: 'MATERIAL_TRANSFER',
          customer_id: 'cust-uuid',
          quality_id: 'qual-uuid',
          total_received_meters: '1000.000',
          received_takas: null as any,
        },
        'user-uuid'
      );
      expect(resNull.received_takas).toBeNull();
      expect(insertedPieces).toHaveLength(0);
    });

    it('TEST E: SAMPLE STREAM PRESERVED - allows creation with required kg and optional meters', async () => {
      const insertedPieces: any[] = [];
      mockDb.transaction = jest.fn(async (cb) => {
        const mockTx: any = {
          execute: jest.fn().mockImplementation((query) => {
            const str = query.queryChunks ? query.queryChunks.join('') : String(query);
            if (str.includes('lot_id_seq')) return [{ code: 'LOT-20260831-0001' }];
            if (str.includes('sample_id_seq')) return [{ code: 'SMP-20260831-0001' }];
            return [];
          }),
          insert: jest.fn().mockImplementation((table) => ({
            values: jest.fn().mockImplementation((val) => {
              if (val.piece_number) {
                insertedPieces.push(val);
              }
              return {
                returning: jest.fn().mockReturnValue([{ id: 'mock-uuid', ...val }]),
              };
            }),
          })),
        };
        return cb(mockTx);
      });

      const result = await service.createLot(
        {
          inward_type: 'SAMPLE',
          customer_id: 'cust-uuid',
          quality_id: 'qual-uuid',
          received_kg: '50.000',
          received_takas: 2,
        },
        'user-uuid'
      );

      expect(result.inward_type).toBe('SAMPLE');
      expect(result.received_kg).toBe('50.000');
      expect(result.total_received_meters).toBeNull();
      expect(result.received_takas).toBe(2);
      expect(insertedPieces).toHaveLength(2);
      expect(insertedPieces[0].net_weight_kg).toBe('25.000');
      expect(insertedPieces[0].measured_length_m).toBeNull();
    });

    it('should create lot in transaction, assign generated lot_id and sample_id, insert RECEIPT movement, and write audit log', async () => {
      const result = await service.createLot(
        {
          inward_type: 'MATERIAL_TRANSFER',
          challan_number: 'CH-100',
          customer_id: 'cust-uuid',
          weaver_id: 'weaver-uuid',
          quality_id: 'qual-uuid',
          total_received_meters: '1000.000',
          received_kg: '300.000',
          received_takas: 6,
        },
        'user-uuid'
      );

      expect(result.lot_id).toMatch(/^LOT-\d{8}-0001$/);
      expect(result.sample_id).toMatch(/^SMP-\d{8}-0001$/);
      expect(result.status).toBe('RECEIVED');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'CREATE_INWARD_LOT',
          entityType: 'inward_lots',
        })
      );
    });

    it('should successfully create lot without weaver_id (weaver is optional)', async () => {
      const result = await service.createLot(
        {
          inward_type: 'MATERIAL_TRANSFER',
          challan_number: 'CH-101',
          customer_id: 'cust-uuid',
          quality_id: 'qual-uuid',
          total_received_meters: '1500.000',
          received_kg: '400.000',
          received_takas: 8,
        },
        'user-uuid'
      );

      expect(result.lot_id).toMatch(/^LOT-\d{8}-0001$/);
      expect(result.weaver_id).toBeNull();
      expect(result.status).toBe('RECEIVED');
    });
  });

  describe('createMultipleLots & Parent Inward Hierarchy', () => {
    it('TEST 1: should create 1 parent stock receipt and 3 child quality lots with KGs and Takas', async () => {
      const result = await service.createMultipleLots(
        {
          inward_type: 'MATERIAL_TRANSFER',
          customer_id: 'cust-uuid',
          weaver_id: 'weaver-uuid',
          total_received_meters: '2000.000',
          lots: [
            { quality_id: 'qual-1', challan_number: 'CH-101', total_received_meters: '600.000', received_kg: '150.000', received_takas: 3 },
            { quality_id: 'qual-2', challan_number: 'CH-102', total_received_meters: '700.000', received_kg: '175.000', received_takas: 4 },
            { quality_id: 'qual-3', challan_number: 'CH-103', total_received_meters: '700.000', received_kg: '175.000', received_takas: 4 },
          ],
        },
        'user-uuid'
      );

      expect(result.parent).toBeDefined();
      expect(result.parent.lot_id).toMatch(/^INW-\d{8}-0001$/);
      expect(result.parent.quality_id).toBeNull();
      expect(result.parent.total_received_meters).toBe('2000.000');
      expect(result.parent.received_kg).toBe('500.000');
      expect(result.parent.received_takas).toBe(11);

      expect(result.children).toHaveLength(3);
      expect(result.children[0].lot_id).toMatch(/^LOT-\d{8}-0001$/);
      expect(result.children[0].parent_lot_id).toBe(result.parent.id);
      expect(result.children[0].total_received_meters).toBe('600.000');

      expect(result.children[1].total_received_meters).toBe('700.000');
      expect(result.children[2].total_received_meters).toBe('700.000');
      expect(mockAuditService.logTx).toHaveBeenCalledTimes(4); // 1 parent + 3 children
    });

    it('TEST 1b: should create parent and children without weaver_id (weaver is optional)', async () => {
      const result = await service.createMultipleLots(
        {
          inward_type: 'SAMPLE',
          customer_id: 'cust-uuid',
          total_received_meters: '1000.000',
          lots: [
            { quality_id: 'qual-1', total_received_meters: '500.000', received_kg: '120.000', received_takas: 2 },
            { quality_id: 'qual-2', total_received_meters: '500.000', received_kg: '130.000', received_takas: 3 },
          ],
        },
        'user-uuid'
      );

      expect(result.parent.weaver_id).toBeNull();
      expect(result.children[0].weaver_id).toBeNull();
      expect(result.children[1].weaver_id).toBeNull();
    });

    it('TEST 2: should aggregate parent received_kg and received_takas from sum of child quality lots', async () => {
      const result = await service.createMultipleLots(
        {
          inward_type: 'MATERIAL_TRANSFER',
          customer_id: 'cust-uuid',
          weaver_id: 'weaver-uuid',
          lots: [
            { quality_id: 'qual-1', challan_number: 'CH-1', total_received_meters: '600.000', received_kg: '150.000', received_takas: 3 },
            { quality_id: 'qual-2', challan_number: 'CH-2', total_received_meters: '700.000', received_kg: '175.000', received_takas: 4 },
          ],
        },
        'user-uuid'
      );

      expect(result.parent.received_kg).toBe('325.000');
      expect(result.parent.received_takas).toBe(7);
      expect(result.parent.total_received_meters).toBe('1300.000');
    });

    it('TEST 3: should leave parent total_received_meters strictly NULL when sample quality lots omit meters', async () => {
      const result = await service.createMultipleLots(
        {
          inward_type: 'SAMPLE',
          customer_id: 'cust-uuid',
          weaver_id: 'weaver-uuid',
          lots: [
            { quality_id: 'qual-1', challan_number: 'CH-1', received_kg: '150.000', received_takas: 3 },
            { quality_id: 'qual-2', challan_number: 'CH-2', received_kg: '175.000', received_takas: 4 },
            { quality_id: 'qual-3', challan_number: 'CH-3', received_kg: '200.000', received_takas: 4 },
          ],
        },
        'user-uuid'
      );

      expect(result.parent.received_kg).toBe('525.000');
      expect(result.parent.received_takas).toBe(11);
      expect(result.parent.total_received_meters).toBeNull();
    });

    it('TEST 3b: should reject MATERIAL_TRANSFER bulk lot creation when any row omits total_received_meters', async () => {
      await expect(
        service.createMultipleLots(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-uuid',
            lots: [
              { quality_id: 'qual-1', received_takas: 3 },
            ],
          },
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('TEST 4: Critical Inventory Accounting Rule — Parent must NOT create an inventory movement, ONLY children create RECEIPT movements', async () => {
      const insertedInventoryRows: any[] = [];
      mockDb.transaction = jest.fn(async (cb) => {
        const mockTx: any = {
          execute: jest.fn().mockImplementation((query) => {
            const str = query.queryChunks ? query.queryChunks.join('') : String(query);
            if (str.includes('inward_receipt_seq')) return [{ code: 'INW-20260829-0001' }];
            if (str.includes('lot_id_seq')) return [{ code: 'LOT-20260829-0001' }];
            if (str.includes('sample_id_seq')) return [{ code: 'SMP-20260829-0001' }];
            return [];
          }),
          insert: jest.fn().mockImplementation((table) => ({
            values: jest.fn().mockImplementation((val) => {
              if (val && val.movement_type === 'RECEIPT') {
                insertedInventoryRows.push(val);
              }
              return {
                returning: jest.fn().mockReturnValue([{ id: 'mock-uuid', ...val }]),
              };
            }),
          })),
        };
        return cb(mockTx);
      });

      const result = await service.createMultipleLots(
        {
          inward_type: 'MATERIAL_TRANSFER',
          customer_id: 'cust-uuid',
          weaver_id: 'weaver-uuid',
          total_received_meters: '2000.000',
          lots: [
            { quality_id: 'qual-1', challan_number: 'V-101', total_received_meters: '600.000', received_kg: '150.000', received_takas: 3 },
            { quality_id: 'qual-2', challan_number: 'V-102', total_received_meters: '700.000', received_kg: '175.000', received_takas: 4 },
            { quality_id: 'qual-3', challan_number: 'V-103', total_received_meters: '700.000', received_kg: '175.000', received_takas: 4 },
          ],
        },
        'user-uuid'
      );

      expect(result.children).toHaveLength(3);
      expect(insertedInventoryRows).toHaveLength(3);
      const totalInventoryIncrease = insertedInventoryRows.reduce((sum, r) => sum + parseFloat(r.quantity_meters), 0);
      expect(totalInventoryIncrease).toBe(2000);
    });

    it('TEST 8: Parent must NEVER be selectable for Shade Split (rejects when quality_id is null)', async () => {
      mockDb.transaction = jest.fn(async (cb) => {
        const mockTx: any = {
          select: jest.fn().mockReturnValue({
            from: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                for: jest.fn().mockResolvedValue([
                  {
                    id: 'parent-receipt-uuid',
                    lot_id: 'INW-20260829-0001',
                    quality_id: null,
                    total_received_meters: '2000.000',
                    remaining_unassigned_meters: '2000.000',
                  },
                ]),
              }),
            }),
          }),
        };
        return cb(mockTx);
      });

      await expect(
        service.createShadeSplit(
          'parent-receipt-uuid',
          {
            recipe_id: 'recipe-uuid',
            color_id: 'color-uuid',
            allocated_meters: '500.000',
          },
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('TEST 10: Atomic rollback — fails entirely if any child constraint is violated', async () => {
      mockDb.transaction = jest.fn(async (cb) => {
        const mockTx: any = {
          execute: jest.fn().mockResolvedValue([{ code: 'INW-20260829-0001' }]),
          insert: jest.fn().mockImplementation(() => ({
            values: jest.fn().mockImplementation((val) => {
              if (val.quality_id === 'qual-error') {
                throw new Error('Database constraint violation');
              }
              return {
                returning: jest.fn().mockReturnValue([{ id: 'mock-uuid', ...val }]),
              };
            }),
          })),
        };
        return cb(mockTx);
      });

      await expect(
        service.createMultipleLots(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-uuid',
            weaver_id: 'weaver-uuid',
            total_received_meters: '1000.000',
            lots: [
              { quality_id: 'qual-1', challan_number: 'V-101', total_received_meters: '500.000', received_kg: '150.000', received_takas: 3 },
              { quality_id: 'qual-error', challan_number: 'V-102', total_received_meters: '500.000', received_kg: '150.000', received_takas: 3 },
            ],
          },
          'user-uuid'
        )
      ).rejects.toThrow('Database constraint violation');
    });

    it('should reject and not create lots if any row has non-positive meters', async () => {
      await expect(
        service.createMultipleLots(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-uuid',
            weaver_id: 'weaver-uuid',
            lots: [
              { quality_id: 'qual-1', challan_number: 'V-101', total_received_meters: '1000.000', received_kg: '200.000', received_takas: 4 },
              { quality_id: 'qual-2', challan_number: 'V-102', total_received_meters: '-500', received_kg: '200.000', received_takas: 4 },
            ],
          },
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject if any material transfer lot row is missing total_received_meters', async () => {
      await expect(
        service.createMultipleLots(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-uuid',
            weaver_id: 'weaver-uuid',
            lots: [
              { quality_id: 'qual-1', challan_number: 'V-101', total_received_meters: '1000.000', received_takas: 4 },
              { quality_id: 'qual-2', total_received_meters: '', received_takas: 4 },
            ],
          },
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject if any sample lot row is missing received_kg', async () => {
      await expect(
        service.createMultipleLots(
          {
            inward_type: 'SAMPLE',
            customer_id: 'cust-uuid',
            weaver_id: 'weaver-uuid',
            lots: [
              { quality_id: 'qual-1', challan_number: 'V-101', received_kg: '100.000', received_takas: 4 },
              { quality_id: 'qual-2', received_kg: '', received_takas: 4 },
            ],
          },
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('addPiece & Invariant Enforcement', () => {
    it('should add piece when within lot total received meters', async () => {
      jest.spyOn(service, 'findOneLot').mockResolvedValueOnce({
        id: 'mock-lot-uuid',
        lot_id: 'LOT-20260812-0001',
        quality_id: 'qual-uuid',
        total_received_meters: '1000.000',
        pieces: [],
      } as any);

      const result = await service.addPiece(
        'mock-lot-uuid',
        {
          piece_number: 'ROLL-01',
          gross_weight_kg: '102.500',
          tare_weight_kg: '2.500',
          measured_length_m: '500.000',
        },
        'user-uuid'
      );

      expect(result.piece_number).toBe('ROLL-01');
      expect(result.net_weight_kg).toBe('100.000');
      expect(result.barcode).toBe('ROLL-LOT-20260812-0001-ROLL-01');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'INWARD_PIECE_ADDED',
        })
      );
    });

    it('should throw BadRequestException if adding piece causes total pieces to exceed lot received meters', async () => {
      jest.spyOn(service, 'findOneLot').mockResolvedValueOnce({
        id: 'mock-lot-uuid',
        lot_id: 'LOT-20260812-0001',
        total_received_meters: '1000.000',
        pieces: [
          {
            id: 'piece-1',
            piece_number: 'ROLL-01',
            measured_length_m: '800.000',
          },
        ],
      } as any);

      await expect(
        service.addPiece(
          'mock-lot-uuid',
          {
            piece_number: 'ROLL-02',
            gross_weight_kg: '20.000',
            tare_weight_kg: '2.000',
            measured_length_m: '300.000',
          },
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('savePiecesBatch', () => {
    it('should throw BadRequestException if batch sum does not equal lot total received meters', async () => {
      jest.spyOn(service, 'findOneLot').mockResolvedValueOnce({
        id: 'mock-lot-uuid',
        lot_id: 'LOT-20260812-0001',
        quality_id: 'qual-uuid',
        total_received_meters: '1000.000',
        pieces: [],
      } as any);

      await expect(
        service.savePiecesBatch(
          'mock-lot-uuid',
          {
            pieces: [
              { piece_number: 'ROLL-01', gross_weight_kg: '25.0', tare_weight_kg: '2.0', measured_length_m: '400.0' },
              { piece_number: 'ROLL-02', gross_weight_kg: '30.0', tare_weight_kg: '2.0', measured_length_m: '500.0' },
            ],
          },
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('should save piece batch atomically when total piece meters matches total received meters', async () => {
      jest.spyOn(service, 'findOneLot').mockResolvedValueOnce({
        id: 'mock-lot-uuid',
        lot_id: 'LOT-20260812-0001',
        quality_id: 'qual-uuid',
        total_received_meters: '1000.000',
        pieces: [],
      } as any);

      const result = await service.savePiecesBatch(
        'mock-lot-uuid',
        {
          pieces: [
            { piece_number: 'ROLL-01', gross_weight_kg: '25.0', tare_weight_kg: '2.0', measured_length_m: '400.0' },
            { piece_number: 'ROLL-02', gross_weight_kg: '30.0', tare_weight_kg: '2.0', measured_length_m: '600.0' },
          ],
        },
        'user-uuid'
      );

      expect(result).toHaveLength(2);
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'INWARD_PIECES_BATCH_SAVED',
          entityType: 'inward_pieces',
        })
      );
    });
  });

  describe('createShadeSplit', () => {
    it('should throw BadRequestException if recipe_id is missing', async () => {
      await expect(
        service.createShadeSplit('mock-lot-uuid', { color_id: 'color-uuid', allocated_meters: '500' } as any, 'user-uuid')
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if allocated_meters > remaining_unassigned_meters', async () => {
      let txQueryCount = 0;
      const mockOverAllocTx = {
        select: jest.fn().mockImplementation(() => {
          txQueryCount++;
          const chain: any = {};
          chain.from = jest.fn().mockReturnValue(chain);
          chain.where = jest.fn().mockImplementation(() => {
            if (txQueryCount === 1) {
              return {
                for: jest.fn().mockResolvedValue([
                  {
                    id: 'mock-lot-uuid',
                    lot_id: 'LOT-20260812-0001',
                    quality_id: 'qual-uuid',
                    remaining_unassigned_meters: '300.000',
                  },
                ]),
              };
            }
            if (txQueryCount === 2) {
              return [{ id: 'recipe-uuid', color_id: 'color-navy-uuid', status: 'ACTIVE' }];
            }
            if (txQueryCount === 3) {
              return [{ id: 'color-navy-uuid', color_code: 'NAVY', color_name: 'Navy Blue' }];
            }
            if (txQueryCount === 4) {
              return {
                for: jest.fn().mockResolvedValue([
                  { id: 'roll-1', piece_number: 'Roll 01', measured_length_m: '500.000' },
                ]),
              };
            }
            if (txQueryCount === 5) {
              return [];
            }
            return [];
          });
          return chain;
        }),
      };

      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockOverAllocTx));

      await expect(
        service.createShadeSplit('mock-lot-uuid', { recipe_id: 'recipe-uuid', color_id: 'color-navy-uuid', roll_ids: ['roll-1'] }, 'user-uuid')
      ).rejects.toThrow(BadRequestException);
    });

    it('should allocate whole physical rolls (Roll 01: 1000m + Roll 03: 500m = 1500m) and record shade_split_pieces records', async () => {
      let txQueryCount = 0;
      const mockSplitTx = {
        execute: jest.fn().mockResolvedValue([{ code: 'PRG-20260827-0001' }]),
        select: jest.fn().mockImplementation(() => {
          txQueryCount++;
          const chain: any = {};
          chain.from = jest.fn().mockReturnValue(chain);
          chain.innerJoin = jest.fn().mockReturnValue(chain);
          chain.orderBy = jest.fn().mockReturnValue([
            { sequence_no: 1, process_id: 'proc-1', required_machine_class: 'STENTER' },
          ]);
          chain.where = jest.fn().mockImplementation(() => {
            if (txQueryCount === 1) {
              // 1. Lot lookup
              return {
                for: jest.fn().mockResolvedValue([
                  {
                    id: 'mock-lot-uuid',
                    lot_id: 'LOT-20260812-0001',
                    quality_id: 'qual-uuid',
                    remaining_unassigned_meters: '7000.000',
                  },
                ]),
              };
            }
            if (txQueryCount === 2) {
              // 2. Recipe lookup
              return [{ id: 'recipe-uuid', color_id: 'color-navy-uuid', status: 'ACTIVE' }];
            }
            if (txQueryCount === 3) {
              // 3. Color lookup
              return [{ id: 'color-navy-uuid', color_code: 'NAVY', color_name: 'Navy Blue' }];
            }
            if (txQueryCount === 4) {
              // 4. Lot pieces lookup
              return {
                for: jest.fn().mockResolvedValue([
                  { id: 'roll-1', piece_number: 'Roll 01', measured_length_m: '1000.000' },
                  { id: 'roll-2', piece_number: 'Roll 02', measured_length_m: '750.000' },
                  { id: 'roll-3', piece_number: 'Roll 03', measured_length_m: '500.000' },
                  { id: 'roll-4', piece_number: 'Roll 04', measured_length_m: '800.000' },
                ]),
              };
            }
            if (txQueryCount === 5) {
              // 5. Existing allocations lookup (no existing allocations)
              return [];
            }
            if (txQueryCount === 6) {
              // 6. Recipe steps lookup
              return {
                orderBy: jest.fn().mockReturnValue([
                  { sequence_no: 1, process_id: 'proc-1', required_machine_class: 'STENTER' },
                ]),
              };
            }
            return [];
          });
          return chain;
        }),
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([]),
          }),
        }),
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockImplementation((val) => ({
            returning: jest.fn().mockReturnValue([
              {
                id: val.program_id ? 'prog-uuid-1' : val.shade_code ? 'split-uuid-1' : 'split-piece-uuid',
                ...val,
              },
            ]),
          })),
        }),
      };

      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockSplitTx));

      const result = await service.createShadeSplit(
        'mock-lot-uuid',
        {
          recipe_id: 'recipe-uuid',
          color_id: 'color-navy-uuid',
          roll_ids: ['roll-1', 'roll-3'],
        },
        'user-uuid'
      );

      expect(result.shade_code).toBe('SHD-LOT-20260812-0001-NAVY');
      expect(result.status).toBe('PENDING');
      expect(result.allocated_meters).toBe('1500.000');
      expect(result.roll_allocations).toHaveLength(2);
      expect(result.roll_allocations[0].piece_id).toBe('roll-1');
      expect(result.roll_allocations[0].allocated_meters).toBe('1000.000');
      expect(result.roll_allocations[1].piece_id).toBe('roll-3');
      expect(result.roll_allocations[1].allocated_meters).toBe('500.000');

      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'SHADE_SPLIT_CREATED',
          entityType: 'shade_splits',
        })
      );
    });

    it('should throw ConflictException if a selected roll is already allocated to another shade split', async () => {
      let txQueryCount = 0;
      const mockSplitTx = {
        select: jest.fn().mockImplementation(() => {
          txQueryCount++;
          const chain: any = {};
          chain.from = jest.fn().mockReturnValue(chain);
          chain.where = jest.fn().mockImplementation(() => {
            if (txQueryCount === 1) {
              return {
                for: jest.fn().mockResolvedValue([
                  {
                    id: 'mock-lot-uuid',
                    lot_id: 'LOT-20260812-0001',
                    quality_id: 'qual-uuid',
                    remaining_unassigned_meters: '7000.000',
                  },
                ]),
              };
            }
            if (txQueryCount === 2) {
              return [{ id: 'recipe-uuid', color_id: 'color-navy-uuid', status: 'ACTIVE' }];
            }
            if (txQueryCount === 3) {
              return [{ id: 'color-navy-uuid', color_code: 'NAVY', color_name: 'Navy Blue' }];
            }
            if (txQueryCount === 4) {
              return {
                for: jest.fn().mockResolvedValue([
                  { id: 'roll-1', piece_number: 'Roll 01', measured_length_m: '1000.000' },
                ]),
              };
            }
            if (txQueryCount === 5) {
              // Roll 1 is already allocated in shade_split_pieces
              return [{ id: 'alloc-1', piece_id: 'roll-1', allocated_meters: '1000.000' }];
            }
            return [];
          });
          return chain;
        }),
      };

      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockSplitTx));

      await expect(
        service.createShadeSplit(
          'mock-lot-uuid',
          {
            recipe_id: 'recipe-uuid',
            color_id: 'color-navy-uuid',
            roll_ids: ['roll-1'],
          },
          'user-uuid'
        )
      ).rejects.toThrow(ConflictException);
    });

    it('should throw BadRequestException if physical rolls exist on lot and no rolls are selected', async () => {
      let txQueryCount = 0;
      const mockSplitTx = {
        select: jest.fn().mockImplementation(() => {
          txQueryCount++;
          const chain: any = {};
          chain.from = jest.fn().mockReturnValue(chain);
          chain.where = jest.fn().mockImplementation(() => {
            if (txQueryCount === 1) {
              return {
                for: jest.fn().mockResolvedValue([
                  {
                    id: 'mock-lot-uuid',
                    lot_id: 'LOT-20260812-0001',
                    quality_id: 'qual-uuid',
                    remaining_unassigned_meters: '7000.000',
                  },
                ]),
              };
            }
            if (txQueryCount === 2) {
              return [{ id: 'recipe-uuid', color_id: 'color-navy-uuid', status: 'ACTIVE' }];
            }
            if (txQueryCount === 3) {
              return [{ id: 'color-navy-uuid', color_code: 'NAVY', color_name: 'Navy Blue' }];
            }
            if (txQueryCount === 4) {
              return {
                for: jest.fn().mockResolvedValue([
                  { id: 'roll-1', piece_number: 'Roll 01', measured_length_m: '1000.000' },
                ]),
              };
            }
            if (txQueryCount === 5) {
              return [];
            }
            return [];
          });
          return chain;
        }),
      };

      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockSplitTx));

      await expect(
        service.createShadeSplit(
          'mock-lot-uuid',
          {
            recipe_id: 'recipe-uuid',
            color_id: 'color-navy-uuid',
            roll_ids: [],
          },
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('should atomically create shade split and program in PENDING_ALLOTMENT when recipe is APPROVED', async () => {
      let txQueryCount = 0;
      const mockSplitTx = {
        execute: jest.fn().mockResolvedValue([{ code: 'PRG-20260827-0001' }]),
        select: jest.fn().mockImplementation(() => {
          txQueryCount++;
          const chain: any = {};
          chain.from = jest.fn().mockReturnValue(chain);
          chain.innerJoin = jest.fn().mockReturnValue(chain);
          chain.orderBy = jest.fn().mockReturnValue([
            { sequence_no: 1, process_id: 'proc-1', required_machine_class: 'STENTER' },
          ]);
          chain.where = jest.fn().mockImplementation(() => {
            if (txQueryCount === 1) {
              // 1. Lot lookup
              return {
                for: jest.fn().mockResolvedValue([
                  {
                    id: 'mock-lot-uuid',
                    lot_id: 'LOT-20260812-0001',
                    customer_id: 'cust-1',
                    weaver_id: 'weaver-1',
                    quality_id: 'qual-1',
                    remaining_unassigned_meters: '5000.000',
                  },
                ]),
              };
            }
            if (txQueryCount === 2) {
              // 2. Recipe lookup
              return [
                {
                  id: 'recipe-approved-uuid',
                  recipe_id: 'REC-001',
                  customer_id: 'cust-1',
                  weaver_id: 'weaver-1',
                  quality_id: 'qual-1',
                  color_id: 'color-navy-uuid',
                  status: 'ACTIVE',
                  revision_no: 1,
                },
              ];
            }
            if (txQueryCount === 3) {
              // 3. Color lookup
              return [{ id: 'color-navy-uuid', color_code: 'NAVY', color_name: 'Navy Blue' }];
            }
            if (txQueryCount === 4) {
              // 4. Lot pieces lookup
              return {
                for: jest.fn().mockResolvedValue([
                  { id: 'roll-1', piece_number: 'R01', measured_length_m: '2000.000' },
                ]),
              };
            }
            if (txQueryCount === 5) {
              // 5. Existing allocations lookup
              return [];
            }
            if (txQueryCount === 6) {
              // 6. Recipe steps lookup
              return {
                orderBy: jest.fn().mockReturnValue([
                  { sequence_no: 1, process_id: 'proc-1', required_machine_class: 'STENTER' },
                ]),
              };
            }
            return [];
          });
          return chain;
        }),
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([]),
          }),
        }),
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockImplementation((val) => ({
            returning: jest.fn().mockReturnValue([
              {
                id: val.program_id ? 'prog-uuid-1' : val.shade_code ? 'split-uuid-1' : 'piece-alloc-uuid',
                ...val,
              },
            ]),
          })),
        }),
      };

      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockSplitTx));

      const result = await service.createShadeSplit(
        'mock-lot-uuid',
        {
          recipe_id: 'recipe-approved-uuid',
          roll_ids: ['roll-1'],
        },
        'user-uuid'
      );

      expect(result.id).toBe('split-uuid-1');
      expect(result.program).toBeDefined();
      expect(result.program.status).toBe('PENDING_ALLOTMENT');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'PROGRAM_CREATED',
          entityType: 'programs',
        })
      );
    });

    it('should atomically create shade split and program in PENDING_RECIPE_APPROVAL when recipe is PENDING', async () => {
      let txQueryCount = 0;
      const mockSplitTx = {
        execute: jest.fn().mockResolvedValue([{ code: 'PRG-20260827-0002' }]),
        select: jest.fn().mockImplementation(() => {
          txQueryCount++;
          const chain: any = {};
          chain.from = jest.fn().mockReturnValue(chain);
          chain.innerJoin = jest.fn().mockReturnValue(chain);
          chain.orderBy = jest.fn().mockReturnValue([
            { sequence_no: 1, process_id: 'proc-1', required_machine_class: 'STENTER' },
          ]);
          chain.where = jest.fn().mockImplementation(() => {
            if (txQueryCount === 1) {
              return {
                for: jest.fn().mockResolvedValue([
                  {
                    id: 'mock-lot-uuid',
                    lot_id: 'LOT-20260812-0001',
                    customer_id: 'cust-1',
                    weaver_id: 'weaver-1',
                    quality_id: 'qual-1',
                    remaining_unassigned_meters: '5000.000',
                  },
                ]),
              };
            }
            if (txQueryCount === 2) {
              return [
                {
                  id: 'recipe-pending-uuid',
                  recipe_id: 'LAB-001',
                  customer_id: 'cust-1',
                  weaver_id: 'weaver-1',
                  quality_id: 'qual-1',
                  color_id: 'color-navy-uuid',
                  status: 'PENDING',
                  revision_no: 1,
                },
              ];
            }
            if (txQueryCount === 3) {
              return [{ id: 'color-navy-uuid', color_code: 'NAVY', color_name: 'Navy Blue' }];
            }
            if (txQueryCount === 4) {
              return {
                for: jest.fn().mockResolvedValue([
                  { id: 'roll-1', piece_number: 'R01', measured_length_m: '2000.000' },
                ]),
              };
            }
            if (txQueryCount === 5) {
              return [];
            }
            if (txQueryCount === 6) {
              return {
                orderBy: jest.fn().mockReturnValue([
                  { sequence_no: 1, process_id: 'proc-1', required_machine_class: 'STENTER' },
                ]),
              };
            }
            return [];
          });
          return chain;
        }),
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([]),
          }),
        }),
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockImplementation((val) => ({
            returning: jest.fn().mockReturnValue([
              {
                id: val.program_id ? 'prog-uuid-2' : val.shade_code ? 'split-uuid-2' : 'piece-alloc-uuid',
                ...val,
              },
            ]),
          })),
        }),
      };

      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockSplitTx));

      const result = await service.createShadeSplit(
        'mock-lot-uuid',
        {
          recipe_id: 'recipe-pending-uuid',
          roll_ids: ['roll-1'],
        },
        'user-uuid'
      );

      expect(result.id).toBe('split-uuid-2');
      expect(result.program).toBeDefined();
      expect(result.program.status).toBe('PENDING_RECIPE_APPROVAL');
    });

    it('should throw ConflictException if recipe is incompatible with inward lot', async () => {
      let txQueryCount = 0;
      const mockSplitTx = {
        select: jest.fn().mockImplementation(() => {
          txQueryCount++;
          const chain: any = {};
          chain.from = jest.fn().mockReturnValue(chain);
          chain.where = jest.fn().mockImplementation(() => {
            if (txQueryCount === 1) {
              return {
                for: jest.fn().mockResolvedValue([
                  {
                    id: 'mock-lot-uuid',
                    lot_id: 'LOT-20260812-0001',
                    customer_id: 'cust-1',
                    weaver_id: 'weaver-1',
                    quality_id: 'qual-1',
                    remaining_unassigned_meters: '5000.000',
                  },
                ]),
              };
            }
            if (txQueryCount === 2) {
              // Incompatible customer_id
              return [
                {
                  id: 'recipe-incompatible-uuid',
                  recipe_id: 'REC-002',
                  customer_id: 'cust-DIFFERENT',
                  weaver_id: 'weaver-1',
                  quality_id: 'qual-1',
                  color_id: 'color-navy-uuid',
                  status: 'ACTIVE',
                },
              ];
            }
            return [];
          });
          return chain;
        }),
      };

      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockSplitTx));

      await expect(
        service.createShadeSplit(
          'mock-lot-uuid',
          {
            recipe_id: 'recipe-incompatible-uuid',
            allocated_meters: '1000.000',
          },
          'user-uuid'
        )
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('updateShadeSplit', () => {
    it('should reject update if shade split status is not PENDING', async () => {
      let txQueryCount = 0;
      const mockTx = {
        select: jest.fn().mockImplementation(() => {
          txQueryCount++;
          const chain: any = {};
          chain.from = jest.fn().mockReturnValue(chain);
          chain.where = jest.fn().mockImplementation(() => {
            if (txQueryCount === 1) {
              return {
                for: jest.fn().mockResolvedValue([
                  { id: 'mock-lot-uuid', lot_id: 'LOT-20260812-0001', quality_id: 'qual-1', remaining_unassigned_meters: '5000.000' },
                ]),
              };
            }
            if (txQueryCount === 2) {
              return {
                for: jest.fn().mockResolvedValue([
                  { id: 'split-1', lot_id: 'mock-lot-uuid', status: 'IN_PRODUCTION', allocated_meters: '2000.000' },
                ]),
              };
            }
            return [];
          });
          return chain;
        }),
      };

      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockTx));

      await expect(
        service.updateShadeSplit(
          'mock-lot-uuid',
          'split-1',
          { allocated_meters: '1500.000' },
          'user-uuid'
        )
      ).rejects.toThrow(ConflictException);
    });

    it('should successfully update PENDING shade split, reconcile roll meters, and write audit log', async () => {
      let txQueryCount = 0;
      const mockTx = {
        select: jest.fn().mockImplementation(() => {
          txQueryCount++;
          const chain: any = {};
          chain.from = jest.fn().mockReturnValue(chain);
          chain.where = jest.fn().mockImplementation(() => {
            if (txQueryCount === 1) {
              // 1. Lot lookup
              return {
                for: jest.fn().mockResolvedValue([
                  { id: 'mock-lot-uuid', lot_id: 'LOT-20260812-0001', quality_id: 'qual-1', remaining_unassigned_meters: '5000.000' },
                ]),
              };
            }
            if (txQueryCount === 2) {
              // 2. Shade split lookup
              return {
                for: jest.fn().mockResolvedValue([
                  {
                    id: 'split-1',
                    lot_id: 'mock-lot-uuid',
                    color_id: 'color-navy-uuid',
                    shade_code: 'SHD-LOT-20260812-0001-NAVY',
                    status: 'PENDING',
                    allocated_meters: '2000.000',
                  },
                ]),
              };
            }
            if (txQueryCount === 3) {
              // 3. Lot pieces lookup
              return {
                for: jest.fn().mockResolvedValue([
                  { id: 'roll-1', piece_number: 'R01', measured_length_m: '1000.000' },
                  { id: 'roll-2', piece_number: 'R02', measured_length_m: '4000.000' },
                ]),
              };
            }
            if (txQueryCount === 4) {
              // 4. Other allocations lookup
              return [];
            }
            return [];
          });
          return chain;
        }),
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockImplementation(() => ({
              returning: jest.fn().mockResolvedValue([
                {
                  id: 'split-1',
                  shade_code: 'SHD-LOT-20260812-0001-NAVY',
                  status: 'PENDING',
                  allocated_meters: '2500.000',
                },
              ]),
            })),
          }),
        }),
        delete: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
        insert: jest.fn().mockReturnValue({
          values: jest.fn().mockImplementation((val) => ({
            returning: jest.fn().mockReturnValue([
              { id: 'alloc-new-uuid', ...val },
            ]),
          })),
        }),
      };

      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockTx));

      const result = await service.updateShadeSplit(
        'mock-lot-uuid',
        'split-1',
        {
          allocated_meters: '2500.000',
          roll_allocations: [
            { piece_id: 'roll-1', allocated_meters: '1000.000' },
            { piece_id: 'roll-2', allocated_meters: '1500.000' },
          ],
        },
        'user-uuid'
      );

      expect(result.allocated_meters).toBe('2500.000');
      expect(result.roll_allocations).toHaveLength(2);
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'SHADE_SPLIT_UPDATED',
          entityType: 'shade_splits',
        })
      );
    });
  });

  describe('deleteShadeSplit', () => {
    it('should reject delete if shade split status is not PENDING', async () => {
      let txQueryCount = 0;
      const mockTx = {
        select: jest.fn().mockImplementation(() => {
          txQueryCount++;
          const chain: any = {};
          chain.from = jest.fn().mockReturnValue(chain);
          chain.where = jest.fn().mockImplementation(() => {
            if (txQueryCount === 1) {
              return {
                for: jest.fn().mockResolvedValue([
                  { id: 'mock-lot-uuid', lot_id: 'LOT-20260812-0001', quality_id: 'qual-1', remaining_unassigned_meters: '5000.000' },
                ]),
              };
            }
            if (txQueryCount === 2) {
              return {
                for: jest.fn().mockResolvedValue([
                  { id: 'split-1', lot_id: 'mock-lot-uuid', status: 'COMPLETED', allocated_meters: '2000.000' },
                ]),
              };
            }
            return [];
          });
          return chain;
        }),
      };

      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockTx));

      await expect(
        service.deleteShadeSplit('mock-lot-uuid', 'split-1', 'user-uuid')
      ).rejects.toThrow(ConflictException);
    });

    it('should delete PENDING shade split, restore lot meters, and write audit log', async () => {
      let txQueryCount = 0;
      const mockTx = {
        select: jest.fn().mockImplementation(() => {
          txQueryCount++;
          const chain: any = {};
          chain.from = jest.fn().mockReturnValue(chain);
          chain.where = jest.fn().mockImplementation(() => {
            if (txQueryCount === 1) {
              // 1. Lot lookup
              return {
                for: jest.fn().mockResolvedValue([
                  { id: 'mock-lot-uuid', lot_id: 'LOT-20260812-0001', quality_id: 'qual-1', remaining_unassigned_meters: '5000.000' },
                ]),
              };
            }
            if (txQueryCount === 2) {
              // 2. Shade split lookup
              return {
                for: jest.fn().mockResolvedValue([
                  {
                    id: 'split-1',
                    lot_id: 'mock-lot-uuid',
                    status: 'PENDING',
                    allocated_meters: '2000.000',
                  },
                ]),
              };
            }
            if (txQueryCount === 3) {
              // 3. Existing allocations lookup
              return [{ id: 'alloc-1', piece_id: 'roll-1', allocated_meters: '2000.000' }];
            }
            return [];
          });
          return chain;
        }),
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([]),
          }),
        }),
        delete: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      };

      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockTx));

      const result = await service.deleteShadeSplit('mock-lot-uuid', 'split-1', 'user-uuid');

      expect(result.restored_meters).toBe('2000.000');
      expect(result.remaining_unassigned_meters).toBe('7000.000');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'SHADE_SPLIT_DELETED',
          entityType: 'shade_splits',
        })
      );
    });

    it('should delete associated unallocated program and steps when deleting PENDING shade split', async () => {
      let txQueryCount = 0;
      const mockTx = {
        select: jest.fn().mockImplementation(() => {
          txQueryCount++;
          const chain: any = {};
          chain.from = jest.fn().mockReturnValue(chain);
          chain.where = jest.fn().mockImplementation(() => {
            if (txQueryCount === 1) {
              return {
                for: jest.fn().mockResolvedValue([
                  { id: 'mock-lot-uuid', lot_id: 'LOT-20260812-0001', quality_id: 'qual-1', remaining_unassigned_meters: '5000.000' },
                ]),
              };
            }
            if (txQueryCount === 2) {
              return {
                for: jest.fn().mockResolvedValue([
                  {
                    id: 'split-1',
                    lot_id: 'mock-lot-uuid',
                    status: 'PENDING',
                    allocated_meters: '2000.000',
                  },
                ]),
              };
            }
            if (txQueryCount === 3) {
              return [{ id: 'alloc-1', piece_id: 'roll-1', allocated_meters: '2000.000' }];
            }
            if (txQueryCount === 4) {
              // Associated program
              return [
                {
                  id: 'prog-1',
                  program_id: 'PRG-001',
                  status: 'PENDING_ALLOTMENT',
                  shade_split_id: 'split-1',
                },
              ];
            }
            return [];
          });
          return chain;
        }),
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([]),
          }),
        }),
        delete: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      };

      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockTx));

      const result = await service.deleteShadeSplit('mock-lot-uuid', 'split-1', 'user-uuid');

      expect(result.restored_meters).toBe('2000.000');
      expect(mockTx.delete).toHaveBeenCalledTimes(4); // 1. program_steps, 2. programs, 3. shade_split_pieces, 4. shade_splits
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'PROGRAM_DELETED',
          entityType: 'programs',
        })
      );
    });
  });

  describe('findAllLots type filtering', () => {
    it('should query with MATERIAL_TRANSFER filter when type="MATERIAL_TRANSFER" or "MATERIAL"', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              leftJoin: jest.fn().mockReturnValue({
                leftJoin: jest.fn().mockReturnValue({
                  where: jest.fn().mockReturnValue({
                    orderBy: jest.fn().mockResolvedValue([
                      { id: 'lot-mat-1', inward_type: 'MATERIAL_TRANSFER', lot_id: 'LOT-01' },
                    ]),
                  }),
                }),
              }),
            }),
          }),
        }),
      });

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockResolvedValue([]),
            }),
          }),
        }),
      });

      const result = await service.findAllLots('MATERIAL_TRANSFER');
      expect(result).toHaveLength(1);
      expect(result[0].inward_type).toBe('MATERIAL_TRANSFER');
    });

    it('should query with SAMPLE filter when type="SAMPLE"', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              leftJoin: jest.fn().mockReturnValue({
                leftJoin: jest.fn().mockReturnValue({
                  where: jest.fn().mockReturnValue({
                    orderBy: jest.fn().mockResolvedValue([
                      { id: 'lot-smp-1', inward_type: 'SAMPLE', lot_id: 'SMP-01' },
                    ]),
                  }),
                }),
              }),
            }),
          }),
        }),
      });

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockResolvedValue([]),
            }),
          }),
        }),
      });

      const result = await service.findAllLots('SAMPLE');
      expect(result).toHaveLength(1);
      expect(result[0].inward_type).toBe('SAMPLE');
    });

    it('should query with customer_id filter when customerId is provided', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              leftJoin: jest.fn().mockReturnValue({
                leftJoin: jest.fn().mockReturnValue({
                  where: jest.fn().mockReturnValue({
                    orderBy: jest.fn().mockResolvedValue([
                      { id: 'lot-cust-1', customer_id: 'cust-123', lot_id: 'LOT-CUST-01' },
                    ]),
                  }),
                }),
              }),
            }),
          }),
        }),
      });

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockResolvedValue([]),
            }),
          }),
        }),
      });

      const result = await service.findAllLots(undefined, 'cust-123');
      expect(result).toHaveLength(1);
      expect(result[0].customer_id).toBe('cust-123');
    });

    it('should query and filter lots by customer_id + quality_id + optional weaver_id', async () => {
      // 1. Parent query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              leftJoin: jest.fn().mockReturnValue({
                leftJoin: jest.fn().mockReturnValue({
                  where: jest.fn().mockReturnValue({
                    orderBy: jest.fn().mockResolvedValue([
                      { id: 'parent-1', customer_id: 'cust-abc', weaver_id: 'weav-xyz', lot_id: 'INW-01', quality_id: null, total_received_meters: '1000.000' },
                    ]),
                  }),
                }),
              }),
            }),
          }),
        }),
      });

      // 2. Child query
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockResolvedValue([
                { id: 'child-1', parent_lot_id: 'parent-1', customer_id: 'cust-abc', weaver_id: 'weav-xyz', quality_id: 'qual-silk', quality_name: 'Silk 100%', lot_id: 'LOT-01' },
              ]),
            }),
          }),
        }),
      });

      const result = await service.findAllLots(undefined, 'cust-abc', 'qual-silk', 'weav-xyz');
      expect(result).toHaveLength(1);
      expect(result[0].customer_id).toBe('cust-abc');
      expect(result[0].children).toHaveLength(1);
      expect(result[0].children[0].quality_id).toBe('qual-silk');
    });
  });

  describe('importExcelLots', () => {
    it('should successfully import valid rows grouped into parent receipts, creating child lots and physical rolls', async () => {
      // Mock inward_lots check (Step 0) and master data verification queries
      mockDb.select
        .mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([]) }) }) // inward_lots (no existing duplicates)
        .mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([{ id: 'cust-1' }]) }) }) // customers
        .mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([{ id: 'weav-1' }]) }) }) // weavers
        .mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([{ id: 'qual-1' }, { id: 'qual-2' }]) }) }) // qualities
        .mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([{ id: 'col-1' }]) }) }); // colors

      const dto = {
        lots: [
          {
            customer_id: 'cust-1',
            weaver_id: 'weav-1',
            quality_id: 'qual-1',
            color_id: 'col-1',
            challan_number: 'CH-101',
            lot_number: 'LOT-A1',
            total_received_meters: '1000.000',
            received_kg: '250.000',
            received_takas: 5,
            glm: '250.00',
            description: 'Test consignment',
          },
          {
            customer_id: 'cust-1',
            weaver_id: 'weav-1',
            quality_id: 'qual-2',
            challan_number: 'CH-101',
            lot_number: 'LOT-A2',
            total_received_meters: '500.000',
            received_takas: 2,
          },
        ],
      };

      const result = await service.importExcelLots(dto as any, 'user-uuid');

      expect(result.success).toBe(true);
      expect(result.importedLotsCount).toBe(2);
      expect(result.receiptsCount).toBe(1);
      expect(result.rollsCount).toBe(7); // 5 + 2 rolls
      expect(mockAuditService.logTx).toHaveBeenCalled();
    });

    it('should throw BadRequestException if lots array is empty', async () => {
      await expect(service.importExcelLots({ lots: [] }, 'user-uuid')).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if customer_id is missing on any row', async () => {
      const dto = {
        lots: [
          {
            customer_id: '',
            quality_id: 'qual-1',
            total_received_meters: '100.000',
            received_takas: 2,
          },
        ],
      };
      await expect(service.importExcelLots(dto as any, 'user-uuid')).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if total_received_meters is zero or negative', async () => {
      const dto = {
        lots: [
          {
            customer_id: 'cust-1',
            quality_id: 'qual-1',
            total_received_meters: '0.000',
            received_takas: 2,
          },
        ],
      };
      await expect(service.importExcelLots(dto as any, 'user-uuid')).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if received_takas is invalid', async () => {
      // Non-numeric
      await expect(
        service.importExcelLots(
          {
            lots: [
              {
                customer_id: 'cust-1',
                quality_id: 'qual-1',
                total_received_meters: '100.000',
                received_takas: 'abc' as any,
              },
            ],
          } as any,
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);

      // Decimal
      await expect(
        service.importExcelLots(
          {
            lots: [
              {
                customer_id: 'cust-1',
                quality_id: 'qual-1',
                total_received_meters: '100.000',
                received_takas: 10.5 as any,
              },
            ],
          } as any,
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if customer does not exist in master data', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]), // customer not found
        }),
      });

      const dto = {
        lots: [
          {
            customer_id: 'non-existent-cust',
            quality_id: 'qual-1',
            total_received_meters: '100.000',
            received_takas: 2,
          },
        ],
      };

      await expect(service.importExcelLots(dto as any, 'user-uuid')).rejects.toThrow(BadRequestException);
    });

    it('should skip duplicate lot within the same Excel batch instead of failing', async () => {
      mockDb.select
        .mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([]) }) }) // inward_lots
        .mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([{ id: 'cust-1' }]) }) }) // customers
        .mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([{ id: 'qual-1' }, { id: 'qual-2' }]) }) }); // qualities

      const dto = {
        lots: [
          {
            customer_id: 'cust-1',
            quality_id: 'qual-1',
            challan_number: 'CH-99',
            lot_number: 'L-1',
            total_received_meters: '100.000',
            received_takas: 2,
          },
          {
            customer_id: 'cust-1',
            quality_id: 'qual-2',
            challan_number: 'CH-99',
            lot_number: 'L-1',
            total_received_meters: '200.000',
            received_takas: 4,
          },
        ],
      };

      const result = await service.importExcelLots(dto as any, 'user-uuid');
      expect(result.success).toBe(true);
      expect(result.importedLotsCount).toBe(1);
      expect(result.skippedCount).toBe(1);
      expect(result.skippedEntries).toEqual([{ lot_id: 'L-1', reason: 'Already exists' }]);
    });

    it('should skip lot when lot_id/lot_number already exists in inward_lots instead of failing', async () => {
      mockDb.select
        .mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([{ lot_id: 'LOT-EXISTING', lot_number: 'LOT-EXISTING' }]) }) }); // inward_lots

      const dto = {
        lots: [
          {
            customer_id: 'cust-1',
            quality_id: 'qual-1',
            challan_number: 'CH-EXISTING',
            lot_number: 'LOT-EXISTING',
            total_received_meters: '100.000',
            received_takas: 2,
          },
        ],
      };

      const result = await service.importExcelLots(dto as any, 'user-uuid');
      expect(result.success).toBe(true);
      expect(result.importedLotsCount).toBe(0);
      expect(result.skippedCount).toBe(1);
      expect(result.skippedEntries).toEqual([{ lot_id: 'LOT-EXISTING', reason: 'Already exists' }]);
    });

    it('should group rows by customer_id + weaver_id into separate parent receipts within one transaction', async () => {
      mockDb.select
        .mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([{ id: 'cust-A' }, { id: 'cust-B' }]) }) })
        .mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([{ id: 'weav-A' }, { id: 'weav-B' }]) }) })
        .mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([{ id: 'qual-1' }, { id: 'qual-2' }]) }) });

      const dto = {
        lots: [
          {
            customer_id: 'cust-A',
            weaver_id: 'weav-A',
            quality_id: 'qual-1',
            total_received_meters: '500.000',
            received_takas: 5,
          },
          {
            customer_id: 'cust-B',
            weaver_id: 'weav-B',
            quality_id: 'qual-2',
            total_received_meters: '800.000',
            received_takas: 8,
          },
        ],
      };

      const result = await service.importExcelLots(dto as any, 'user-uuid');
      expect(result.receiptsCount).toBe(2);
      expect(result.importedLotsCount).toBe(2);
      expect(result.rollsCount).toBe(13);
    });
  });
});

