import { Test, TestingModule } from '@nestjs/testing';
import { QualitysService } from './qualities.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { BadRequestException } from '@nestjs/common';

describe('QualitysService - Fabric Types Master Data', () => {
  let service: QualitysService;
  let mockDb: any;
  let mockAuditService: any;
  let counter = 0;

  beforeEach(async () => {
    counter = 0;
    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
    };

    mockDb = {
      execute: jest.fn().mockResolvedValue([]),
      transaction: jest.fn(async (cb) => {
        const fakeTx = {
          execute: jest.fn().mockImplementation(async () => {
            counter++;
            const padded = String(counter).padStart(6, '0');
            return [{ code: 'QLT-' + padded }];
          }),
          insert: jest.fn().mockReturnValue({
            values: jest.fn().mockImplementation((values) => ({
              returning: jest.fn().mockResolvedValue([
                {
                  id: 'qlt-uuid-' + counter,
                  ...values,
                },
              ]),
            })),
          }),
        };
        return await cb(fakeTx);
      }),
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockResolvedValue([]),
          }),
        }),
      }),
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'ft-1', type_name: 'Special Technical Fabric' }]),
        }),
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QualitysService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<QualitysService>(QualitysService);
  });

  it('should return default fabric types when query succeeds or is empty', async () => {
    const fabricTypes = await service.findAllFabricTypes();
    expect(fabricTypes.length).toBeGreaterThanOrEqual(7);
    expect(fabricTypes.map((f: any) => f.type_name)).toContain('Cotton');
    expect(fabricTypes.map((f: any) => f.type_name)).toContain('Polyester');
  });

  it('should create a new fabric type and log audit event', async () => {
    const result = await service.createFabricType('Special Technical Fabric', 'High tensile technical textile', 'user-1');
    expect(result.type_name).toBe('Special Technical Fabric');
    expect(mockAuditService.logTx).toHaveBeenCalled();
  });

  it('should reject empty fabric type name with BadRequestException', async () => {
    await expect(service.createFabricType('   ')).rejects.toThrow(BadRequestException);
  });

  describe('Customer Scoping', () => {
    it('should create a Global fabric quality by default', async () => {
      const res = await service.create(
        {
          quality_name: 'Global Cambric 60s',
          fiber_type: 'Cotton',
        },
        'user-1'
      );
      expect(res.customer_ids).toEqual([]);
      expect(mockAuditService.logTx).toHaveBeenCalled();
    });

    it('should create a Customer Specific quality with assigned customer ids', async () => {
      const res = await service.create(
        {
          quality_name: 'Custom Fabric for Acme',
          fiber_type: 'Viscose',
          customer_scope: 'CUSTOMER_SPECIFIC',
          customer_ids: ['cust-1', 'cust-2'],
        },
        'user-1'
      );
      expect(res.customer_ids).toEqual(['cust-1', 'cust-2']);
    });

    it('should throw BadRequestException if Customer Specific quality has no customers', async () => {
      await expect(
        service.create(
          {
            quality_name: 'Custom Fabric with no customer',
            customer_scope: 'CUSTOMER_SPECIFIC',
            customer_ids: [],
          },
          'user-1'
        )
      ).rejects.toThrow(BadRequestException);
    });
  });
});

