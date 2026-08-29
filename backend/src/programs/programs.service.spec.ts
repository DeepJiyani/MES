import { Test, TestingModule } from '@nestjs/testing';
import { ProgramsService } from './programs.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';

describe('ProgramsService', () => {
  let service: ProgramsService;
  let mockDb: any;
  let mockAuditService: any;
  let mockPlanningGateway: any;

  beforeEach(async () => {
    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
    };

    mockPlanningGateway = {
      emitToRoom: jest.fn(),
    };

    mockDb = {
      execute: jest.fn().mockResolvedValue([]),
      select: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
      transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProgramsService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
        { provide: PlanningGateway, useValue: mockPlanningGateway },
      ],
    }).compile();

    service = module.get<ProgramsService>(ProgramsService);
  });

  describe('onModuleInit', () => {
    it('should create sequence if not exists', async () => {
      await service.onModuleInit();
      expect(mockDb.execute).toHaveBeenCalled();
    });
  });

  describe('createProgram', () => {
    const validDto = {
      shade_split_id: '11111111-1111-1111-1111-111111111111',
      recipe_id: '22222222-2222-2222-2222-222222222222',
      assigned_shade_meters: '500.000',
      expected_completion_date: '2026-09-01',
      priority: 1,
    };

    it('should throw BadRequestException (HTTP 400) if assigned_shade_meters <= 0 or invalid', async () => {
      await expect(
        service.createProgram({ ...validDto, assigned_shade_meters: '-10' }, 'user-id')
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createProgram({ ...validDto, assigned_shade_meters: '0' }, 'user-id')
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createProgram({ ...validDto, assigned_shade_meters: 'abc' }, 'user-id')
      ).rejects.toThrow(BadRequestException);
    });

    it('should create program in transaction, deduct remaining meters, write audit log, and emit event', async () => {
      mockDb.transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          select: jest.fn().mockImplementation(() => ({
            from: jest.fn().mockImplementation((table) => ({
              where: jest.fn().mockImplementation(() => ({
                for: jest.fn().mockResolvedValue([
                  {
                    id: validDto.shade_split_id,
                    lot_id: 'lot-uuid-1',
                    color_id: 'color-uuid-1',
                    remaining_meters: '1000.000',
                  },
                ]),
              })),
            })),
          })),
          execute: jest.fn().mockResolvedValue([{ code: 'PRG-20260824-0001' }]),
          insert: jest.fn().mockImplementation((table) => ({
            values: jest.fn().mockImplementation((val) => ({
              returning: jest.fn().mockResolvedValue([
                {
                  id: 'program-uuid-1',
                  program_id: 'PRG-20260824-0001',
                  lot_id: 'lot-uuid-1',
                  shade_split_id: validDto.shade_split_id,
                  recipe_id: validDto.recipe_id,
                  assigned_shade_meters: '500.000',
                  expected_completion_date: '2026-09-01',
                  status: 'PENDING_ALLOTMENT',
                  priority: 1,
                  version: 1,
                },
              ]),
            })),
          })),
          update: jest.fn().mockImplementation(() => ({
            set: jest.fn().mockImplementation(() => ({
              where: jest.fn().mockResolvedValue([]),
            })),
          })),
        };

        // Configure step queries
        let selectCall = 0;
        mockTx.select = jest.fn().mockImplementation(() => {
          selectCall++;
          return {
            from: jest.fn().mockImplementation(() => {
              if (selectCall === 1) {
                // shade split lock
                return {
                  where: jest.fn().mockReturnValue({
                    for: jest.fn().mockResolvedValue([
                      {
                        id: validDto.shade_split_id,
                        lot_id: 'lot-uuid-1',
                        color_id: 'color-uuid-1',
                        remaining_meters: '1000.000',
                      },
                    ]),
                  }),
                };
              }
              if (selectCall === 2) {
                // inward lot lookup
                return {
                  where: jest.fn().mockResolvedValue([
                    {
                      id: 'lot-uuid-1',
                      customer_id: 'cust-1',
                      weaver_id: 'weaver-1',
                      quality_id: 'quality-1',
                    },
                  ]),
                };
              }
              if (selectCall === 3) {
                // recipe lookup
                return {
                  where: jest.fn().mockResolvedValue([
                    {
                      id: validDto.recipe_id,
                      status: 'ACTIVE',
                      customer_id: 'cust-1',
                      weaver_id: 'weaver-1',
                      quality_id: 'quality-1',
                      color_id: 'color-uuid-1',
                      revision_no: 1,
                    },
                  ]),
                };
              }
              if (selectCall === 4) {
                // recipe steps lookup
                return {
                  innerJoin: jest.fn().mockReturnValue({
                    where: jest.fn().mockReturnValue({
                      orderBy: jest.fn().mockResolvedValue([
                        { sequence_no: 1, process_id: 'proc-1', required_machine_class: 'JET_DYEING' },
                        { sequence_no: 2, process_id: 'proc-2', required_machine_class: 'STENTER' },
                      ]),
                    }),
                  }),
                };
              }
              return { where: jest.fn().mockResolvedValue([]) };
            }),
          };
        });

        return callback(mockTx);
      });

      const result = await service.createProgram(validDto, 'user-uuid-1');

      expect(result.program).toBeDefined();
      expect(result.program.program_id).toBe('PRG-20260824-0001');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'PROGRAM_CREATED',
          entityType: 'programs',
          entityId: 'program-uuid-1',
          result: 'SUCCESS',
        })
      );
      expect(mockPlanningGateway.emitToRoom).toHaveBeenCalledWith(
        'planning',
        'PROGRAM_CREATED',
        expect.objectContaining({
          programId: 'program-uuid-1',
          status: 'PENDING_ALLOTMENT',
        })
      );
    });

    it('should throw ConflictException (HTTP 409) if requested meters exceed remaining meters', async () => {
      mockDb.transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          select: jest.fn().mockReturnValue({
            from: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                for: jest.fn().mockResolvedValue([
                  {
                    id: validDto.shade_split_id,
                    lot_id: 'lot-uuid-1',
                    color_id: 'color-uuid-1',
                    remaining_meters: '200.000', // less than 500
                  },
                ]),
              }),
            }),
          }),
        };
        return callback(mockTx);
      });

      await expect(service.createProgram(validDto, 'user-uuid-1')).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException (HTTP 409) if recipe is incompatible with inward lot', async () => {
      mockDb.transaction.mockImplementation(async (callback: any) => {
        let selectCall = 0;
        const mockTx = {
          select: jest.fn().mockImplementation(() => {
            selectCall++;
            return {
              from: jest.fn().mockImplementation(() => {
                if (selectCall === 1) {
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([
                        { id: validDto.shade_split_id, lot_id: 'lot-uuid-1', color_id: 'color-uuid-1', remaining_meters: '1000.000' },
                      ]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockResolvedValue([
                      { id: 'lot-uuid-1', customer_id: 'cust-1', weaver_id: 'weaver-1', quality_id: 'quality-1' },
                    ]),
                  };
                }
                if (selectCall === 3) {
                  // Mismatched customer_id
                  return {
                    where: jest.fn().mockResolvedValue([
                      { id: validDto.recipe_id, status: 'ACTIVE', customer_id: 'cust-DIFFERENT', weaver_id: 'weaver-1', quality_id: 'quality-1', color_id: 'color-uuid-1' },
                    ]),
                  };
                }
                return { where: jest.fn().mockResolvedValue([]) };
              }),
            };
          }),
        };
        return callback(mockTx);
      });

      await expect(service.createProgram(validDto, 'user-uuid-1')).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException (HTTP 409) on lock collision (55P03)', async () => {
      mockDb.transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          select: jest.fn().mockReturnValue({
            from: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                for: jest.fn().mockRejectedValue({ code: '55P03' }),
              }),
            }),
          }),
        };
        return callback(mockTx);
      });

      await expect(service.createProgram(validDto, 'user-uuid-1')).rejects.toThrow(ConflictException);
    });
  });

  describe('findAll and findOne', () => {
    it('findAll should return programs list', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockResolvedValue([{ id: 'prog-1' }]),
          }),
        }),
      });

      const res = await service.findAll({ status: 'PENDING_ALLOTMENT' });
      expect(res).toEqual([{ id: 'prog-1' }]);
    });

    it('findOne should return program with steps or throw NotFoundException', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'prog-1', program_id: 'PRG-001' }]),
        }),
      }).mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockResolvedValue([{ id: 'step-1', sequence_no: 1 }]),
          }),
        }),
      });

      const res = await service.findOne('prog-1');
      expect(res.id).toBe('prog-1');
      expect(res.steps).toHaveLength(1);

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      await expect(service.findOne('non-existent')).rejects.toThrow(NotFoundException);
    });
  });
});
