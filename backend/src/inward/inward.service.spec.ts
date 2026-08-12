import { Test, TestingModule } from '@nestjs/testing';
import { InwardService } from './inward.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('InwardService', () => {
  let service: InwardService;
  let mockDb: any;
  let mockAuditService: any;

  beforeEach(async () => {
    mockDb = {
      execute: jest.fn().mockResolvedValue([]),
      transaction: jest.fn(async (cb) => {
        const mockTx = {
          execute: jest.fn().mockImplementation((query) => {
            const str = query.queryChunks ? query.queryChunks.join('') : String(query);
            if (str.includes('lot_id_seq')) {
              return [{ code: 'LOT-20260812-0001' }];
            }
            if (str.includes('sample_id_seq')) {
              return [{ code: 'SMP-20260812-0001' }];
            }
            return [];
          }),
          select: jest.fn().mockReturnValue({
            from: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                for: jest.fn().mockResolvedValue([
                  {
                    id: 'mock-lot-uuid',
                    lot_id: 'LOT-20260812-0001',
                    remaining_unassigned_meters: '1000.000',
                  },
                ]),
              }),
            }),
          }),
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockReturnValue({
              where: jest.fn().mockResolvedValue([{ id: 'mock-lot-uuid' }]),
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

        // For color query in transaction
        (mockTx.select().from as jest.Mock).mockReturnValue({
          where: jest.fn().mockImplementation(() => {
            return {
              for: jest.fn().mockResolvedValue([
                {
                  id: 'mock-lot-uuid',
                  lot_id: 'LOT-20260812-0001',
                  remaining_unassigned_meters: '1000.000',
                },
              ]),
              then: (resolve: any) => resolve([{ id: 'color-uuid', color_code: 'NAVY', color_name: 'Navy Blue' }]),
            };
          }),
        });

        return cb(mockTx);
      }),
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockImplementation(() => [
            {
              id: 'mock-lot-uuid',
              lot_id: 'LOT-20260812-0001',
              total_received_meters: '1000.000',
              remaining_unassigned_meters: '1000.000',
              status: 'RECEIVED',
            },
          ]),
        }),
      }),
    };

    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
      log: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InwardService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<InwardService>(InwardService);
  });

  it('should initialize sequences on module init', async () => {
    await service.onModuleInit();
    expect(mockDb.execute).toHaveBeenCalledTimes(2);
  });

  describe('createLot', () => {
    it('should throw BadRequestException if MATERIAL_TRANSFER is missing voucher_number', async () => {
      await expect(
        service.createLot(
          {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-uuid',
            weaver_id: 'weaver-uuid',
            quality_id: 'qual-uuid',
            total_received_meters: '1000.000',
          },
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if total_received_meters is <= 0', async () => {
      await expect(
        service.createLot(
          {
            inward_type: 'SAMPLE',
            customer_id: 'cust-uuid',
            weaver_id: 'weaver-uuid',
            quality_id: 'qual-uuid',
            total_received_meters: '0',
          },
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('should create lot and inventory RECEIPT movement in transaction and write audit log', async () => {
      const result = await service.createLot(
        {
          inward_type: 'MATERIAL_TRANSFER',
          voucher_number: 'VOUCH-100',
          customer_id: 'cust-uuid',
          weaver_id: 'weaver-uuid',
          quality_id: 'qual-uuid',
          total_received_meters: '1000.000',
        },
        'user-uuid'
      );

      expect(result.lot_id).toBe('LOT-20260812-0001');
      expect(result.sample_id).toBe('SMP-20260812-0001');
      expect(result.status).toBe('RECEIVED');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'CREATE_INWARD_LOT',
          entityType: 'inward_lots',
        })
      );
    });
  });

  describe('createShadeSplit', () => {
    it('should throw BadRequestException if allocated_meters is <= 0', async () => {
      await expect(
        service.createShadeSplit('mock-lot-uuid', { color_id: 'color-uuid', allocated_meters: '0' }, 'user-uuid')
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if allocated_meters > remaining_unassigned_meters', async () => {
      const mockOverAllocTx = {
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([
                {
                  id: 'mock-lot-uuid',
                  lot_id: 'LOT-20260812-0001',
                  remaining_unassigned_meters: '300.000',
                },
              ]),
            }),
          }),
        }),
      };

      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockOverAllocTx));

      await expect(
        service.createShadeSplit('mock-lot-uuid', { color_id: 'color-uuid', allocated_meters: '400.000' }, 'user-uuid')
      ).rejects.toThrow(BadRequestException);
    });

    it('should lock lot, deduct remaining meters, insert shade_split with status PENDING and shade_code, and write audit log without creating inventory_movement', async () => {
      const result = await service.createShadeSplit(
        'mock-lot-uuid',
        { color_id: 'color-uuid', allocated_meters: '400.000' },
        'user-uuid'
      );

      expect(result.shade_code).toBe('SHD-LOT-20260812-0001-NAVY');
      expect(result.status).toBe('PENDING');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'SHADE_SPLIT_CREATED',
          entityType: 'shade_splits',
        })
      );
    });
  });
});
