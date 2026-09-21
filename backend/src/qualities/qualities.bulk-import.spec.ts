import { Test, TestingModule } from '@nestjs/testing';
import { QualitysService } from './qualities.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { BulkImportQualitiesDto } from './dto/bulk-import-quality.dto';

import * as schema from '../drizzle/schema/masters.schema';

describe('QualitysService - Bulk Import from Excel', () => {
  let service: QualitysService;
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

    const existingQualities = [
      { id: 'q-1', quality_code: 'QLT-000001', quality_name: 'Existing Cotton Cambric' },
    ];
    const existingCustomers = [
      { id: 'cust-uuid-1', customer_code: 'CUST-000001', company_name: 'Apex Textiles' },
    ];

    mockDb = {
      execute: jest.fn().mockResolvedValue([]),
      select: jest.fn().mockImplementation(() => ({
        from: jest.fn().mockImplementation((table) => {
          return Promise.resolve(table === schema.customers ? existingCustomers : existingQualities);
        }),
      })),
      transaction: jest.fn(async (cb) => {
        const fakeTx = {
          execute: jest.fn().mockImplementation(async () => {
            seqCounter++;
            return [{ code: `QLT-${String(seqCounter).padStart(6, '0')}` }];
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

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QualitysService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<QualitysService>(QualitysService);
  });

  it('should successfully bulk import valid Global qualities and generate codes', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          quality_name: 'Cotton 40s Twill',
          fiber_type: 'Cotton',
          construction: '92x88 / 40x40',
          width: '58',
          weight_gsm: '180',
          customer_scope: 'GLOBAL' as const,
        },
        {
          row_number: 3,
          quality_name: 'Poly Satin 60s',
          fiber_type: 'Polyester',
          customer_scope: 'GLOBAL' as const,
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(2);
    expect(result.imported).toBe(2);
    expect(result.skipped).toBe(0);
    expect(result.failed).toBe(0);
    expect(result.details.imported[0].name).toBe('Cotton 40s Twill');
    expect(result.details.imported[0].code).toBe('QLT-000001');
    expect(result.details.imported[1].name).toBe('Poly Satin 60s');
    expect(result.details.imported[1].code).toBe('QLT-000002');
  });

  it('should successfully import Customer-Specific quality with valid customer reference', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          quality_name: 'Apex Exclusive Linen',
          customer_scope: 'CUSTOMER_SPECIFIC' as const,
          assigned_customers: 'Apex Textiles', // human-readable customer name
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(1);
    expect(result.imported).toBe(1);
    expect(result.failed).toBe(0);
    expect(result.details.imported[0].name).toBe('Apex Exclusive Linen');
  });

  it('should fail customer-specific row if customer reference is invalid/unresolved', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          quality_name: 'Unknown Customer Fabric',
          customer_scope: 'CUSTOMER_SPECIFIC' as const,
          assigned_customers: 'NonExistent Company Ltd',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(1);
    expect(result.imported).toBe(0);
    expect(result.failed).toBe(1);
    expect(result.details.failed[0].rowNumber).toBe(2);
    expect(result.details.failed[0].error).toContain('Unresolved customer reference(s)');
  });

  it('should handle validation failure when Quality Name is missing', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          quality_name: '',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(1);
    expect(result.imported).toBe(0);
    expect(result.failed).toBe(1);
    expect(result.details.failed[0].error).toContain('Required field "Quality Name" is missing');
  });

  it('should skip duplicate qualities existing in database', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          quality_name: 'Existing Cotton Cambric', // matches DB
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(1);
    expect(result.imported).toBe(0);
    expect(result.skipped).toBe(1);
    expect(result.details.skipped[0].reason).toContain('already exists in database');
  });

  it('should skip duplicate qualities within the import file', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          quality_name: 'Same Quality Name',
        },
        {
          row_number: 3,
          quality_name: 'Same Quality Name',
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

  describe('Status and Field handling during import', () => {
    it('should accept records without status and persist them as ACTIVE (is_active: true)', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            quality_name: 'Status Omitted Quality',
            fiber_type: 'Cotton',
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
            quality_name: 'Explicit Active Quality',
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
            quality_name: 'Explicit Deactivated Quality',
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

    it('should map fabric_type to fiber_type when fiber_type is omitted', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            quality_name: 'Fabric Type Quality',
            fabric_type: 'Polyester',
          },
        ],
      };

      const result = await service.bulkImport(payload, 'user-uuid-1');

      expect(result.total).toBe(1);
      expect(result.imported).toBe(1);
      expect(insertedRecords).toHaveLength(1);
      expect(insertedRecords[0].fiber_type).toBe('Polyester');
      expect(insertedRecords[0].fabric_type).toBeUndefined();
    });

    it('should accept numeric width and weight_gsm and convert them to strings', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            quality_name: 'Numeric Dimensions Quality',
            width: 180 as any,
            weight_gsm: 140 as any,
          },
        ],
      };

      const result = await service.bulkImport(payload, 'user-uuid-1');

      expect(result.total).toBe(1);
      expect(result.imported).toBe(1);
      expect(insertedRecords).toHaveLength(1);
      expect(insertedRecords[0].width).toBe('180');
      expect(insertedRecords[0].weight_gsm).toBe('140');
    });
  });

  describe('BulkImportQualitiesDto validation with ValidationPipe', () => {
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
            quality_name: 'Valid Quality With Status',
            status: 'ACTIVE',
          },
        ],
      };

      const transformed = await pipe.transform(payload, {
        type: 'body',
        metatype: BulkImportQualitiesDto,
      });
      expect(transformed.records[0].status).toBe('ACTIVE');
    });

    it('should accept records with fabric_type without throwing "property fabric_type should not exist"', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            quality_name: 'Valid Quality With Fabric Type',
            fabric_type: 'Cotton',
          },
        ],
      };

      const transformed = await pipe.transform(payload, {
        type: 'body',
        metatype: BulkImportQualitiesDto,
      });
      expect(transformed.records[0].fabric_type).toBe('Cotton');
    });

    it('should accept records with numeric width and weight_gsm without throwing validation error', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            quality_name: 'Valid Quality With Numbers',
            width: 180,
            weight_gsm: 140,
          },
        ],
      };

      const transformed = await pipe.transform(payload, {
        type: 'body',
        metatype: BulkImportQualitiesDto,
      });
      expect(transformed.records[0].width).toBe('180');
      expect(transformed.records[0].weight_gsm).toBe('140');
    });

    it('should accept records with string width and weight_gsm', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            quality_name: 'Valid Quality With Strings',
            width: '58 inches',
            weight_gsm: '180 GSM',
          },
        ],
      };

      const transformed = await pipe.transform(payload, {
        type: 'body',
        metatype: BulkImportQualitiesDto,
      });
      expect(transformed.records[0].width).toBe('58 inches');
      expect(transformed.records[0].weight_gsm).toBe('180 GSM');
    });

    it('should accept records without optional fields', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            quality_name: 'Minimal Quality',
          },
        ],
      };

      const transformed = await pipe.transform(payload, {
        type: 'body',
        metatype: BulkImportQualitiesDto,
      });
      expect(transformed.records[0].status).toBeUndefined();
      expect(transformed.records[0].fabric_type).toBeUndefined();
    });

    it('should reject invalid status with validation error', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            quality_name: 'Invalid Status Quality',
            status: 'INVALID_STATUS',
          },
        ],
      };

      await expect(
        pipe.transform(payload, {
          type: 'body',
          metatype: BulkImportQualitiesDto,
        }),
      ).rejects.toThrow();
    });
  });
});
