import { Test, TestingModule } from '@nestjs/testing';
import { LabService } from './lab.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';

describe('LabService', () => {
  let service: LabService;
  let mockDb: any;
  let mockAuditService: any;

  const createQueryMock = (defaultResult: any[] = []) => {
    const chain: any = {
      from: jest.fn().mockImplementation(() => chain),
      leftJoin: jest.fn().mockImplementation(() => chain),
      where: jest.fn().mockImplementation(() => chain),
      orderBy: jest.fn().mockImplementation(() => defaultResult),
      then: (resolve: any) => Promise.resolve(resolve(defaultResult)),
    };
    // If where is awaited directly (without orderBy)
    chain.where.mockImplementation(() => {
      const subChain = { ...chain };
      subChain.orderBy = jest.fn().mockReturnValue(defaultResult);
      subChain.then = (resolve: any) => Promise.resolve(resolve(defaultResult));
      // allow array iteration if treated as result
      Object.assign(subChain, defaultResult);
      return subChain;
    });
    return chain;
  };

  beforeEach(async () => {
    const defaultTrial = [
      {
        id: 'mock-trial-uuid',
        lab_process_id: 'LAB-20260812-0001',
        customer_id: 'cust-uuid',
        weaver_id: 'weaver-uuid',
        quality_id: 'qual-uuid',
        color_id: 'color-uuid',
        status: 'PENDING',
      },
    ];

    const defaultSteps = [
      {
        id: 'step-1-uuid',
        sequence_no: 1,
        process_id: 'proc-uuid',
      },
    ];

    mockDb = {
      execute: jest.fn().mockResolvedValue([]),
      transaction: jest.fn(async (cb) => {
        const mockTx = {
          execute: jest.fn().mockImplementation((query) => {
            const str = query.queryChunks ? query.queryChunks.join('') : String(query);
            if (str.includes('lab_process_id_seq')) {
              return [{ code: 'LAB-20260812-0001' }];
            }
            return [];
          }),
          insert: jest.fn().mockReturnValue({
            values: jest.fn().mockImplementation((val) => ({
              returning: jest.fn().mockReturnValue([
                {
                  id: 'mock-trial-uuid',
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
                    target_color: 'Updated Red',
                    status: 'PENDING',
                  },
                ]),
              }),
            }),
          }),
          delete: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([]),
          }),
        };
        return cb(mockTx);
      }),
      select: jest.fn().mockImplementation(() => {
        const chain: any = {};
        chain.from = jest.fn().mockReturnValue(chain);
        chain.leftJoin = jest.fn().mockReturnValue(chain);
        chain.where = jest.fn().mockImplementation(() => {
          const res = [...defaultTrial];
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

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LabService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<LabService>(LabService);
  });

  it('should initialize lab sequence on module init', async () => {
    await service.onModuleInit();
    expect(mockDb.execute).toHaveBeenCalledTimes(1);
  });

  describe('createTrial', () => {
    it('should throw BadRequestException if density percent is invalid', async () => {
      await expect(
        service.createTrial(
          {
            customer_id: 'cust-uuid',
            weaver_id: 'weaver-uuid',
            quality_id: 'qual-uuid',
            color_id: 'color-uuid',
            target_color: 'Royal Blue',
            color_density_percent: '150',
          },
          'user-uuid'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException if active recipe already exists for Customer+Weaver+Quality+Color', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue([{ id: 'existing-recipe-id' }]),
        }),
      });

      await expect(
        service.createTrial(
          {
            customer_id: 'cust-uuid',
            weaver_id: 'weaver-uuid',
            quality_id: 'qual-uuid',
            color_id: 'color-uuid',
            target_color: 'Royal Blue',
            color_density_percent: '3.5',
          },
          'user-uuid'
        )
      ).rejects.toThrow(ConflictException);
    });

    it('should create lab trial without color_density_percent defaulting to 0.00 and write audit log', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue([]),
        }),
      });

      const result = await service.createTrial(
        {
          customer_id: 'cust-uuid',
          weaver_id: 'weaver-uuid',
          quality_id: 'qual-uuid',
          color_id: 'color-uuid',
          target_color: 'Royal Blue',
        },
        'user-uuid'
      );

      expect(result.lab_process_id).toMatch(/^LAB-\d{8}-0001$/);
      expect(result.status).toBe('PENDING');
      expect(result.color_density_percent).toBe('0.00');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_CREATED',
          entityType: 'lab_trials',
        })
      );
    });

    it('should create lab trial with initial process steps atomically', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue([]),
        }),
      });

      const result = await service.createTrial(
        {
          customer_id: 'cust-uuid',
          weaver_id: 'weaver-uuid',
          quality_id: 'qual-uuid',
          color_id: 'color-uuid',
          target_color: 'Navy Blue',
          steps: [
            { sequence_no: 1, process_id: 'proc-desizing-uuid', temperature_target: '80', dwell_time: '20' },
            { sequence_no: 2, process_id: 'proc-dyeing-uuid', temperature_target: '95', ramp_rate: '2.5', dwell_time: '45' },
          ],
        },
        'user-uuid'
      );

      expect(result.steps).toBeDefined();
      expect(result.steps.length).toBe(2);
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_CREATED',
          entityType: 'lab_trials',
        })
      );
    });
  });

  describe('updateTrial', () => {
    it('should throw BadRequestException if trial status is not PENDING or REJECTED', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([{ id: 'mock-trial-uuid', status: 'APPROVED' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockReturnValue([]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockReturnValue([]),
            }),
          }),
        });

      await expect(
        service.updateTrial('mock-trial-uuid', { target_color: 'New Red' }, 'user-uuid')
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow updating a REJECTED lab trial', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([{ id: 'mock-trial-uuid', status: 'REJECTED', target_color: 'Old Shade' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockReturnValue([]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockReturnValue([]),
            }),
          }),
        });

      const result = await service.updateTrial('mock-trial-uuid', { target_color: 'Corrected Shade' }, 'user-uuid');
      expect(result).toBeDefined();
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_UPDATED',
          entityType: 'lab_trials',
        })
      );
    });
  });

  describe('resubmitTrial', () => {
    it('should resubmit a REJECTED trial, change status to PENDING, and write audit log', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([{ id: 'mock-trial-uuid', status: 'REJECTED' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockReturnValue([]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockReturnValue([]),
            }),
          }),
        });

      const result = await service.resubmitTrial('mock-trial-uuid', 'user-uuid');
      expect(result).toBeDefined();
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_RESUBMITTED',
          entityType: 'lab_trials',
        })
      );
    });

    it('should throw BadRequestException if trying to resubmit a non-REJECTED trial', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([{ id: 'mock-trial-uuid', status: 'PENDING' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockReturnValue([]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockReturnValue([]),
            }),
          }),
        });

      await expect(
        service.resubmitTrial('mock-trial-uuid', 'user-uuid')
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('reorderSteps', () => {
    it('should reorder steps sequence atomically', async () => {
      mockDb.select
        // trial query in findOneTrial
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([{ id: 'mock-trial-uuid', status: 'PENDING' }]),
          }),
        })
        // steps query in findStepsForTrial
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockReturnValue([]),
              }),
            }),
          }),
        })
        // audit_logs query in findOneTrial
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockReturnValue([]),
            }),
          }),
        })
        // existing steps query in reorderSteps
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([
              { id: 'step-1-uuid', sequence_no: 1 },
              { id: 'step-2-uuid', sequence_no: 2 },
            ]),
          }),
        });

      const result = await service.reorderSteps(
        'mock-trial-uuid',
        ['step-2-uuid', 'step-1-uuid'],
        'user-uuid'
      );

      expect(result).toBeDefined();
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_STEPS_REORDERED',
          entityType: 'lab_trials',
        })
      );
    });
  });

  describe('addStep', () => {
    it('should insert step with lab_trial_id and write audit log', async () => {
      mockDb.select
        // trial query
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([{ id: 'mock-trial-uuid', status: 'PENDING' }]),
          }),
        })
        // steps query
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockReturnValue([]),
              }),
            }),
          }),
        })
        // audit_logs query in findOneTrial
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockReturnValue([]),
            }),
          }),
        })
        // process query
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([{ id: 'proc-uuid' }]),
          }),
        });

      const result = await service.addStep(
        'mock-trial-uuid',
        {
          sequence_no: 1,
          process_id: 'proc-uuid',
          temperature_target: '90.0',
          dwell_time: '30.0',
        },
        'user-uuid'
      );

      expect(result.lab_trial_id).toBe('mock-trial-uuid');
      expect(result.recipe_id).toBeNull();
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_STEP_ADDED',
          entityType: 'recipe_steps',
        })
      );
    });

    it('should support adding a step with multiple chemicals having distinct bases (%, ml/Kg, ml/ml)', async () => {
      mockDb.select
        // trial query
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([{ id: 'mock-trial-uuid', status: 'PENDING' }]),
          }),
        })
        // steps query
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockReturnValue([]),
              }),
            }),
          }),
        })
        // audit_logs query in findOneTrial
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockReturnValue([]),
            }),
          }),
        })
        // process query
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([{ id: 'proc-uuid' }]),
          }),
        });

      const result = await service.addStep(
        'mock-trial-uuid',
        {
          sequence_no: 1,
          process_id: 'proc-uuid',
          temperature_target: '90.0',
          chemicals: [
            { chemical_id: 'chem-uuid-1', dosage: '2.0', unit: '%' },
            { chemical_id: 'chem-uuid-2', dosage: '1.5', unit: 'ml/Kg' },
            { chemical_id: 'chem-uuid-3', dosage: '0.5', unit: 'ml/ml' },
          ],
        },
        'user-uuid'
      );

      expect(result.lab_trial_id).toBe('mock-trial-uuid');
      expect(result.chemicals).toHaveLength(3);
    });
  });

  describe('removeChemicalFromStep', () => {
    it('should remove a chemical and log audit event', async () => {
      mockDb.select
        // trial lookup in findOneTrial
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([{ id: 'mock-trial-uuid', status: 'PENDING' }]),
          }),
        })
        // steps in findStepsForTrial
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockReturnValue([]),
              }),
            }),
          }),
        })
        // audit logs in findOneTrial
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockReturnValue([]),
            }),
          }),
        });

      mockDb.transaction.mockImplementationOnce(async (cb: any) => {
        const tx = {
          delete: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockReturnValue([{ id: 'chem-uuid-1', recipe_step_id: 'step-1' }]),
            }),
          }),
        };
        return cb(tx);
      });

      const result = await service.removeChemicalFromStep('mock-trial-uuid', 'step-1', 'chem-uuid-1', 'user-uuid');
      expect(result.message).toBe('Chemical removed successfully');
    });
  });

  describe('duplicateTrial', () => {
    it('should duplicate a trial into a new PENDING trial with cloned steps and audit log', async () => {
      mockDb.select
        // trial lookup in findOneTrial
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([
              {
                id: 'source-trial-uuid',
                lab_process_id: 'LAB-20260812-0001',
                customer_id: 'cust-uuid',
                weaver_id: 'weaver-uuid',
                quality_id: 'qual-uuid',
                color_id: 'color-uuid',
                target_color: 'Navy Blue',
                color_density_percent: '3.00',
                status: 'PENDING',
              },
            ]),
          }),
        })
        // steps in findStepsForTrial (called inside findOneTrial)
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockReturnValue([
                  {
                    id: 'step-1-uuid',
                    sequence_no: 1,
                    process_id: 'proc-uuid-1',
                    temperature_target: '80.00',
                  },
                ]),
              }),
            }),
          }),
        })
        // chemicals in findStepsForTrial (called inside findOneTrial)
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue([
                {
                  id: 'chem-1',
                  recipe_step_id: 'step-1-uuid',
                  chemical_id: 'chem-uuid-1',
                  dosage: '4.000',
                  unit: 'g/L',
                },
              ]),
            }),
          }),
        })
        // audit_logs query in findOneTrial
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockReturnValue([]),
            }),
          }),
        })
        // steps in findStepsForTrial (called directly in duplicateTrial)
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockReturnValue([
                  {
                    id: 'step-1-uuid',
                    sequence_no: 1,
                    process_id: 'proc-uuid-1',
                    temperature_target: '80.00',
                  },
                ]),
              }),
            }),
          }),
        })
        // chemicals in findStepsForTrial (called directly in duplicateTrial)
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue([
                {
                  id: 'chem-1',
                  recipe_step_id: 'step-1-uuid',
                  chemical_id: 'chem-uuid-1',
                  dosage: '4.000',
                  unit: 'g/L',
                },
              ]),
            }),
          }),
        })
        // existing recipe check
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([]),
          }),
        });

      const result = await service.duplicateTrial('source-trial-uuid', { target_color: 'Navy Blue (New)' }, 'user-uuid');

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
});
