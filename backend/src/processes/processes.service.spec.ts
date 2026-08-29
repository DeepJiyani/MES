import { Test, TestingModule } from '@nestjs/testing';
import { ProcesssService } from './processes.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { NotFoundException } from '@nestjs/common';

describe('ProcesssService', () => {
  let service: ProcesssService;
  let mockDb: any;
  let mockAuditService: any;

  beforeEach(async () => {
    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(true),
    };

    mockDb = {
      execute: jest.fn().mockResolvedValue([{ code: 'PRC-000001' }]),
      select: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
      transaction: jest.fn(async (cb) => cb(mockDb)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProcesssService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<ProcesssService>(ProcesssService);
  });

  describe('getParameterCatalog', () => {
    it('should return the comprehensive process catalog', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const catalog = await service.getParameterCatalog();
      expect(catalog).toBeDefined();
      expect(catalog.length).toBe(20);
      expect(catalog.some((p) => p.id === 'TEMP_TARGET')).toBe(true);
      expect(catalog.some((p) => p.id === 'RAMP_RATE')).toBe(true);
      expect(catalog.some((p) => p.id === 'DWELL_TIME')).toBe(true);
      expect(catalog.some((p) => p.id === 'LIQUOR_RATIO')).toBe(true);
      expect(catalog.some((p) => p.id === 'PH_LEVEL')).toBe(true);
      expect(catalog.some((p) => p.id === 'NOZZLE_PRESSURE')).toBe(true);
      expect(catalog.some((p) => p.id === 'OVERFEED_PCT')).toBe(true);
      expect(catalog.some((p) => p.id === 'TARGET_GSM')).toBe(true);
    });

    it('should provide full metadata for each parameter', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const catalog = await service.getParameterCatalog();
      const tempParam = catalog.find((p) => p.id === 'TEMP_TARGET');
      expect(tempParam).toBeDefined();
      expect(tempParam?.unit).toBe('°C');
      expect(tempParam?.dataType).toBe('DECIMAL');
      expect(tempParam?.category).toBe('THERMAL');
    });
  });

  describe('create', () => {
    it('should create process with applicable_parameters array', async () => {
      const mockResult = {
        id: 'p1',
        process_code: 'PRC-000001',
        process_name: 'Jet Dyeing',
        required_machine_class: 'JET_DYEING',
        applicable_parameters: ['TEMP_TARGET', 'RAMP_RATE', 'DWELL_TIME', 'LIQUOR_RATIO', 'PH_LEVEL'],
      };

      const valuesMock = jest.fn().mockReturnValue({
        returning: jest.fn().mockResolvedValue([mockResult]),
      });
      mockDb.insert.mockReturnValue({ values: valuesMock });

      const result = await service.create(
        {
          process_name: 'Jet Dyeing',
          required_machine_class: 'JET_DYEING',
          applicable_parameters: ['TEMP_TARGET', 'RAMP_RATE', 'DWELL_TIME', 'LIQUOR_RATIO', 'PH_LEVEL'],
        },
        'user-1'
      );

      expect(result).toEqual(mockResult);
      expect(valuesMock).toHaveBeenCalledWith(
        expect.objectContaining({
          process_code: 'PRC-000001',
          applicable_parameters: ['TEMP_TARGET', 'RAMP_RATE', 'DWELL_TIME', 'LIQUOR_RATIO', 'PH_LEVEL'],
        })
      );
      expect(mockAuditService.logTx).toHaveBeenCalled();
    });

    it('should default applicable_parameters to empty array when omitted', async () => {
      const mockResult = {
        id: 'p2',
        process_code: 'PRC-000002',
        process_name: 'Basic Washing',
        required_machine_class: 'DRYER',
        applicable_parameters: [],
      };

      const valuesMock = jest.fn().mockReturnValue({
        returning: jest.fn().mockResolvedValue([mockResult]),
      });
      mockDb.insert.mockReturnValue({ values: valuesMock });

      const result = await service.create(
        {
          process_name: 'Basic Washing',
          required_machine_class: 'DRYER',
        },
        'user-1'
      );

      expect(result.applicable_parameters).toEqual([]);
      expect(valuesMock).toHaveBeenCalledWith(
        expect.objectContaining({
          applicable_parameters: [],
        })
      );
    });
  });

  describe('update', () => {
    it('should update applicable_parameters on existing process', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([
            { id: 'p1', process_name: 'Jet Dyeing', applicable_parameters: ['TEMP_TARGET'] },
          ]),
        }),
      });

      const updatedResult = {
        id: 'p1',
        process_name: 'Jet Dyeing',
        applicable_parameters: ['TEMP_TARGET', 'RAMP_RATE', 'NOZZLE_PRESSURE'],
      };

      const setMock = jest.fn().mockReturnValue({
        where: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([updatedResult]),
        }),
      });
      mockDb.update.mockReturnValue({ set: setMock });

      const result = await service.update(
        'p1',
        {
          applicable_parameters: ['TEMP_TARGET', 'RAMP_RATE', 'NOZZLE_PRESSURE'],
        },
        'user-1'
      );

      expect(result.applicable_parameters).toEqual(['TEMP_TARGET', 'RAMP_RATE', 'NOZZLE_PRESSURE']);
      expect(setMock).toHaveBeenCalledWith(
        expect.objectContaining({
          applicable_parameters: ['TEMP_TARGET', 'RAMP_RATE', 'NOZZLE_PRESSURE'],
        })
      );
    });

    it('should throw NotFoundException if process does not exist', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      await expect(
        service.update('invalid-id', { process_name: 'New Name' }, 'user-1')
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('createParameter', () => {
    it('should create a custom technical parameter', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]), // no existing
        }),
      });

      const mockParam = {
        id: 'LIQUOR_RATIO',
        name: 'Liquor Ratio',
        unit: 'g/ml',
        data_type: 'DECIMAL',
        category: 'MECHANICAL',
        description: '',
        is_custom: true,
      };

      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([mockParam]),
        }),
      });

      const result = await service.createParameter(
        { name: 'Liquor Ratio', unit: 'g/ml' },
        'user-1'
      );

      expect(result.id).toBe('LIQUOR_RATIO');
      expect(result.name).toBe('Liquor Ratio');
      expect(result.unit).toBe('g/ml');
    });

    it('should throw BadRequestException if name or unit is empty', async () => {
      await expect(service.createParameter({ name: '', unit: 'g/ml' })).rejects.toThrow();
      await expect(service.createParameter({ name: 'Speed', unit: '' })).rejects.toThrow();
    });

    it('should throw ConflictException if parameter name already exists', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'LIQUOR_RATIO', name: 'Liquor Ratio' }]),
        }),
      });

      await expect(
        service.createParameter({ name: 'Liquor Ratio', unit: 'g/ml' })
      ).rejects.toThrow();
    });
  });
});
