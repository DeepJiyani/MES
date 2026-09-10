import { Test, TestingModule } from '@nestjs/testing';
import { WeaversService } from './weavers.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { BadRequestException } from '@nestjs/common';

describe('WeaversService - Bulk Import from Excel', () => {
  let service: WeaversService;
  let mockDb: any;
  let mockAuditService: any;
  let seqCounter = 0;

  beforeEach(async () => {
    seqCounter = 0;
    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
    };

    const existingRecords = [
      { id: 'w-1', weaver_code: 'WVR-000001', weaver_name: 'Existing Weaver Mills' },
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
            return [{ code: `WVR-${String(seqCounter).padStart(6, '0')}` }];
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
        WeaversService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<WeaversService>(WeaversService);
  });

  it('should successfully bulk import valid weavers and generate weaver codes', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          weaver_name: 'Apex Weaving Unit 1',
          loom_type: 'AIRJET',
          city_cluster: 'Surat',
          specialties: 'Cotton Voile',
          quality_rating: 'A+',
        },
        {
          row_number: 3,
          weaver_name: 'Apex Weaving Unit 2',
          loom_type: 'RAPPIER',
          city_cluster: 'Bhiwandi',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(2);
    expect(result.imported).toBe(2);
    expect(result.skipped).toBe(0);
    expect(result.failed).toBe(0);
    expect(result.details.imported[0].name).toBe('Apex Weaving Unit 1');
    expect(result.details.imported[0].code).toBe('WVR-000001');
    expect(result.details.imported[1].name).toBe('Apex Weaving Unit 2');
    expect(result.details.imported[1].code).toBe('WVR-000002');
  });

  it('should handle validation failure when Weaver Name is missing', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          weaver_name: '',
        },
        {
          row_number: 3,
          weaver_name: 'Valid Weaver B',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(2);
    expect(result.imported).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.details.failed[0].rowNumber).toBe(2);
    expect(result.details.failed[0].error).toContain('Required field "Weaver Name" is missing');
    expect(result.details.imported[0].name).toBe('Valid Weaver B');
  });

  it('should skip duplicate weavers existing in the database', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          weaver_name: 'Existing Weaver Mills', // matches DB
        },
        {
          row_number: 3,
          weaver_name: 'Fresh Weaver Mills',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(2);
    expect(result.imported).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.details.skipped[0].name).toBe('Existing Weaver Mills');
    expect(result.details.skipped[0].reason).toContain('already exists in database');
    expect(result.details.imported[0].name).toBe('Fresh Weaver Mills');
  });

  it('should skip duplicate weavers within the uploaded Excel file', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          weaver_name: 'Same Weaver Name',
        },
        {
          row_number: 3,
          weaver_name: 'Same Weaver Name',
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
