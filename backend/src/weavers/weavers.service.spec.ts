import { Test, TestingModule } from '@nestjs/testing';
import { WeaversService } from './weavers.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { ValidationPipe, BadRequestException } from '@nestjs/common';
import { CreateWeaverDto } from './dto/create-weaver.dto';

describe('WeaversService - System Generated Weaver Code & Concurrency', () => {
  let service: WeaversService;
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
            return [{ code: `WVR-${padded}` }];
          }),
          insert: jest.fn().mockReturnValue({
            values: jest.fn().mockImplementation((values) => ({
              returning: jest.fn().mockResolvedValue([
                {
                  id: `wvr-uuid-${counter}`,
                  ...values,
                },
              ]),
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

  it('should generate system weaver_code in format WVR-000001 on creation', async () => {
    const dto: CreateWeaverDto = {
      weaver_name: 'Rajesh Weaving Works',
      loom_type: 'RAPPER',
      city_cluster: 'Surat',
    };

    const result = await service.create(dto, 'user-1');

    expect(result.weaver_code).toBe('WVR-000001');
    expect(result.weaver_name).toBe('Rajesh Weaving Works');
  });

  it('should accept categorical letter grade quality_rating such as A+ or A', async () => {
    const dto: CreateWeaverDto = {
      weaver_name: 'Laxmi Tex Weaving',
      loom_type: 'AIRJET',
      city_cluster: 'Bhiwandi',
      quality_rating: 'A+',
    };

    const result = await service.create(dto, 'user-1');

    expect(result.quality_rating).toBe('A+');
  });

  it('should handle 20 CONCURRENT weaver creation requests without collisions or duplicates', async () => {
    const requests = Array.from({ length: 20 }, (_, i) => ({
      weaver_name: `Weaver ${i + 1}`,
      loom_type: 'AIRJET',
      city_cluster: 'Bhiwandi',
    }));

    const results = await Promise.all(
      requests.map((dto) => service.create(dto, 'user-1'))
    );

    expect(results).toHaveLength(20);
    const codes = results.map((r) => r.weaver_code);
    
    const uniqueCodes = new Set(codes);
    expect(uniqueCodes.size).toBe(20);
    expect(codes).toContain('WVR-000001');
    expect(codes).toContain('WVR-000020');
  });

  it('should reject client-side weaver_code injection via ValidationPipe', async () => {
    const targetPipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    const maliciousPayload = {
      weaver_code: 'INJECTED-WVR',
      weaver_name: 'Fake Weaver',
      loom_type: 'AIRJET',
      city_cluster: 'Surat',
    };

    await expect(
      targetPipe.transform(maliciousPayload, {
        type: 'body',
        metatype: CreateWeaverDto,
      })
    ).rejects.toThrow(BadRequestException);
  });

  it('should return default loom types when query succeeds or is empty', async () => {
    mockDb.select = jest.fn().mockReturnValue({
      from: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnValue({
          orderBy: jest.fn().mockResolvedValue([]),
        }),
      }),
    });

    const loomTypes = await service.findAllLoomTypes();
    expect(loomTypes.length).toBeGreaterThanOrEqual(6);
    expect(loomTypes.map((l: any) => l.type_name)).toContain('RAPPIER');
    expect(loomTypes.map((l: any) => l.type_name)).toContain('AIRJET');
  });

  it('should create a new loom type with normalized uppercase name', async () => {
    mockDb.select = jest.fn().mockReturnValue({
      from: jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue([]),
      }),
    });
    mockDb.insert = jest.fn().mockReturnValue({
      values: jest.fn().mockReturnValue({
        returning: jest.fn().mockResolvedValue([{ id: 'lt-1', type_name: 'JACQUARD_LOOM' }]),
      }),
    });

    const result = await service.createLoomType('Jacquard Loom', 'Electronic jacquard', 'user-1');
    expect(result.type_name).toBe('JACQUARD_LOOM');
    expect(mockAuditService.logTx).toHaveBeenCalled();
  });

  it('should reject empty loom type name', async () => {
    await expect(service.createLoomType('   ')).rejects.toThrow(BadRequestException);
  });

  it('should return default quality ratings when query succeeds or is empty', async () => {
    mockDb.select = jest.fn().mockReturnValue({
      from: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnValue({
          orderBy: jest.fn().mockResolvedValue([]),
        }),
      }),
    });

    const ratings = await service.findAllQualityRatings();
    expect(ratings.length).toBeGreaterThanOrEqual(5);
    expect(ratings.map((r: any) => r.rating_name)).toContain('A+');
    expect(ratings.map((r: any) => r.rating_name)).toContain('B');
  });

  it('should create a new quality rating', async () => {
    mockDb.select = jest.fn().mockReturnValue({
      from: jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue([]),
      }),
    });
    mockDb.insert = jest.fn().mockReturnValue({
      values: jest.fn().mockReturnValue({
        returning: jest.fn().mockResolvedValue([{ id: 'qr-1', rating_name: 'A++' }]),
      }),
    });

    const result = await service.createQualityRating('A++', 'Super premium grade', 'user-1');
    expect(result.rating_name).toBe('A++');
    expect(mockAuditService.logTx).toHaveBeenCalled();
  });

  it('should reject empty quality rating name', async () => {
    await expect(service.createQualityRating('')).rejects.toThrow(BadRequestException);
  });
});
