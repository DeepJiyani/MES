import { Test, TestingModule } from '@nestjs/testing';
import { OutwardService } from './outward.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

describe('OutwardService', () => {
  let service: OutwardService;
  let mockDb: any;
  let mockAuditService: any;
  let mockPlanningGateway: any;

  beforeEach(async () => {
    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
    };

    mockPlanningGateway = {
      emitToRoom: jest.fn(),
    };

    mockDb = {
      execute: jest.fn().mockResolvedValue([{ seq: 1 }]),
      select: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
      transaction: jest.fn((cb) => cb(mockDb)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OutwardService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
        { provide: PlanningGateway, useValue: mockPlanningGateway },
      ],
    }).compile();

    service = module.get<OutwardService>(OutwardService);
  });

  describe('createOutwardBill', () => {
    it('should reject PIECE billing unit', async () => {
      await expect(service.createOutwardBill({
        customer_id: 'cust-1',
        dispatch_date: '2026-08-01',
        billing_unit: 'PIECE',
        configured_margin_percent: 10,
        items: [{ program_id: 'p1', rate: 100 }],
      }, 'user-id')).rejects.toThrow(UnprocessableEntityException);
    });

    it('should reject duplicate programs in request', async () => {
      await expect(service.createOutwardBill({
        customer_id: 'cust-1',
        dispatch_date: '2026-08-01',
        billing_unit: 'METER',
        configured_margin_percent: 10,
        items: [
          { program_id: 'p1', quantity_meters: 100, rate: 100 },
          { program_id: 'p1', quantity_meters: 100, rate: 100 }
        ],
      }, 'user-id')).rejects.toThrow(ConflictException);
    });

    it('should create outward bill successfully', async () => {
      let selectCallCount = 0;
      mockDb.select.mockImplementation(() => {
        selectCallCount++;
        return {
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([
                { id: 'p1', lot_id: 'lot-1', status: 'FINAL_INSPECTION', assigned_shade_meters: '500', version: 1 }
              ]), // program
            }),
          }),
        };
      });

      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{ id: 'p1', lot_id: 'lot-1', status: 'FINAL_INSPECTION', assigned_shade_meters: '500', version: 1 }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([]), // outward_items check (empty)
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ id: 'lot-1', customer_id: 'cust-1' }]), // lot check
          }),
        });

      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'bill-1', outward_bill_id: 'OWB-1' }]),
        }),
      });

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'p1' }]),
          }),
        }),
      });

      const res = await service.createOutwardBill({
        customer_id: 'cust-1',
        dispatch_date: '2026-08-01',
        billing_unit: 'METER',
        configured_margin_percent: 10,
        items: [{ program_id: 'p1', quantity_meters: 100, rate: 100 }],
      }, 'user-id');

      expect(res.bill.id).toBe('bill-1');
      expect(mockAuditService.logTx).toHaveBeenCalledTimes(2); // Bill and Program
    });
  });
});
