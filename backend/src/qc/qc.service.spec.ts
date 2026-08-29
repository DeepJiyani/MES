import { Test, TestingModule } from '@nestjs/testing';
import { QcService } from './qc.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import { BadRequestException, ConflictException } from '@nestjs/common';

describe('QcService', () => {
  let service: QcService;
  let mockDb: any;
  let mockAuditService: any;
  let mockPlanningGateway: any;

  beforeEach(async () => {
    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
      log: jest.fn().mockResolvedValue(undefined),
    };

    mockPlanningGateway = {
      emitToRoom: jest.fn(),
    };

    mockDb = {
      execute: jest.fn().mockResolvedValue([]),
      transaction: jest.fn(async (cb) => {
        const fakeTx = {
          select: jest.fn().mockReturnValue({
            from: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                for: jest.fn().mockResolvedValue([
                  { id: 'prog-1', status: 'PENDING_QC' },
                ]),
                orderBy: jest.fn().mockReturnValue({
                  limit: jest.fn().mockResolvedValue([]),
                }),
              }),
            }),
          }),
          insert: jest.fn().mockReturnValue({
            values: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([
                { id: 'qc-1', status: 'FAIL', defect_type: 'STAIN' },
              ]),
            }),
          }),
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockReturnValue({
              where: jest.fn().mockResolvedValue([]),
            }),
          }),
        };
        return await cb(fakeTx);
      }),
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockResolvedValue([
              { id: 'dt-1', type_name: 'STAIN' },
              { id: 'dt-2', type_name: 'TEAR' },
            ]),
          }),
        }),
      }),
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([
            { id: 'dt-new', type_name: 'Abrasion Mark' },
          ]),
        }),
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QcService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
        { provide: PlanningGateway, useValue: mockPlanningGateway },
      ],
    }).compile();

    service = module.get<QcService>(QcService);
  });

  describe('onModuleInit', () => {
    it('should create table and insert default defect types', async () => {
      await service.onModuleInit();
      expect(mockDb.execute).toHaveBeenCalled();
    });
  });

  describe('findAllDefectTypes', () => {
    it('should return defect types from database ordered by type_name', async () => {
      const result = await service.findAllDefectTypes();
      expect(result.length).toBe(2);
      expect(result[0].type_name).toBe('STAIN');
      expect(result[1].type_name).toBe('TEAR');
    });

    it('should return default defect types fallback if db returns empty', async () => {
      mockDb.select = jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await service.findAllDefectTypes();
      expect(result.length).toBe(6);
      expect(result.map((d: any) => d.type_name)).toContain('STAIN');
      expect(result.map((d: any) => d.type_name)).toContain('OTHER');
    });
  });

  describe('createDefectType', () => {
    it('should successfully create a new defect type and write audit log', async () => {
      mockDb.select = jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await service.createDefectType('Abrasion Mark', 'user-1');
      expect(result.type_name).toBe('Abrasion Mark');
      expect(mockDb.insert).toHaveBeenCalled();
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'CREATE_DEFECT_TYPE',
          entityType: 'defect_types',
        })
      );
    });

    it('should throw BadRequestException if defect type name is empty or whitespace', async () => {
      await expect(service.createDefectType('   ', 'user-1')).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if defect type name exceeds 128 characters', async () => {
      const longName = 'A'.repeat(129);
      await expect(service.createDefectType(longName, 'user-1')).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException if defect type name already exists (case-insensitive)', async () => {
      mockDb.select = jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([
            { id: 'dt-existing', type_name: 'Abrasion Mark' },
          ]),
        }),
      });

      await expect(service.createDefectType('abrasion mark', 'user-1')).rejects.toThrow(ConflictException);
    });
  });
});
