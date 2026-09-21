import { Test, TestingModule } from '@nestjs/testing';
import { CustomersService } from './customers.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { BulkImportCustomersDto } from './dto/bulk-import-customer.dto';

describe('CustomersService - Bulk Import from Excel', () => {
  let service: CustomersService;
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
      { id: 'c-1', customer_code: 'CUST-000001', company_name: 'Existing Customer Ltd', tax_identifier: 'GSTIN123' },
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
            return [{ code: `CUST-${String(seqCounter).padStart(6, '0')}` }];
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
        CustomersService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<CustomersService>(CustomersService);
  });

  it('should successfully bulk import valid customer records and generate codes', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          company_name: 'New Apex Textiles',
          billing_address: 'Surat, Gujarat',
          tax_identifier: '24AAACA0001A1Z5',
          phone: '+91 9876543210',
          email: 'info@apex.com',
        },
        {
          row_number: 3,
          company_name: 'Super Fab Mills',
          billing_address: 'Ahmedabad, Gujarat',
          phone: '+91 9123456789',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(2);
    expect(result.imported).toBe(2);
    expect(result.skipped).toBe(0);
    expect(result.failed).toBe(0);
    expect(result.details.imported).toHaveLength(2);
    expect(result.details.imported[0].name).toBe('New Apex Textiles');
    expect(result.details.imported[0].code).toBe('CUST-000001');
    expect(result.details.imported[1].name).toBe('Super Fab Mills');
    expect(result.details.imported[1].code).toBe('CUST-000002');
  });

  it('should handle missing required field (Company Name) without aborting the batch', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          company_name: '',
          billing_address: 'No Name St',
        },
        {
          row_number: 3,
          company_name: 'Valid Customer B',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(2);
    expect(result.imported).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.details.failed[0].rowNumber).toBe(2);
    expect(result.details.failed[0].error).toContain('Required field "Company Name" is missing');
    expect(result.details.imported[0].name).toBe('Valid Customer B');
  });

  it('should skip duplicate records existing in the database', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          company_name: 'Existing Customer Ltd', // matches DB company_name
        },
        {
          row_number: 3,
          company_name: 'Brand New Customer',
          tax_identifier: 'GSTIN123', // matches DB tax_identifier
        },
        {
          row_number: 4,
          company_name: 'Legit New Customer',
        },
      ],
    };

    const result = await service.bulkImport(payload, 'user-uuid-1');

    expect(result.total).toBe(3);
    expect(result.imported).toBe(1);
    expect(result.skipped).toBe(2);
    expect(result.details.skipped[0].reason).toContain('already exists in database');
    expect(result.details.skipped[1].reason).toContain('already exists in database');
    expect(result.details.imported[0].name).toBe('Legit New Customer');
  });

  it('should skip duplicate records within the uploaded Excel file', async () => {
    const payload = {
      records: [
        {
          row_number: 2,
          company_name: 'Duplicate In File Customer',
        },
        {
          row_number: 3,
          company_name: 'Duplicate In File Customer', // intra-file duplicate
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
            company_name: 'Status Omitted Customer',
            billing_address: 'Surat',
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
            company_name: 'Explicit Active Customer',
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
            company_name: 'Explicit Deactivated Customer',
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

  describe('BulkImportCustomersDto validation with ValidationPipe', () => {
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
            company_name: 'Valid Customer With Status',
            status: 'ACTIVE',
          },
        ],
      };

      const transformed = await pipe.transform(payload, {
        type: 'body',
        metatype: BulkImportCustomersDto,
      });
      expect(transformed.records[0].status).toBe('ACTIVE');
    });

    it('should accept records without status property', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            company_name: 'Valid Customer Without Status',
          },
        ],
      };

      const transformed = await pipe.transform(payload, {
        type: 'body',
        metatype: BulkImportCustomersDto,
      });
      expect(transformed.records[0].status).toBeUndefined();
    });

    it('should reject invalid status with validation error', async () => {
      const payload = {
        records: [
          {
            row_number: 2,
            company_name: 'Invalid Status Customer',
            status: 'INVALID_STATUS',
          },
        ],
      };

      await expect(
        pipe.transform(payload, {
          type: 'body',
          metatype: BulkImportCustomersDto,
        }),
      ).rejects.toThrow();
    });
  });
});
