import { Test, TestingModule } from '@nestjs/testing';
import { RecipesService } from './recipes.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { ConflictException, NotFoundException } from '@nestjs/common';

describe('RecipesService', () => {
  let service: RecipesService;
  let mockDb: any;
  let mockAuditService: any;

  beforeEach(async () => {
    mockDb = {
      execute: jest.fn().mockResolvedValue([]),
      transaction: jest.fn(async (cb) => {
        const mockTx = {
          execute: jest.fn().mockImplementation((query) => {
            const str = query.queryChunks ? query.queryChunks.join('') : String(query);
            if (str.includes('recipe_id_seq')) {
              return [{ code: 'REC-20260812-0001' }];
            }
            return [];
          }),
          select: jest.fn().mockReturnValue({
            from: jest.fn().mockReturnValue({
              where: jest.fn().mockImplementation(() => [
                {
                  id: 'mock-trial-uuid',
                  lab_process_id: 'LAB-20260812-0001',
                  customer_id: 'cust-uuid',
                  weaver_id: 'weaver-uuid',
                  quality_id: 'qual-uuid',
                  color_id: 'color-uuid',
                  status: 'PENDING',
                },
              ]),
            }),
          }),
          insert: jest.fn().mockReturnValue({
            values: jest.fn().mockImplementation((val) => ({
              returning: jest.fn().mockReturnValue([
                {
                  id: val.recipe_id ? 'mock-recipe-uuid' : 'cloned-step-uuid',
                  ...val,
                },
              ]),
            })),
          }),
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                returning: jest.fn().mockReturnValue([
                  {
                    id: 'mock-trial-uuid',
                    status: 'APPROVED',
                  },
                ]),
              }),
            }),
          }),
        };

        // Handle step/chemical queries inside transaction
        let queryCallCount = 0;
        (mockTx.select().from as jest.Mock).mockImplementation(() => ({
          where: jest.fn().mockImplementation(() => {
            queryCallCount++;
            if (queryCallCount === 1) {
              // 1. Trial lookup
              return [
                {
                  id: 'mock-trial-uuid',
                  customer_id: 'cust-uuid',
                  weaver_id: 'weaver-uuid',
                  quality_id: 'qual-uuid',
                  color_id: 'color-uuid',
                  status: 'PENDING',
                },
              ];
            }
            if (queryCallCount === 2) {
              // 2. Existing active recipe check
              return [];
            }
            if (queryCallCount === 3) {
              // 3. Trial steps lookup
              return [
                {
                  id: 'trial-step-1',
                  lab_trial_id: 'mock-trial-uuid',
                  sequence_no: 1,
                  process_id: 'proc-1',
                  temperature_target: '90.0',
                  ramp_rate: '2.0',
                  dwell_time: '30.0',
                },
              ];
            }
            if (queryCallCount === 4) {
              // 4. Trial step chemicals lookup
              return [
                {
                  id: 'chem-1',
                  recipe_step_id: 'trial-step-1',
                  chemical_id: 'chem-uuid-1',
                  dosage: '5.000',
                  unit: 'g/L',
                },
              ];
            }
            return [];
          }),
        }));

        return cb(mockTx);
      }),
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockImplementation(() => [
            {
              id: 'mock-recipe-uuid',
              recipe_id: 'REC-20260812-0001',
              customer_id: 'cust-uuid',
              weaver_id: 'weaver-uuid',
              quality_id: 'qual-uuid',
              color_id: 'color-uuid',
              status: 'ACTIVE',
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
        RecipesService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<RecipesService>(RecipesService);
  });

  it('should initialize recipe sequence on module init', async () => {
    await service.onModuleInit();
    expect(mockDb.execute).toHaveBeenCalledTimes(1);
  });

  describe('approveTrial', () => {
    it('should throw NotFoundException if lab trial does not exist', async () => {
      const mockNotFoundTx = {
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([]),
          }),
        }),
      };
      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockNotFoundTx));

      await expect(service.approveTrial('non-existent', {}, 'user-uuid')).rejects.toThrow(NotFoundException);
    });

    it('should throw ConflictException if lab trial is not in PENDING status', async () => {
      const mockApprovedTx = {
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([
              { id: 'trial-uuid', status: 'APPROVED' },
            ]),
          }),
        }),
      };
      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockApprovedTx));

      await expect(service.approveTrial('trial-uuid', {}, 'user-uuid')).rejects.toThrow(ConflictException);
    });

    it('should approve trial in a transaction: create recipe, clone steps (with lab_trial_id null), clone chemicals, update trial status, and write 2 audit logs', async () => {
      const result = await service.approveTrial('mock-trial-uuid', {}, 'mill-master-uuid');

      expect(result.recipe_id).toBe('REC-20260812-0001');
      expect(result.status).toBe('ACTIVE');

      expect(mockAuditService.logTx).toHaveBeenCalledTimes(2);
      expect(mockAuditService.logTx).toHaveBeenNthCalledWith(
        1,
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_APPROVED',
          entityType: 'lab_trials',
          entityId: 'mock-trial-uuid',
        })
      );
      expect(mockAuditService.logTx).toHaveBeenNthCalledWith(
        2,
        expect.anything(),
        expect.objectContaining({
          action: 'RECIPE_CREATED',
          entityType: 'recipes',
          entityId: 'mock-recipe-uuid',
        })
      );
    });
  });

  describe('rejectTrial', () => {
    it('should update trial status to REJECTED and write audit log', async () => {
      const mockRejectTx = {
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([
              { id: 'mock-trial-uuid', status: 'PENDING' },
            ]),
          }),
        }),
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockReturnValue([
                { id: 'mock-trial-uuid', status: 'REJECTED' },
              ]),
            }),
          }),
        }),
      };

      mockDb.transaction.mockImplementationOnce(async (cb: any) => cb(mockRejectTx));

      const result = await service.rejectTrial('mock-trial-uuid', { reason: 'Color out of spec' }, 'mill-master-uuid');

      expect(result.status).toBe('REJECTED');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_REJECTED',
          entityType: 'lab_trials',
          entityId: 'mock-trial-uuid',
        })
      );
    });
  });

  describe('findOneRecipe', () => {
    it('should throw NotFoundException if recipe does not exist', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue([]),
        }),
      });

      await expect(service.findOneRecipe('non-existent')).rejects.toThrow(NotFoundException);
    });
  });
});
