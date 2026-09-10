import { Test, TestingModule } from '@nestjs/testing';
import { ColorsService } from './colors.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { BadRequestException } from '@nestjs/common';

describe('ColorsService - Bulk Import from Excel', () => {
  let service: ColorsService;
  let mockDb: any;
  let mockAuditService: any;
  let seqCounter = 0;

  beforeEach(async () => {
    seqCounter = 0;
    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
    };

    const existingRecords = [
      { id: 'col-1', color_code: 'CLR-000001', color_name: 'Existing Navy Blue' },
    ];

    mockDb = {
      execute: jest.fn().mockResolvedValue([]),
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockResolvedValue([...existingRecords]),
      }),
      transaction: jest.fn(async (cb) => {
        const fakeTx = {
          execute: jest.fn().mockImplementation(async () => {
            seqCounter++;
            return [{ code: `CLR-${String(seqCounter).padStart(6, '0')}` }];
          }),
          insert: jest.fn().mockReturnValue({
            values: jest.fn().mockImplementation((val) => ({
              returning: jest.fn().mockResolvedValue([{ id: `uuid-${seqCounter}`, ...val }]),
            })),
          }),
        };
        return await cb(fakeTx);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ColorsService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<ColorsService>(ColorsService);
  });

  it('should successfully bulk import valid colors and generate codes if omitted', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          color_name: 'Royal Blue 01',
          color_group: 'Disperse',
          unit: 'KG',
        },
        {
          row_number: 3,
          color_name: 'Custom Code Red',
          color_code: 'CUSTOM-RED-99',
          unit: 'KG',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(2);
    expect(result.imported).toBe(2);
    expect(result.skipped).toBe(0);
    expect(result.failed).toBe(0);
    expect(result.details.imported[0].name).toBe('Royal Blue 01');
    expect(result.details.imported[0].code).toBe('CLR-000001');
    expect(result.details.imported[1].name).toBe('Custom Code Red');
    expect(result.details.imported[1].code).toBe('CUSTOM-RED-99');
  });

  it('should handle validation failure when Color Name is missing', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          color_name: '',
        },
        {
          row_number: 3,
          color_name: 'Valid Emerald Green',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(2);
    expect(result.imported).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.details.failed[0].rowNumber).toBe(2);
    expect(result.details.failed[0].error).toContain('Required field "Color Name" is missing');
    expect(result.details.imported[0].name).toBe('Valid Emerald Green');
  });

  it('should skip duplicate colors existing in database', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          color_name: 'Existing Navy Blue', // matches DB
        },
        {
          row_number: 3,
          color_name: 'Sunny Yellow',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(2);
    expect(result.imported).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.details.skipped[0].name).toBe('Existing Navy Blue');
    expect(result.details.skipped[0].reason).toContain('already exists in database');
    expect(result.details.imported[0].name).toBe('Sunny Yellow');
  });

  it('should skip duplicate colors within the uploaded Excel file', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          color_name: 'Same Shade Name',
        },
        {
          row_number: 3,
          color_name: 'Same Shade Name',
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
});
