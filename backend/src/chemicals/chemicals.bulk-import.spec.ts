import { Test, TestingModule } from '@nestjs/testing';
import { ChemicalsService } from './chemicals.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { BulkImportChemicalsDto } from './dto/bulk-import-chemical.dto';

describe('ChemicalsService - Bulk Import from Excel', () => {
  let service: ChemicalsService;
  let mockDb: any;
  let mockAuditService: any;
  let seqCounter = 0;
  let insertedRecords: any[] = [];

  beforeEach(async () => {
    seqCounter = 0;
    insertedRecords = [];
    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
    };

    const existingRecords = [
      { id: 'chm-1', chemical_code: 'CHM-000001', chemical_name: 'Existing Acetic Acid' },
    ];

    mockDb = {
      execute: jest.fn().mockResolvedValue([]),
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockResolvedValue([]),
          }),
        }),
      }),
      transaction: jest.fn(async (cb) => {
        const fakeTx = {
          execute: jest.fn().mockImplementation(async () => {
            seqCounter++;
            return [{ code: `CHM-${String(seqCounter).padStart(6, '0')}` }];
          }),
          insert: jest.fn().mockReturnValue({
            values: jest.fn().mockImplementation((val) => {
              insertedRecords.push(val);
              return {
                returning: jest.fn().mockResolvedValue([{ id: `uuid-${seqCounter}`, ...val }]),
              };
            }),
          }),
        };
        return await cb(fakeTx);
      }),
    };

    // Make select().from() awaitable for bulkImport lookup
    mockDb.select.mockImplementation(() => ({
      from: jest.fn().mockResolvedValue([...existingRecords]),
    }));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChemicalsService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<ChemicalsService>(ChemicalsService);
  });

  it('should successfully bulk import valid chemicals and generate codes if omitted', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          chemical_name: 'Sodium Hydrosulphite',
          chemical_group: 'Dyeing',
          unit: 'KG',
          color_code: '#3B82F6',
        },
        {
          row_number: 3,
          chemical_name: 'Hydrogen Peroxide 50%',
          chemical_code: 'CUSTOM-H2O2',
          chemical_group: ['Bleaching', 'Scouring'],
          unit: 'L',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(2);
    expect(result.imported).toBe(2);
    expect(result.skipped).toBe(0);
    expect(result.failed).toBe(0);
    expect(result.details.imported[0].name).toBe('Sodium Hydrosulphite');
    expect(result.details.imported[0].code).toBe('CHM-000001');
    expect(result.details.imported[1].name).toBe('Hydrogen Peroxide 50%');
    expect(result.details.imported[1].code).toBe('CUSTOM-H2O2');
  });

  it('should fail row with invalid hex color code', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          chemical_name: 'Test Dye Auxiliary',
          color_code: 'INVALID-HEX',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(1);
    expect(result.imported).toBe(0);
    expect(result.failed).toBe(1);
    expect(result.details.failed[0].error).toContain('Invalid color_code');
  });

  it('should handle validation failure when Chemical Name is missing', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          chemical_name: '',
        },
        {
          row_number: 3,
          chemical_name: 'Valid Caustic Soda',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(2);
    expect(result.imported).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.details.failed[0].rowNumber).toBe(2);
    expect(result.details.failed[0].error).toContain('Required field "Chemical Name" is missing');
    expect(result.details.imported[0].name).toBe('Valid Caustic Soda');
  });

  it('should skip duplicate chemicals existing in database', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          chemical_name: 'Existing Acetic Acid', // matches DB
        },
        {
          row_number: 3,
          chemical_name: 'Oxalic Acid',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(2);
    expect(result.imported).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.details.skipped[0].name).toBe('Existing Acetic Acid');
    expect(result.details.skipped[0].reason).toContain('already exists in database');
    expect(result.details.imported[0].name).toBe('Oxalic Acid');
  });

  it('should skip duplicate chemicals within the uploaded Excel file', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          chemical_name: 'Duplicate Chemical',
        },
        {
          row_number: 3,
          chemical_name: 'Duplicate Chemical',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(2);
    expect(result.imported).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.details.skipped[0].rowNumber).toBe(3);
    expect(result.details.skipped[0].reason).toContain('within the import file');
  });

  it('should reject empty records payload with BadRequestException', async () => {
    await expect(service.bulkImport({ records: [] }, 'user-uuid-1')).rejects.toThrow(BadRequestException);
  });

  describe('Status handling during import', () => {
    it('should accept records without status and persist them as ACTIVE (is_active: true)', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            chemical_name: 'Status Omitted Chemical',
            chemical_group: 'Finishing',
            unit: 'KG',
          },
        ],
      };

      const result = await service.bulkImport(payload, 'user-uuid-1');

      expect(result.total).toBe(1);
      expect(result.imported).toBe(1);
      expect(insertedRecords).toHaveLength(1);
      expect(insertedRecords[0].is_active).toBe(true);
      expect(insertedRecords[0].status).toBeUndefined();
    });

    it('should accept records with explicit status: "ACTIVE" and persist as is_active: true', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            chemical_name: 'Explicit Active Chemical',
            status: 'ACTIVE',
          },
        ],
      };

      const result = await service.bulkImport(payload, 'user-uuid-1');

      expect(result.total).toBe(1);
      expect(result.imported).toBe(1);
      expect(insertedRecords).toHaveLength(1);
      expect(insertedRecords[0].is_active).toBe(true);
      expect(insertedRecords[0].status).toBeUndefined();
    });

    it('should accept records with explicit status: "DEACTIVATED" and persist as is_active: false', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            chemical_name: 'Explicit Deactivated Chemical',
            status: 'DEACTIVATED',
          },
        ],
      };

      const result = await service.bulkImport(payload, 'user-uuid-1');

      expect(result.total).toBe(1);
      expect(result.imported).toBe(1);
      expect(insertedRecords).toHaveLength(1);
      expect(insertedRecords[0].is_active).toBe(false);
    });
  });

  describe('BulkImportChemicalsDto validation with ValidationPipe', () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    it('should accept records with status property without throwing "property status should not exist"', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            chemical_name: 'Valid Chemical With Status',
            status: 'ACTIVE',
          },
        ],
      };

      const transformed = await pipe.transform(payload, {
        type: 'body',
        metatype: BulkImportChemicalsDto,
      });
      expect(transformed.records[0].status).toBe('ACTIVE');
    });

    it('should accept records without status property', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            chemical_name: 'Valid Chemical Without Status',
          },
        ],
      };

      const transformed = await pipe.transform(payload, {
        type: 'body',
        metatype: BulkImportChemicalsDto,
      });
      expect(transformed.records[0].status).toBeUndefined();
    });

    it('should reject invalid status with validation error', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            chemical_name: 'Invalid Status Chemical',
            status: 'INVALID_STATUS',
          },
        ],
      };

      await expect(
        pipe.transform(payload, {
          type: 'body',
          metatype: BulkImportChemicalsDto,
        }),
      ).rejects.toThrow();
    });
  });
});
