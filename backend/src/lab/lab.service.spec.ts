import { Test, TestingModule } from '@nestjs/testing';
import { LabService } from './lab.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { BadRequestException, ConflictException } from '@nestjs/common';

describe('LabService', () => {
  let service: LabService;
  let mockDb: any;
  let mockAuditService: any;

  beforeEach(async () => {
    const defaultTrial = [
      {
        id: 'mock-trial-uuid',
        lab_process_id: 'LAB-20260812-0001',
        customer_id: 'cust-uuid',
        weaver_id: 'weaver-uuid',
        quality_id: 'qual-uuid',
        color_id: 'color-uuid',
        target_color: 'Navy Blue',
        status: 'DRAFT',
      },
    ];

    const defaultSteps = [
      {
        id: 'step-1-uuid',
        lab_trial_id: 'mock-trial-uuid',
        sequence_no: 1,
        process_id: 'proc-uuid',
        temperature_target: '80.00',
        chemicals: [
          {
            id: 'chem-1',
            recipe_step_id: 'step-1-uuid',
            chemical_id: 'chem-uuid-1',
            dosage: '2.500',
            unit: '%',
          },
        ],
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
            if (str.includes('recipe_id_seq')) {
              return [{ code: 'REC-20260812-0001' }];
            }
            return [];
          }),
          insert: jest.fn().mockReturnValue({
            values: jest.fn().mockImplementation((val) => ({
              returning: jest.fn().mockReturnValue([
                {
                  id: val.recipe_id ? 'mock-recipe-uuid' : 'mock-trial-uuid',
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
    expect(mockDb.execute).toHaveBeenCalledTimes(3);
  });

  describe('createTrial (Matrix 1, 11, 14)', () => {
    it('1. LAB_ASSISTANT creates partial trial -> DRAFT, no Master Recipe created (Matrix 1, 14)', async () => {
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
          target_color: 'Royal Blue Draft',
        },
        'user-uuid',
        'LAB_ASSISTANT'
      );

      expect(result.lab_process_id).toMatch(/^LAB-\d{8}-0001$/);
      expect(result.status).toBe('DRAFT');
      expect((result as any).recipe).toBeUndefined();
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_CREATED',
          entityType: 'lab_trials',
        })
      );
    });

    it('11. MILL_MASTER creates complete trial with steps -> saved as DRAFT, no Master Recipe created, no auto-approval', async () => {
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
          target_color: 'Royal Blue Draft',
          steps: [
            {
              sequence_no: 1,
              process_id: 'proc-dyeing-uuid',
              temperature_target: '95',
              dwell_time: '45',
              chemicals: [{ chemical_id: 'chem-1', dosage: '2.0', unit: '%' }],
            },
          ],
        },
        'mill-master-uuid',
        'MILL_MASTER'
      );

      expect(result.status).toBe('DRAFT');
      expect(result.approved_by).toBeNull();
      expect(result.approved_at).toBeNull();
      expect((result as any).recipe).toBeUndefined();
      expect(result.steps).toBeDefined();
      expect(result.steps.length).toBe(1);
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_CREATED',
          entityType: 'lab_trials',
        })
      );
      expect(mockAuditService.logTx).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_APPROVED',
        })
      );
      expect(mockAuditService.logTx).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'RECIPE_CREATED',
        })
      );
    });

    it('MILL_MASTER Save as Draft preserves customer, weaver, quality, color, steps, parameters, and chemicals in DRAFT state', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue([]),
        }),
      });

      const trialDto = {
        customer_id: 'cust-uuid-1',
        weaver_id: 'weaver-uuid-1',
        quality_id: 'qual-uuid-1',
        color_id: 'color-uuid-1',
        target_color: 'Forest Green',
        color_density_percent: '4.50',
        steps: [
          {
            sequence_no: 1,
            process_id: 'proc-scouring-uuid',
            temperature_target: '60.00',
            ramp_rate: '2.00',
            dwell_time: '20.00',
            chemicals: [
              { chemical_id: 'chem-scour-1', dosage: '1.500', unit: 'g/L' },
            ],
          },
          {
            sequence_no: 2,
            process_id: 'proc-dyeing-uuid',
            temperature_target: '98.00',
            ramp_rate: '1.50',
            dwell_time: '60.00',
            chemicals: [
              { chemical_id: 'chem-dye-1', dosage: '2.800', unit: '%' },
              { chemical_id: 'chem-salt-1', dosage: '20.000', unit: 'g/L' },
            ],
          },
        ],
      };

      const result = await service.createTrial(trialDto, 'mill-master-uuid', 'MILL_MASTER');

      expect(result.status).toBe('DRAFT');
      expect(result.approved_by).toBeNull();
      expect(result.approved_at).toBeNull();
      expect(result.customer_id).toBe('cust-uuid-1');
      expect(result.weaver_id).toBe('weaver-uuid-1');
      expect(result.quality_id).toBe('qual-uuid-1');
      expect(result.color_id).toBe('color-uuid-1');
      expect(result.target_color).toBe('Forest Green');
      expect(result.color_density_percent).toBe('4.50');
      expect(result.steps).toHaveLength(2);
      expect((result as any).recipe).toBeUndefined();
    });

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
          'user-uuid',
          'LAB_ASSISTANT'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('Combination A: Customer + Weaver + Fabric Quality creates successfully', async () => {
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
          target_color: 'Combo A Shade',
        },
        'user-uuid',
        'LAB_ASSISTANT'
      );

      expect(result.customer_id).toBe('cust-uuid');
      expect(result.weaver_id).toBe('weaver-uuid');
      expect(result.quality_id).toBe('qual-uuid');
      expect(result.status).toBe('DRAFT');
    });

    it('Combination B: Customer + Fabric Quality (Weaver = null) creates successfully', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue([]),
        }),
      });

      const result = await service.createTrial(
        {
          customer_id: 'cust-uuid',
          quality_id: 'qual-uuid',
          color_id: 'color-uuid',
          target_color: 'Combo B Shade',
        },
        'user-uuid',
        'LAB_ASSISTANT'
      );

      expect(result.customer_id).toBe('cust-uuid');
      expect(result.weaver_id).toBeNull();
      expect(result.quality_id).toBe('qual-uuid');
    });

    it('Combination C: Weaver + Fabric Quality (Customer = null) creates successfully', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue([]),
        }),
      });

      const result = await service.createTrial(
        {
          weaver_id: 'weaver-uuid',
          quality_id: 'qual-uuid',
          color_id: 'color-uuid',
          target_color: 'Combo C Shade',
        },
        'user-uuid',
        'LAB_ASSISTANT'
      );

      expect(result.customer_id).toBeNull();
      expect(result.weaver_id).toBe('weaver-uuid');
      expect(result.quality_id).toBe('qual-uuid');
    });

    it('Combination D: Fabric Quality only (Customer = null, Weaver = null) creates successfully', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue([]),
        }),
      });

      const result = await service.createTrial(
        {
          quality_id: 'qual-uuid',
          color_id: 'color-uuid',
          target_color: 'Combo D Shade',
        },
        'user-uuid',
        'LAB_ASSISTANT'
      );

      expect(result.customer_id).toBeNull();
      expect(result.weaver_id).toBeNull();
      expect(result.quality_id).toBe('qual-uuid');
    });

    it('Combination E: Missing Fabric Quality is rejected with BadRequestException', async () => {
      await expect(
        service.createTrial(
          {
            customer_id: 'cust-uuid',
            weaver_id: 'weaver-uuid',
            target_color: 'No Quality Shade',
          } as any,
          'user-uuid',
          'LAB_ASSISTANT'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException if active recipe already exists for Customer+Weaver+Quality+Color', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue([{ id: 'existing-recipe-id', status: 'ACTIVE' }]),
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
          'user-uuid',
          'LAB_ASSISTANT'
        )
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('updateTrial (Matrix 2, 5, 8, 9)', () => {
    it('2. LAB_ASSISTANT edits DRAFT -> remains DRAFT (Matrix 2)', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([{ id: 'mock-trial-uuid', status: 'DRAFT', target_color: 'Old Shade' }]),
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

      mockDb.transaction.mockImplementationOnce(async (cb: any) => {
        const tx = {
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                returning: jest.fn().mockReturnValue([
                  { id: 'mock-trial-uuid', status: 'DRAFT', target_color: 'Updated Draft Shade' },
                ]),
              }),
            }),
          }),
        };
        return cb(tx);
      });

      const result = await service.updateTrial(
        'mock-trial-uuid',
        { target_color: 'Updated Draft Shade' },
        'user-uuid',
        'LAB_ASSISTANT'
      );

      expect(result.status).toBe('DRAFT');
      expect(result.target_color).toBe('Updated Draft Shade');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_UPDATED',
          entityType: 'lab_trials',
        })
      );
    });

    it('5. LAB_ASSISTANT attempts to edit PENDING trial -> rejected by backend (Matrix 5)', async () => {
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
        service.updateTrial('mock-trial-uuid', { target_color: 'New Red' }, 'user-uuid', 'LAB_ASSISTANT')
      ).rejects.toThrow(BadRequestException);
    });

    it('8 & 9. LAB_ASSISTANT edits REJECTED trial -> remains REJECTED, does NOT auto-resubmit (Matrix 8, 9)', async () => {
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

      mockDb.transaction.mockImplementationOnce(async (cb: any) => {
        const tx = {
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                returning: jest.fn().mockReturnValue([
                  { id: 'mock-trial-uuid', status: 'REJECTED', target_color: 'Corrected Shade' },
                ]),
              }),
            }),
          }),
        };
        return cb(tx);
      });

      const result = await service.updateTrial(
        'mock-trial-uuid',
        { target_color: 'Corrected Shade' },
        'user-uuid',
        'LAB_ASSISTANT'
      );

      expect(result.status).toBe('REJECTED');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_UPDATED',
          entityType: 'lab_trials',
        })
      );
    });
  });

  describe('submitForApproval (Matrix 3, 4, 10)', () => {
    it('3. LAB_ASSISTANT sends incomplete DRAFT -> validation failure, remains DRAFT (Matrix 3)', async () => {
      // Incomplete trial missing customer_id and steps
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([
              {
                id: 'mock-trial-uuid',
                customer_id: null,
                weaver_id: 'weaver-uuid',
                quality_id: 'qual-uuid',
                color_id: 'color-uuid',
                target_color: 'Untitled Draft',
                status: 'DRAFT',
              },
            ]),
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
        service.submitForApproval('mock-trial-uuid', 'user-uuid')
      ).rejects.toThrow(BadRequestException);
    });

    it('4. LAB_ASSISTANT sends complete DRAFT -> transitions to PENDING (Matrix 4)', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([
              {
                id: 'mock-trial-uuid',
                customer_id: 'cust-uuid',
                weaver_id: 'weaver-uuid',
                quality_id: 'qual-uuid',
                color_id: 'color-uuid',
                target_color: 'Sky Blue Shade',
                status: 'DRAFT',
              },
            ]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockReturnValue([
                  { id: 'step-1', process_id: 'proc-1', sequence_no: 1 },
                ]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue([
                { id: 'chem-1', recipe_step_id: 'step-1', chemical_id: 'c-1', dosage: '1.5', unit: '%' },
              ]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue([
                { id: 'col-1', recipe_step_id: 'step-1', color_id: 'color-1', dosage: '2.5', unit: 'g/L' },
              ]),
            }),
          }),
        });

      mockDb.transaction.mockImplementationOnce(async (cb: any) => {
        const tx = {
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                returning: jest.fn().mockReturnValue([
                  { id: 'mock-trial-uuid', status: 'PENDING' },
                ]),
              }),
            }),
          }),
        };
        return cb(tx);
      });

      const result = await service.submitForApproval('mock-trial-uuid', 'user-uuid');
      expect(result.status).toBe('PENDING');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_SUBMITTED_FOR_APPROVAL',
          entityType: 'lab_trials',
          entityId: 'mock-trial-uuid',
        })
      );
    });

    it('10. LAB_ASSISTANT explicitly resubmits REJECTED trial -> PENDING (Matrix 10)', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([
              {
                id: 'mock-trial-uuid',
                customer_id: 'cust-uuid',
                weaver_id: 'weaver-uuid',
                quality_id: 'qual-uuid',
                color_id: 'color-uuid',
                target_color: 'Corrected Shade',
                status: 'REJECTED',
              },
            ]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockReturnValue([
                  { id: 'step-1', process_id: 'proc-1', sequence_no: 1 },
                ]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue([]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue([]),
            }),
          }),
        });

      mockDb.transaction.mockImplementationOnce(async (cb: any) => {
        const tx = {
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                returning: jest.fn().mockReturnValue([
                  { id: 'mock-trial-uuid', status: 'PENDING' },
                ]),
              }),
            }),
          }),
        };
        return cb(tx);
      });

      const result = await service.resubmitTrial('mock-trial-uuid', 'user-uuid');
      expect(result.status).toBe('PENDING');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LAB_TRIAL_RESUBMITTED',
          entityType: 'lab_trials',
          entityId: 'mock-trial-uuid',
        })
      );
    });
  });

  describe('step operations freeze on PENDING (Matrix 5)', () => {
    it('should throw BadRequestException when adding step to a PENDING trial', async () => {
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
        service.addStep(
          'mock-trial-uuid',
          { sequence_no: 1, process_id: 'proc-1' },
          'user-uuid',
          'LAB_ASSISTANT'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when updating step on a PENDING trial', async () => {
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
        service.updateStep(
          'mock-trial-uuid',
          'step-1',
          { sequence_no: 2 },
          'user-uuid',
          'LAB_ASSISTANT'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when reordering steps on a PENDING trial', async () => {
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
        service.reorderSteps('mock-trial-uuid', ['step-1'], 'user-uuid', 'LAB_ASSISTANT')
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('duplicateTrial', () => {
    it('should duplicate trial into DRAFT status', async () => {
      mockDb.select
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
                status: 'DRAFT',
              },
            ]),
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
            where: jest.fn().mockReturnValue([]),
          }),
        });

      mockDb.transaction.mockImplementationOnce(async (cb: any) => {
        const tx = {
          execute: jest.fn().mockResolvedValue([{ code: 'LAB-20260812-0002' }]),
          insert: jest.fn().mockReturnValue({
            values: jest.fn().mockImplementation((val) => ({
              returning: jest.fn().mockReturnValue([
                { id: 'new-dup-trial-id', ...val },
              ]),
            })),
          }),
        };
        return cb(tx);
      });

      const result = await service.duplicateTrial(
        'source-trial-uuid',
        { target_color: 'Navy Blue (Copy)' },
        'user-uuid'
      );

      expect(result.status).toBe('DRAFT');
    });
  });

  describe('GSM & GLM support', () => {
    it('persists optional GSM and GLM in basic trial details and process steps independently', async () => {
      let insertedTrialPayload: any = null;
      let insertedStepPayload: any = null;

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue([]),
        }),
      });

      mockDb.transaction.mockImplementationOnce(async (cb: any) => {
        const tx = {
          execute: jest.fn().mockResolvedValue([{ code: 'LAB-20260812-0005' }]),
          insert: jest.fn().mockImplementation((table) => ({
            values: jest.fn().mockImplementation((val) => {
              if (val.lab_process_id) {
                insertedTrialPayload = val;
                return {
                  returning: jest.fn().mockReturnValue([{ id: 'new-trial-id', ...val }]),
                };
              }
              insertedStepPayload = val;
              return {
                returning: jest.fn().mockReturnValue([{ id: 'new-step-id', ...val }]),
              };
            }),
          })),
        };
        return cb(tx);
      });

      const result = await service.createTrial(
        {
          customer_id: 'cust-uuid',
          quality_id: 'qual-uuid',
          target_color: 'Forest Green',
          gsm: '220.50',
          glm: '340.00',
          steps: [
            {
              sequence_no: 1,
              process_id: 'proc-uuid',
              gsm: '215.00',
              glm: '330.00',
            },
          ],
        },
        'user-uuid',
        'LAB_ASSISTANT'
      );

      expect(insertedTrialPayload.gsm).toBe('220.50');
      expect(insertedTrialPayload.glm).toBe('340.00');
      expect(insertedStepPayload.gsm).toBe('215.00');
      expect(insertedStepPayload.glm).toBe('330.00');
      expect(result.gsm).toBe('220.50');
      expect(result.glm).toBe('340.00');
      expect(result.steps[0].gsm).toBe('215.00');
      expect(result.steps[0].glm).toBe('330.00');
    });

    it('updates trial GSM and GLM without overwriting step values', async () => {
      let updatedTrialPayload: any = null;

      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue([
              {
                id: 'mock-trial-uuid',
                status: 'DRAFT',
                gsm: '200.00',
                glm: '300.00',
              },
            ]),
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

      mockDb.transaction.mockImplementationOnce(async (cb: any) => {
        const tx = {
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockImplementation((val) => {
              updatedTrialPayload = val;
              return {
                where: jest.fn().mockReturnValue({
                  returning: jest.fn().mockReturnValue([
                    { id: 'mock-trial-uuid', ...val },
                  ]),
                }),
              };
            }),
          }),
        };
        return cb(tx);
      });

      const updated = await service.updateTrial(
        'mock-trial-uuid',
        { gsm: '250.00', glm: '380.00' },
        'user-uuid'
      );

      expect(updatedTrialPayload.gsm).toBe('250.00');
      expect(updatedTrialPayload.glm).toBe('380.00');
      expect(updated.gsm).toBe('250.00');
      expect(updated.glm).toBe('380.00');
    });
  });
});
