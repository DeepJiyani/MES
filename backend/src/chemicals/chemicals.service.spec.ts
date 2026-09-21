import { Test, TestingModule } from '@nestjs/testing';
import { ChemicalsService } from './chemicals.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { CreateChemicalDto } from './dto/create-chemical.dto';
import { validate } from 'class-validator';

describe('ChemicalsService & DTO Validation', () => {
  let service: ChemicalsService;
  let mockDb: any;
  let mockAudit: any;

  beforeEach(async () => {
    mockDb = {
      select: jest.fn(),
      transaction: jest.fn(async (cb) => cb(mockDb)),
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([
            { id: 'chem-1', chemical_code: 'CHM-000001', chemical_name: 'Acetic Acid', unit: 'kg', color_tag: 'Clear', color_code: '#FFFFFF', is_active: true },
          ]),
        }),
      }),
      update: jest.fn().mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([
              { id: 'chem-1', chemical_code: 'CHM-000001', chemical_name: 'Acetic Acid', unit: 'kg', color_tag: 'Clear', color_code: '#FFFFFF', is_active: true },
            ]),
          }),
        }),
      }),
      execute: jest.fn().mockResolvedValue([{ code: 'CHM-000001' }]),
    };

    mockAudit = {
      logTx: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChemicalsService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<ChemicalsService>(ChemicalsService);
  });

  describe('CreateChemicalDto validation', () => {
    it('should validate valid #RRGGBB hex color codes', async () => {
      const dto = new CreateChemicalDto();
      dto.chemical_name = 'Reactive Blue';
      dto.unit = 'kg';
      dto.color_tag = 'Blue';
      dto.color_code = '#0000FF';

      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it('should allow optional/empty color_code and color_tag', async () => {
      const dto = new CreateChemicalDto();
      dto.chemical_name = 'Soda Ash';
      dto.unit = 'kg';

      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it('should allow optional status (ACTIVE, DEACTIVATED, INACTIVE)', async () => {
      const dto = new CreateChemicalDto();
      dto.chemical_name = 'Soda Ash';
      dto.status = 'ACTIVE';

      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it('should reject invalid status in CreateChemicalDto', async () => {
      const dto = new CreateChemicalDto();
      dto.chemical_name = 'Soda Ash';
      dto.status = 'UNKNOWN_STATUS';

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].constraints).toHaveProperty('isIn');
    });

    it('should reject invalid hex color codes', async () => {
      const invalidCodes = ['FF0000', '#FFF', '#GGGGGG', 'red', '1234567', '#12345'];
      for (const code of invalidCodes) {
        const dto = new CreateChemicalDto();
        dto.chemical_name = 'Test Chemical';
        dto.unit = 'kg';
        dto.color_code = code;

        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
        expect(errors[0].constraints).toHaveProperty('matches');
      }
    });
  });

  describe('ChemicalsService.create', () => {
    it('should create chemical with color_tag and color_code', async () => {
      const dto: CreateChemicalDto = {
        chemical_name: 'Reactive Red 120',
        unit: 'kg',
        color_tag: 'Red',
        color_code: '#E53935',
      };

      const result = await service.create(dto, 'user-1');
      expect(result).toBeDefined();
      expect(mockDb.insert).toHaveBeenCalled();
      expect(mockAudit.logTx).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
        action: 'CREATE_CHEMICAL',
        entityId: 'chem-1',
      }));
    });
  });

  describe('ChemicalsService.findAllUnits & createUnit', () => {
    it('should return default units if db query returns empty', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const units = await service.findAllUnits();
      expect(units.length).toBeGreaterThanOrEqual(8);
      const names = units.map((u: any) => u.unit_name);
      expect(names).toContain('%');
      expect(names).toContain('ml/Kg');
      expect(names).toContain('g/L');
    });

    it('should successfully create a new custom chemical unit', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([
            { id: 'unit-1', unit_name: 'ppm', description: 'Parts per million', is_active: true },
          ]),
        }),
      });

      const result = await service.createUnit('ppm', 'Parts per million', 'user-1');
      expect(result).toBeDefined();
      expect(result.unit_name).toBe('ppm');
      expect(mockAudit.logTx).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
        action: 'CREATE_CHEMICAL_UNIT',
      }));
    });

    it('should throw ConflictException on duplicate unit name', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'existing-1', unit_name: 'ppm' }]),
        }),
      });

      await expect(service.createUnit('ppm')).rejects.toThrow('already exists');
    });

    it('should throw BadRequestException on empty unit name', async () => {
      await expect(service.createUnit('')).rejects.toThrow('cannot be empty');
      await expect(service.createUnit('   ')).rejects.toThrow('cannot be empty');
    });
  });
});

