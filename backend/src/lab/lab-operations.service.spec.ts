import { Test, TestingModule } from '@nestjs/testing';
import { LabOperationsService } from './lab-operations.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('LabOperationsService', () => {
  let service: LabOperationsService;
  let mockDb: any;

  beforeEach(async () => {
    mockDb = {
      select: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      transaction: jest.fn(async (cb) => cb(mockDb)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LabOperationsService,
        {
          provide: DRIZZLE,
          useValue: mockDb,
        },
      ],
    }).compile();

    service = module.get<LabOperationsService>(LabOperationsService);
  });

  describe('validateTrialEditable', () => {
    it('should throw NotFoundException if trial does not exist', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([]),
        }),
      });

      await expect(
        service.createTrialProcess('trial-1', { process_id: 'proc-1' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if trial is PENDING or APPROVED', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'PENDING' }]),
        }),
      });

      await expect(
        service.createTrialProcess('trial-1', { process_id: 'proc-1' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('createTrialProcess', () => {
    it('should create a new main process with sequence 100 if none exist', async () => {
      // 1. validateTrialEditable
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
        }),
      });
      // 2. processMaster check
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([
            { id: 'proc-1', process_name: 'Scouring', process_code: 'PRC-001', required_machine_class: 'JET' },
          ]),
        }),
      });
      // 3. inside tx: select existing
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockReturnValueOnce({
            orderBy: jest.fn().mockResolvedValueOnce([]),
          }),
        }),
      });
      // 4. insert
      mockDb.insert.mockReturnValueOnce({
        values: jest.fn().mockReturnValueOnce({
          returning: jest.fn().mockResolvedValueOnce([
            { id: 'tp-1', trial_id: 'trial-1', process_id: 'proc-1', sequence_no: 999999, notes: null },
          ]),
        }),
      });
      // 5. update sequence_no
      mockDb.update.mockReturnValueOnce({
        set: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([]),
        }),
      });

      const result = await service.createTrialProcess('trial-1', { process_id: 'proc-1' });
      expect(result.id).toBe('tp-1');
      expect(result.sequence_no).toBe(100);
      expect(result.process_name).toBe('Scouring');
    });
  });

  describe('createInstruction validation', () => {
    it('should reject invalid instruction_type', async () => {
      // validateTrialEditable
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
        }),
      });
      // validateTrialProcessOwnership
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'proc-1', trial_id: 'trial-1' }]),
        }),
      });
      // validateOperationOwnership
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'op-1', trial_process_id: 'proc-1' }]),
        }),
      });

      await expect(
        service.createInstruction('trial-1', 'proc-1', 'op-1', {
          instruction_type: 'INVALID_TYPE',
          params: {},
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject ADD_CHEMICAL if chemical_id is missing', async () => {
      // validateTrialEditable
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
        }),
      });
      // validateTrialProcessOwnership
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'proc-1', trial_id: 'trial-1' }]),
        }),
      });
      // validateOperationOwnership
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'op-1', trial_process_id: 'proc-1' }]),
        }),
      });

      await expect(
        service.createInstruction('trial-1', 'proc-1', 'op-1', {
          instruction_type: 'ADD_CHEMICAL',
          params: { dosage: '2.5', unit: 'g/L' },
        }),
      ).rejects.toThrow('chemical_id is required');
    });

    it('should reject ADD_CHEMICAL if dosage parameter is missing', async () => {
      // validateTrialEditable
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
        }),
      });
      // validateTrialProcessOwnership
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'proc-1', trial_id: 'trial-1' }]),
        }),
      });
      // validateOperationOwnership
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'op-1', trial_process_id: 'proc-1' }]),
        }),
      });

      await expect(
        service.createInstruction('trial-1', 'proc-1', 'op-1', {
          instruction_type: 'ADD_CHEMICAL',
          chemical_id: 'chem-1',
          params: { unit: 'g/L' },
        }),
      ).rejects.toThrow('Parameter "dosage" is required');
    });

    it('should accept DRAIN with no params', async () => {
      // validateTrialEditable
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
        }),
      });
      // validateTrialProcessOwnership
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'proc-1', trial_id: 'trial-1' }]),
        }),
      });
      // validateOperationOwnership
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'op-1', trial_process_id: 'proc-1' }]),
        }),
      });
      // inside tx: select existing
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockReturnValueOnce({
            orderBy: jest.fn().mockResolvedValueOnce([]),
          }),
        }),
      });
      // insert
      mockDb.insert.mockReturnValueOnce({
        values: jest.fn().mockReturnValueOnce({
          returning: jest.fn().mockResolvedValueOnce([
            { id: 'inst-drain', operation_id: 'op-1', instruction_type: 'DRAIN', sequence_no: 999999, params: {}, notes: 'Drain bath' },
          ]),
        }),
      });
      // update sequence_no
      mockDb.update.mockReturnValueOnce({
        set: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([]),
        }),
      });

      const result = await service.createInstruction('trial-1', 'proc-1', 'op-1', {
        instruction_type: 'DRAIN',
        notes: 'Drain bath',
      });
      expect(result.instruction_type).toBe('DRAIN');
      expect(result.sequence_no).toBe(100);
      expect(result.notes).toBe('Drain bath');
    });

    it('should create HOT_WASH instruction with optional temperature and duration omitted', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'proc-1', trial_id: 'trial-1' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'op-1', trial_process_id: 'proc-1' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockReturnValueOnce({
              orderBy: jest.fn().mockResolvedValueOnce([]),
            }),
          }),
        });

      mockDb.insert.mockReturnValueOnce({
        values: jest.fn().mockReturnValueOnce({
          returning: jest.fn().mockResolvedValueOnce([
            { id: 'inst-hw', operation_id: 'op-1', instruction_type: 'HOT_WASH', sequence_no: 999999, params: {} },
          ]),
        }),
      });
      mockDb.update.mockReturnValueOnce({
        set: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([]),
        }),
      });

      const result = await service.createInstruction('trial-1', 'proc-1', 'op-1', {
        instruction_type: 'HOT_WASH',
        params: {},
      });
      expect(result.instruction_type).toBe('HOT_WASH');
    });

    it('should create PH_CHECK instruction with min_ph and optional max_ph', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'proc-1', trial_id: 'trial-1' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'op-1', trial_process_id: 'proc-1' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockReturnValueOnce({
              orderBy: jest.fn().mockResolvedValueOnce([]),
            }),
          }),
        });

      mockDb.insert.mockReturnValueOnce({
        values: jest.fn().mockReturnValueOnce({
          returning: jest.fn().mockResolvedValueOnce([
            { id: 'inst-ph', operation_id: 'op-1', instruction_type: 'PH_CHECK', sequence_no: 999999, params: { min_ph: '4.5', max_ph: '5.0' } },
          ]),
        }),
      });
      mockDb.update.mockReturnValueOnce({
        set: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([]),
        }),
      });

      const result = await service.createInstruction('trial-1', 'proc-1', 'op-1', {
        instruction_type: 'PH_CHECK',
        params: { min_ph: '4.5', max_ph: '5.0' },
      });
      expect(result.instruction_type).toBe('PH_CHECK');
    });

    it('should fail PH_CHECK if min_ph is missing', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'proc-1', trial_id: 'trial-1' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'op-1', trial_process_id: 'proc-1' }]),
          }),
        });

      await expect(
        service.createInstruction('trial-1', 'proc-1', 'op-1', {
          instruction_type: 'PH_CHECK',
          params: { max_ph: '5.0' },
        }),
      ).rejects.toThrow('Parameter "min_ph" is required for instruction type "PH_CHECK"');
    });

    it('should create TEMPERATURE_RAMP without start_temp and with optional duration', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'proc-1', trial_id: 'trial-1' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'op-1', trial_process_id: 'proc-1' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockReturnValueOnce({
              orderBy: jest.fn().mockResolvedValueOnce([]),
            }),
          }),
        });

      mockDb.insert.mockReturnValueOnce({
        values: jest.fn().mockReturnValueOnce({
          returning: jest.fn().mockResolvedValueOnce([
            {
              id: 'inst-ramp',
              operation_id: 'op-1',
              instruction_type: 'TEMPERATURE_RAMP',
              sequence_no: 999999,
              params: { end_temp: '95', rise_rate: '2.0', rate_unit: '°C/min', duration: '30', time_unit: 'min' },
            },
          ]),
        }),
      });
      mockDb.update.mockReturnValueOnce({
        set: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([]),
        }),
      });

      const result = await service.createInstruction('trial-1', 'proc-1', 'op-1', {
        instruction_type: 'TEMPERATURE_RAMP',
        params: { end_temp: '95', rise_rate: '2.0', rate_unit: '°C/min', duration: '30', time_unit: 'min' },
      });
      expect(result.instruction_type).toBe('TEMPERATURE_RAMP');
    });

    it('should create TEMPERATURE with optional duration and time_unit', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'proc-1', trial_id: 'trial-1' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([{ id: 'op-1', trial_process_id: 'proc-1' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockReturnValueOnce({
              orderBy: jest.fn().mockResolvedValueOnce([]),
            }),
          }),
        });

      mockDb.insert.mockReturnValueOnce({
        values: jest.fn().mockReturnValueOnce({
          returning: jest.fn().mockResolvedValueOnce([
            {
              id: 'inst-temp',
              operation_id: 'op-1',
              instruction_type: 'TEMPERATURE',
              sequence_no: 999999,
              params: { value: '60', unit: '°C', duration: '20', time_unit: 'min' },
            },
          ]),
        }),
      });
      mockDb.update.mockReturnValueOnce({
        set: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([]),
        }),
      });

      const result = await service.createInstruction('trial-1', 'proc-1', 'op-1', {
        instruction_type: 'TEMPERATURE',
        params: { value: '60', unit: '°C', duration: '20', time_unit: 'min' },
      });
      expect(result.instruction_type).toBe('TEMPERATURE');
    });
  });

  describe('reorderTrialProcesses', () => {
    it('should throw BadRequestException on count mismatch', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
        }),
      });
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'p-1' }, { id: 'p-2' }]),
        }),
      });

      await expect(
        service.reorderTrialProcesses('trial-1', ['p-1']),
      ).rejects.toThrow('Mismatched process count');
    });
  });
});
