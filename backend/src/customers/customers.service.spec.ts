import { Test, TestingModule } from '@nestjs/testing';
import { CustomersService } from './customers.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { ValidationPipe, BadRequestException } from '@nestjs/common';
import { CreateCustomerDto } from './dto/create-customer.dto';

describe('CustomersService - System Generated Customer Code & Concurrency', () => {
  let service: CustomersService;
  let mockDb: any;
  let mockAuditService: any;
  let counter = 0;

  beforeEach(async () => {
    counter = 0;
    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
    };

    mockDb = {
      execute: jest.fn().mockResolvedValue([]),
      transaction: jest.fn(async (cb) => {
        const fakeTx = {
          execute: jest.fn().mockImplementation(async () => {
            counter++;
            const padded = String(counter).padStart(6, '0');
            return [{ code: `CUST-${padded}` }];
          }),
          insert: jest.fn().mockReturnValue({
            values: jest.fn().mockImplementation((values) => ({
              returning: jest.fn().mockResolvedValue([
                {
                  id: `cust-uuid-${counter}`,
                  ...values,
                },
              ]),
            })),
          }),
          select: jest.fn().mockReturnValue({
            from: jest.fn().mockReturnValue({
              where: jest.fn().mockResolvedValue([
                { id: 'cust-uuid-1', customer_code: 'CUST-000001', company_name: 'Acme Corp' },
              ]),
            }),
          }),
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                returning: jest.fn().mockResolvedValue([
                  { id: 'cust-uuid-1', customer_code: 'CUST-000001', company_name: 'Acme Corp Updated' },
                ]),
              }),
            }),
          }),
        };
        return await cb(fakeTx);
      }),
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([
            { id: 'cust-uuid-1', customer_code: 'CUST-000001', company_name: 'Acme Corp' },
          ]),
        }),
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

  it('should generate system customer_code in format CUST-000001 on creation', async () => {
    const dto: CreateCustomerDto = {
      company_name: 'Acme Textiles',
      billing_address: '123 Mill St',
      phone: '555-0199',
    };

    const result = await service.create(dto, 'user-1');

    expect(result.customer_code).toBe('CUST-000001');
    expect(result.company_name).toBe('Acme Textiles');
    expect(mockAuditService.logTx).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'CREATE_CUSTOMER', entityId: 'cust-uuid-1' })
    );
  });

  it('should handle 20 CONCURRENT customer creation requests without collisions or duplicates', async () => {
    const requests = Array.from({ length: 20 }, (_, i) => ({
      company_name: `Concurrent Customer ${i + 1}`,
      billing_address: `Address ${i + 1}`,
    }));

    // Send 20 requests in parallel via Promise.all
    const results = await Promise.all(
      requests.map((dto) => service.create(dto, 'user-1'))
    );

    expect(results).toHaveLength(20);
    const codes = results.map((r) => r.customer_code);
    
    // Verify all 20 codes are unique
    const uniqueCodes = new Set(codes);
    expect(uniqueCodes.size).toBe(20);

    // Verify first and last generated codes match sequential sequence
    expect(codes).toContain('CUST-000001');
    expect(codes).toContain('CUST-000020');
  });

  it('should reject client-side customer_code injection via ValidationPipe (mass assignment protection)', async () => {
    const targetPipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    const maliciousPayload = {
      customer_code: 'HACKED-CODE',
      company_name: 'Evil Corp',
      billing_address: '123 Dark Alley',
    };

    await expect(
      targetPipe.transform(maliciousPayload, {
        type: 'body',
        metatype: CreateCustomerDto,
      })
    ).rejects.toThrow(BadRequestException);
  });
});
