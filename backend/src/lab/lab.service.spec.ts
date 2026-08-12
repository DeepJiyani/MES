import { Test, TestingModule } from '@nestjs/testing';
import { LabService } from './lab.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';

describe('LabService', () => {
  let service: LabService;
  let mockDb: any;
  let mockAuditService: any;

  beforeEach(async () => {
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

    it('should create lab trial in transaction and write audit log', async () => {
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
          color_density_percent: '3.5',
        },
        'user-uuid'
      );

      expect(result.lab_process_id).toBe('LAB-20260812-0001');
      expect(result.status).toBe('PENDING');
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
    it('should throw BadRequestException if trial status is not PENDING', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue([{ id: 'mock-trial-uuid', status: 'APPROVED' }]),
        }),
      });

      await expect(
        service.updateTrial('mock-trial-uuid', { target_color: 'New Red' }, 'user-uuid')
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('addStep', () => {
    it('should insert step with lab_trial_id and write audit log', async () => {
      // Mock trial find
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue([{ id: 'mock-trial-uuid', status: 'PENDING' }]),
        }),
      });

      // Mock steps query inside findOneTrial
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue([]),
        }),
      });

      // Mock process find
      mockDb.select.mockReturnValueOnce({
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
  });
});
