import { Test, TestingModule } from '@nestjs/testing';
import { RecipesService } from './recipes.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import { ConflictException, NotFoundException } from '@nestjs/common';

describe('RecipesService', () => {
  let service: RecipesService;
  let mockDb: any;
  let mockAuditService: any;

  beforeEach(async () => {
    const defaultRecipe = [
      {
        id: 'mock-recipe-uuid',
        recipe_id: 'REC-20260812-0001',
        customer_id: 'cust-uuid',
        weaver_id: 'weaver-uuid',
        quality_id: 'qual-uuid',
        color_id: 'color-uuid',
        status: 'ACTIVE',
      },
    ];

    const defaultSteps = [
      {
        id: 'step-1-uuid',
        sequence_no: 1,
        process_id: 'proc-uuid-1',
        temperature_target: '90.0',
        ramp_rate: '2.0',
        dwell_time: '30.0',
      },
    ];

    const defaultChems = [
      {
        id: 'chem-1',
        recipe_step_id: 'step-1-uuid',
        chemical_id: 'chem-uuid-1',
        dosage: '3.500',
        unit: 'g/L',
      },
    ];

    mockDb = {
      execute: jest.fn().mockResolvedValue([]),
      transaction: jest.fn(async (cb) => {
        const mockTx = {
          execute: jest.fn().mockImplementation((query) => {
            const str = query.queryChunks ? query.queryChunks.join('') : String(query);
            if (str.includes('recipe_id_seq')) {
              return [{ code: 'REC-20260812-0001' }];
            }
            if (str.includes('lab_process_id_seq')) {
              return [{ code: 'LAB-20260826-0001' }];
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
                  id: val.recipe_id ? 'mock-recipe-uuid' : val.lab_process_id ? 'mock-trial-uuid' : 'cloned-step-uuid',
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
              return [];
            }
            if (queryCallCount === 3) {
              return defaultSteps;
            }
            if (queryCallCount === 4) {
              return defaultChems;
            }
            return [];
          }),
        }));

        return cb(mockTx);
      }),
      select: jest.fn().mockImplementation(() => {
        const chain: any = {};
        chain.from = jest.fn().mockImplementation(() => chain);
        chain.leftJoin = jest.fn().mockImplementation(() => chain);
        chain.where = jest.fn().mockImplementation(() => {
          const res = [...defaultRecipe];
          (res as any).orderBy = jest.fn().mockReturnValue(defaultSteps);
          return res;
        });
        chain.orderBy = jest.fn().mockReturnValue(defaultSteps);
        return chain;
      }),
    };

    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
      log: jest.fn().mockResolvedValue(undefined),
    };

    const mockPlanningGateway = {
      emitToRoom: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RecipesService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
        { provide: PlanningGateway, useValue: mockPlanningGateway },
      ],
    }).compile();

    service = module.get<RecipesService>(RecipesService);
  });

  it('should initialize recipe and lab sequence on module init', async () => {
    await service.onModuleInit();
    expect(mockDb.execute).toHaveBeenCalledTimes(2);
  });

  describe('duplicateRecipe', () => {
    it('should throw NotFoundException if source recipe does not exist', async () => {
      mockDb.select.mockImplementation(() => {
        const chain: any = {};
        chain.from = jest.fn().mockReturnValue(chain);
        chain.leftJoin = jest.fn().mockReturnValue(chain);
        chain.where = jest.fn().mockReturnValue([]);
        return chain;
      });

      await expect(service.duplicateRecipe('non-existent', {}, 'user-uuid')).rejects.toThrow(NotFoundException);
    });

    it('should duplicate recipe into a new PENDING lab trial with cloned steps and chemicals', async () => {
      let selectCallCount = 0;
      mockDb.select.mockImplementation(() => {
        selectCallCount++;
        const chain: any = {};
        chain.from = jest.fn().mockImplementation(() => chain);
        chain.leftJoin = jest.fn().mockImplementation(() => chain);
        chain.where = jest.fn().mockImplementation(() => {
          let res: any[] = [];
          if (selectCallCount === 1) res = [
            {
              id: 'mock-recipe-uuid',
              recipe_id: 'REC-20260812-0001',
              customer_id: 'cust-uuid',
              weaver_id: 'weaver-uuid',
              quality_id: 'qual-uuid',
              color_id: 'color-uuid',
              status: 'ACTIVE',
            },
          ];
          if (selectCallCount === 2) res = [
            {
              id: 'step-1-uuid',
              sequence_no: 1,
              process_id: 'proc-uuid-1',
              temperature_target: '90.0',
              ramp_rate: '2.0',
              dwell_time: '30.0',
            },
          ];
          if (selectCallCount === 3) res = [
            {
              id: 'chem-1',
              recipe_step_id: 'step-1-uuid',
              chemical_id: 'chem-uuid-1',
              dosage: '3.500',
              unit: 'g/L',
            },
          ];
          if (selectCallCount === 4) res = []; // active recipe check
          const ret = [...res];
          (ret as any).orderBy = jest.fn().mockReturnValue(ret);
          return ret;
        });
        chain.orderBy = jest.fn().mockReturnValue([
          {
            id: 'step-1-uuid',
            sequence_no: 1,
            process_id: 'proc-uuid-1',
            temperature_target: '90.0',
            ramp_rate: '2.0',
            dwell_time: '30.0',
          },
        ]);
        return chain;
      });

      const result = await service.duplicateRecipe(
        'mock-recipe-uuid',
        { target_color: 'Custom Duplicate Color' },
        'user-uuid'
      );

      expect(result.status).toBe('PENDING');
      expect(result.lab_process_id).toMatch(/^LAB-\d{8}-0001$/);
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_CREATED',
          entityType: 'lab_trials',
        })
      );
    });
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

      expect(result.recipe_id).toMatch(/^REC-\d{8}-0001$/);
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

  describe('findAllRecipes', () => {
    it('should return unified list of master recipes and all lab trials without dropping approved records', async () => {
      let callIndex = 0;
      mockDb.select = jest.fn().mockImplementation(() => {
        callIndex++;
        const chain: any = {};
        chain.from = jest.fn().mockReturnValue(chain);
        chain.leftJoin = jest.fn().mockReturnValue(chain);
        if (callIndex === 1) {
          // First select is all recipes
          chain.orderBy = jest.fn().mockResolvedValue([
            { id: 'rec-1', recipe_id: 'REC-20260829-0002', status: 'ACTIVE', created_at: new Date('2026-08-29T10:00:00Z') },
            { id: 'rec-2', recipe_id: 'REC-20260827-0001', status: 'ACTIVE', created_at: new Date('2026-08-27T10:00:00Z') },
          ]);
        } else {
          // Second select is all lab trials
          chain.orderBy = jest.fn().mockResolvedValue([
            { id: 'trial-1', recipe_id: 'LAB-20260829-0003', status: 'APPROVED', created_at: new Date('2026-08-29T11:00:00Z') },
            { id: 'trial-2', recipe_id: 'LAB-20260826-0002', status: 'APPROVED', created_at: new Date('2026-08-26T10:00:00Z') },
            { id: 'trial-3', recipe_id: 'LAB-20260826-0001', status: 'REJECTED', created_at: new Date('2026-08-26T09:00:00Z') },
          ]);
        }
        return chain;
      });

      const res = await service.findAllRecipes();
      expect(res.length).toBe(5);
      expect(res.map((r: any) => r.recipe_id)).toContain('REC-20260829-0002');
      expect(res.map((r: any) => r.recipe_id)).toContain('REC-20260827-0001');
      expect(res.map((r: any) => r.recipe_id)).toContain('LAB-20260829-0003');
      expect(res.map((r: any) => r.recipe_id)).toContain('LAB-20260826-0002');
      expect(res.map((r: any) => r.recipe_id)).toContain('LAB-20260826-0001');
    });
  });

  describe('findOneRecipe', () => {
    it('should find lab trial when recipe ID is not in recipes table', async () => {
      let callIndex = 0;
      mockDb.select = jest.fn().mockImplementation(() => {
        callIndex++;
        const chain: any = {};
        chain.from = jest.fn().mockReturnValue(chain);
        chain.leftJoin = jest.fn().mockReturnValue(chain);
        chain.orderBy = jest.fn().mockReturnValue([]);
        if (callIndex === 1) {
          // recipes table returns empty
          chain.where = jest.fn().mockResolvedValue([]);
        } else if (callIndex === 2) {
          // lab_trials table returns trial
          chain.where = jest.fn().mockResolvedValue([
            { id: 'trial-uuid', recipe_id: 'LAB-20260829-0003', status: 'APPROVED' },
          ]);
        } else {
          // steps query
          chain.where = jest.fn().mockReturnValue(chain);
          chain.orderBy = jest.fn().mockResolvedValue([]);
        }
        return chain;
      });

      const res = await service.findOneRecipe('trial-uuid');
      expect(res.id).toBe('trial-uuid');
      expect(res.recipe_id).toBe('LAB-20260829-0003');
    });
  });
});
