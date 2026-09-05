import { Test, TestingModule } from '@nestjs/testing';
import { ProgramsService } from './programs.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import * as mastersSchema from '../drizzle/schema/masters.schema';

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
          return {
            from: jest.fn().mockImplementation((table) => {
              if (table === mastersSchema.qualities) {
                return {
                  where: jest.fn().mockResolvedValue([
                    { id: 'quality-1', quality_name: 'Test Quality', customer_scope: 'GLOBAL' },
                  ]),
                };
              }
              selectCall++;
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
          leftJoin: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              leftJoin: jest.fn().mockReturnValue({
                leftJoin: jest.fn().mockReturnValue({
                  leftJoin: jest.fn().mockReturnValue({
                    leftJoin: jest.fn().mockReturnValue({
                      leftJoin: jest.fn().mockReturnValue({
                        where: jest.fn().mockResolvedValue([{
                          program: { id: 'prog-1', program_id: 'PRG-001' },
                          lot: { id: 'lot-1' },
                          shadeSplit: { id: 'split-1' },
                          recipe: null,
                          customer: { company_name: 'ABC Corp' },
                          weaver: null,
                          quality: null,
                          color: null,
                        }]),
                      }),
                    }),
                  }),
                }),
              }),
            }),
          }),
        }),
      }).mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue([{
                step: { id: 'step-1', sequence_no: 1 },
                process: { process_name: 'Dyeing' },
              }]),
            }),
          }),
        }),
      }).mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          innerJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue([{
                piece: { id: 'piece-1', piece_number: 1, barcode: 'BC-001', net_weight_kg: '50.000' },
              }]),
            }),
          }),
        }),
      });

      const res = await service.findOne('prog-1');
      expect(res.id).toBe('prog-1');
      expect(res.steps).toHaveLength(1);
      expect(res.rolls).toHaveLength(1);

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              leftJoin: jest.fn().mockReturnValue({
                leftJoin: jest.fn().mockReturnValue({
                  leftJoin: jest.fn().mockReturnValue({
                    leftJoin: jest.fn().mockReturnValue({
                      leftJoin: jest.fn().mockReturnValue({
                        where: jest.fn().mockResolvedValue([]),
                      }),
                    }),
                  }),
                }),
              }),
            }),
          }),
        }),
      });

      await expect(service.findOne('non-existent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('createProgramDirect', () => {
    const directDto = {
      lot_id: 'lot-uuid-1',
      recipe_id: 'recipe-uuid-1',
      number_of_rolls: 4,
      meters_used: '600.000',
      expected_completion_date: '2026-09-05',
      priority: 2,
    };

    it('TEST E: DIRECT PROGRAM - assigns exact requested rolls FIFO and stores meters_used with shade_split_id = null', async () => {
      const insertedProgramRolls: any[] = [];
      let updatedLotBalance: any = null;
      mockDb.transaction.mockImplementation(async (callback: any) => {
        let selectCall = 0;
        const mockTx = {
          execute: jest.fn().mockResolvedValue([{ code: 'PRG-20260831-0001' }]),
          select: jest.fn().mockImplementation(() => {
            return {
              from: jest.fn().mockImplementation((table) => {
                if (table === mastersSchema.qualities) {
                  return {
                    where: jest.fn().mockResolvedValue([
                      { id: 'qual-1', quality_name: 'Cotton 60s', customer_scope: 'GLOBAL' },
                    ]),
                  };
                }
                selectCall++;
                if (selectCall === 1) {
                  // Lot lookup
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([
                        { id: 'lot-uuid-1', quality_id: 'qual-1', customer_id: 'cust-1', weaver_id: 'weav-1', total_received_meters: '2000.000', remaining_unassigned_meters: '2000.000', status: 'RECEIVED' },
                      ]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  // Active programs on this lot (for remaining meters)
                  return {
                    where: jest.fn().mockResolvedValue([]),
                  };
                }
                if (selectCall === 3) {
                  // Recipe lookup
                  return {
                    where: jest.fn().mockResolvedValue([
                      { id: 'recipe-uuid-1', quality_id: 'qual-1', status: 'ACTIVE' },
                    ]),
                  };
                }
                if (selectCall === 4) {
                  // Recipe steps
                  return {
                    innerJoin: jest.fn().mockReturnValue({
                      where: jest.fn().mockReturnValue({
                        orderBy: jest.fn().mockResolvedValue([
                          { sequence_no: 1, process_id: 'proc-1', required_machine_class: 'JETS' },
                        ]),
                      }),
                    }),
                  };
                }
                if (selectCall === 5) {
                  // Pieces query
                  return {
                    where: jest.fn().mockReturnValue({
                      orderBy: jest.fn().mockReturnValue({
                        for: jest.fn().mockResolvedValue([
                          { id: 'p-1', piece_number: 1, created_at: new Date('2026-08-31T01:00:00Z') },
                          { id: 'p-2', piece_number: 2, created_at: new Date('2026-08-31T02:00:00Z') },
                          { id: 'p-3', piece_number: 3, created_at: new Date('2026-08-31T03:00:00Z') },
                          { id: 'p-4', piece_number: 4, created_at: new Date('2026-08-31T04:00:00Z') },
                          { id: 'p-5', piece_number: 5, created_at: new Date('2026-08-31T05:00:00Z') },
                        ]),
                      }),
                    }),
                  };
                }
                if (selectCall === 6) {
                  // Already allocated pieces
                  return {
                    innerJoin: jest.fn().mockReturnValue({
                      where: jest.fn().mockResolvedValue([]),
                    }),
                  };
                }
                return { where: jest.fn().mockResolvedValue([]) };
              }),
            };
          }),
          update: jest.fn().mockImplementation(() => ({
            set: jest.fn().mockImplementation((val) => {
              updatedLotBalance = val;
              return {
                where: jest.fn().mockResolvedValue([]),
              };
            }),
          })),
          insert: jest.fn().mockImplementation((table) => ({
            values: jest.fn().mockImplementation((val) => {
              if (Array.isArray(val)) {
                for (const item of val) {
                  if (item?.piece_id) insertedProgramRolls.push(item);
                }
              } else if (val?.piece_id) {
                insertedProgramRolls.push(val);
              }
              const mockProgram = {
                id: 'prog-uuid-10',
                program_id: 'PRG-20260831-0001',
                lot_id: directDto.lot_id,
                shade_split_id: null,
                recipe_id: directDto.recipe_id,
                assigned_shade_meters: null,
                meters_used: '600.000',
                number_of_rolls: 4,
                expected_completion_date: directDto.expected_completion_date,
                status: 'PENDING_ALLOTMENT',
                priority: 2,
              };
              return {
                returning: jest.fn().mockResolvedValue([mockProgram]),
              };
            }),
          })),
        };
        return callback(mockTx);
      });

      const res = await service.createProgramDirect(directDto, 'user-1');

      expect(res.program_id).toBe('PRG-20260831-0001');
      expect(res.shade_split_id).toBeNull();
      expect(res.assigned_shade_meters).toBeNull();
      expect(res.meters_used).toBe('600.000');
      expect(res.number_of_rolls).toBe(4);
      expect(insertedProgramRolls).toHaveLength(4);
      expect(insertedProgramRolls[0].piece_id).toBe('p-1');
      expect(insertedProgramRolls[3].piece_id).toBe('p-4');
      expect(updatedLotBalance.remaining_unassigned_meters).toBe('1400.000');
    });

    it('TEST E2: INSUFFICIENT METERS - rejects with ConflictException when requested meters exceed remaining lot balance', async () => {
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
                        { id: 'lot-uuid-1', total_received_meters: '500.000', quality_id: 'qual-1', status: 'RECEIVED' },
                      ]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockResolvedValue([]),
                  };
                }
                return { where: jest.fn().mockResolvedValue([]) };
              }),
            };
          }),
        };
        return callback(mockTx);
      });

      await expect(
        service.createProgramDirect({ ...directDto, meters_used: '600.000' }, 'user-1') // requests 600m, only 500m available
      ).rejects.toThrow(ConflictException);
    });

    it('TEST F: INSUFFICIENT ROLLS - rejects with ConflictException when requested rolls > available', async () => {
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
                      for: jest.fn().mockResolvedValue([{ id: 'lot-uuid-1', total_received_meters: '2000.000', quality_id: 'qual-1', status: 'RECEIVED' }]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockResolvedValue([]),
                  };
                }
                if (selectCall === 3) {
                  return {
                    where: jest.fn().mockResolvedValue([{ id: 'recipe-uuid-1', quality_id: 'qual-1', status: 'ACTIVE' }]),
                  };
                }
                if (selectCall === 4) {
                  return {
                    innerJoin: jest.fn().mockReturnValue({
                      where: jest.fn().mockReturnValue({
                        orderBy: jest.fn().mockResolvedValue([
                          { sequence_no: 1, process_id: 'proc-1', required_machine_class: 'JETS' },
                        ]),
                      }),
                    }),
                  };
                }
                if (selectCall === 5) {
                  // Only 2 pieces in lot
                  return {
                    where: jest.fn().mockReturnValue({
                      orderBy: jest.fn().mockReturnValue({
                        for: jest.fn().mockResolvedValue([
                          { id: 'p-1', piece_number: 1 },
                          { id: 'p-2', piece_number: 2 },
                        ]),
                      }),
                    }),
                  };
                }
                if (selectCall === 6) {
                  return {
                    innerJoin: jest.fn().mockReturnValue({
                      where: jest.fn().mockResolvedValue([]),
                    }),
                  };
                }
                return { where: jest.fn().mockResolvedValue([]) };
              }),
            };
          }),
        };
        return callback(mockTx);
      });

      await expect(
        service.createProgramDirect(directDto, 'user-1') // requests 4 rolls, only 2 available
      ).rejects.toThrow(ConflictException);
    });

    it('TEST G: DOUBLE ALLOCATION PREVENTION - excludes already assigned rolls from FIFO allocation', async () => {
      const insertedProgramRolls: any[] = [];
      mockDb.transaction.mockImplementation(async (callback: any) => {
        let selectCall = 0;
        const mockTx = {
          execute: jest.fn().mockResolvedValue([{ code: 'PRG-20260831-0002' }]),
          select: jest.fn().mockImplementation(() => {
            selectCall++;
            return {
              from: jest.fn().mockImplementation(() => {
                if (selectCall === 1) {
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([{ id: 'lot-uuid-1', total_received_meters: '2000.000', quality_id: 'qual-1', status: 'RECEIVED' }]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockResolvedValue([]),
                  };
                }
                if (selectCall === 3) {
                  return {
                    where: jest.fn().mockResolvedValue([{ id: 'recipe-uuid-1', quality_id: 'qual-1', status: 'ACTIVE' }]),
                  };
                }
                if (selectCall === 4) {
                  return {
                    innerJoin: jest.fn().mockReturnValue({
                      where: jest.fn().mockReturnValue({
                        orderBy: jest.fn().mockResolvedValue([
                          { sequence_no: 1, process_id: 'proc-1', required_machine_class: 'JETS' },
                        ]),
                      }),
                    }),
                  };
                }
                if (selectCall === 5) {
                  // 5 pieces total
                  return {
                    where: jest.fn().mockReturnValue({
                      orderBy: jest.fn().mockReturnValue({
                        for: jest.fn().mockResolvedValue([
                          { id: 'p-1', piece_number: 1 },
                          { id: 'p-2', piece_number: 2 },
                          { id: 'p-3', piece_number: 3 },
                          { id: 'p-4', piece_number: 4 },
                          { id: 'p-5', piece_number: 5 },
                        ]),
                      }),
                    }),
                  };
                }
                if (selectCall === 6) {
                  // p-1 and p-2 already allocated to another active program
                  return {
                    innerJoin: jest.fn().mockReturnValue({
                      where: jest.fn().mockResolvedValue([
                        { piece_id: 'p-1' },
                        { piece_id: 'p-2' },
                      ]),
                    }),
                  };
                }
                return { where: jest.fn().mockResolvedValue([]) };
              }),
            };
          }),
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockReturnValue({
              where: jest.fn().mockResolvedValue([]),
            }),
          }),
          insert: jest.fn().mockImplementation((table) => ({
            values: jest.fn().mockImplementation((val) => {
              if (Array.isArray(val)) {
                for (const item of val) {
                  if (item?.piece_id) insertedProgramRolls.push(item);
                }
              } else if (val?.piece_id) {
                insertedProgramRolls.push(val);
              }
              const mockProgram = {
                id: 'prog-uuid-11',
                program_id: 'PRG-20260831-0002',
                lot_id: directDto.lot_id,
                shade_split_id: null,
                recipe_id: directDto.recipe_id,
                assigned_shade_meters: null,
                meters_used: '400.000',
                number_of_rolls: 2,
                status: 'PENDING_ALLOTMENT',
              };
              return {
                returning: jest.fn().mockResolvedValue([mockProgram]),
              };
            }),
          })),
        };
        return callback(mockTx);
      });

      const res = await service.createProgramDirect({ ...directDto, number_of_rolls: 2, meters_used: '400.000' }, 'user-1');

      expect(insertedProgramRolls).toHaveLength(2);
      expect(insertedProgramRolls[0].piece_id).toBe('p-3'); // p-1, p-2 skipped!
      expect(insertedProgramRolls[1].piece_id).toBe('p-4');
    });

    it('TEST I: CUSTOMER/QUALITY/WEAVER VALIDATION - succeeds when customer, quality, and weaver match', async () => {
      mockDb.transaction.mockImplementation(async (callback: any) => {
        let selectCall = 0;
        const mockTx = {
          execute: jest.fn().mockResolvedValue([{ code: 'PRG-20260901-0001' }]),
          select: jest.fn().mockImplementation(() => {
            return {
              from: jest.fn().mockImplementation((table) => {
                if (table === mastersSchema.qualities) {
                  return {
                    where: jest.fn().mockResolvedValue([
                      { id: 'qual-1', quality_name: 'Cotton 60s', customer_scope: 'GLOBAL' },
                    ]),
                  };
                }
                selectCall++;
                if (selectCall === 1) {
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([{ id: 'lot-uuid-1', total_received_meters: '1000.000', customer_id: 'cust-1', quality_id: 'qual-1', weaver_id: 'weaver-1' }]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockResolvedValue([]),
                  };
                }
                if (selectCall === 3) {
                  return {
                    where: jest.fn().mockResolvedValue([{ id: 'recipe-uuid-1', customer_id: 'cust-1', quality_id: 'qual-1', weaver_id: 'weaver-1', status: 'ACTIVE' }]),
                  };
                }
                if (selectCall === 4) {
                  return {
                    innerJoin: jest.fn().mockReturnValue({
                      where: jest.fn().mockReturnValue({
                        orderBy: jest.fn().mockResolvedValue([
                          { sequence_no: 1, process_id: 'proc-1', required_machine_class: 'JETS' },
                        ]),
                      }),
                    }),
                  };
                }
                if (selectCall === 5) {
                  return {
                    where: jest.fn().mockReturnValue({
                      orderBy: jest.fn().mockReturnValue({
                        for: jest.fn().mockResolvedValue([
                          { id: 'p-1', piece_number: 1 },
                        ]),
                      }),
                    }),
                  };
                }
                if (selectCall === 6) {
                  return {
                    innerJoin: jest.fn().mockReturnValue({
                      where: jest.fn().mockResolvedValue([]),
                    }),
                  };
                }
                return { where: jest.fn().mockResolvedValue([]) };
              }),
            };
          }),
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockReturnValue({
              where: jest.fn().mockResolvedValue([]),
            }),
          }),
          insert: jest.fn().mockImplementation((table) => ({
            values: jest.fn().mockImplementation((val) => ({
              returning: jest.fn().mockResolvedValue([{
                id: 'prog-uuid-12',
                program_id: 'PRG-20260901-0001',
                lot_id: 'lot-uuid-1',
                recipe_id: 'recipe-uuid-1',
                number_of_rolls: 1,
                meters_used: '200.000',
                status: 'PENDING_ALLOTMENT',
              }]),
            })),
          })),
        };
        return callback(mockTx);
      });

      const res = await service.createProgramDirect({
        lot_id: 'lot-uuid-1',
        recipe_id: 'recipe-uuid-1',
        customer_id: 'cust-1',
        quality_id: 'qual-1',
        weaver_id: 'weaver-1',
        number_of_rolls: 1,
        meters_used: '200.000',
        expected_completion_date: '2026-09-02',
      }, 'user-1');

      expect(res.program_id).toBe('PRG-20260901-0001');
    });

    it('TEST J: CUSTOMER/QUALITY/WEAVER VALIDATION - rejects when customer does not match recipe', async () => {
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
                      for: jest.fn().mockResolvedValue([{ id: 'lot-uuid-1', total_received_meters: '1000.000', customer_id: 'cust-1', quality_id: 'qual-1' }]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockResolvedValue([]),
                  };
                }
                if (selectCall === 3) {
                  return {
                    where: jest.fn().mockResolvedValue([{ id: 'recipe-uuid-1', customer_id: 'cust-DIFFERENT', quality_id: 'qual-1', status: 'ACTIVE' }]),
                  };
                }
                return { where: jest.fn().mockResolvedValue([]) };
              }),
            };
          }),
        };
        return callback(mockTx);
      });

      await expect(
        service.createProgramDirect({
          lot_id: 'lot-uuid-1',
          recipe_id: 'recipe-uuid-1',
          customer_id: 'cust-1',
          quality_id: 'qual-1',
          number_of_rolls: 1,
          meters_used: '200.000',
          expected_completion_date: '2026-09-02',
        }, 'user-1')
      ).rejects.toThrow(ConflictException);
    });

    it('TEST K: CUSTOMER/QUALITY/WEAVER VALIDATION - rejects when selected weaver does not match recipe weaver', async () => {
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
                      for: jest.fn().mockResolvedValue([{ id: 'lot-uuid-1', total_received_meters: '1000.000', customer_id: 'cust-1', quality_id: 'qual-1', weaver_id: 'weaver-1' }]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockResolvedValue([]),
                  };
                }
                if (selectCall === 3) {
                  return {
                    where: jest.fn().mockResolvedValue([{ id: 'recipe-uuid-1', customer_id: 'cust-1', quality_id: 'qual-1', weaver_id: 'weaver-DIFFERENT', status: 'ACTIVE' }]),
                  };
                }
                return { where: jest.fn().mockResolvedValue([]) };
              }),
            };
          }),
        };
        return callback(mockTx);
      });

      await expect(
        service.createProgramDirect({
          lot_id: 'lot-uuid-1',
          recipe_id: 'recipe-uuid-1',
          customer_id: 'cust-1',
          quality_id: 'qual-1',
          weaver_id: 'weaver-1',
          number_of_rolls: 1,
          meters_used: '200.000',
          expected_completion_date: '2026-09-02',
        }, 'user-1')
      ).rejects.toThrow(ConflictException);
    });

    it('TEST L: CUSTOMER/LOT OWNERSHIP VALIDATION - rejects when selected lot belongs to a different customer', async () => {
      mockDb.transaction.mockImplementation(async (callback: any) => {
        let selectCall = 0;
        const mockTx = {
          select: jest.fn().mockImplementation(() => {
            selectCall++;
            return {
              from: jest.fn().mockImplementation(() => {
                if (selectCall === 1) {
                  // Lot belongs to cust-2
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([{ id: 'lot-uuid-1', total_received_meters: '1000.000', customer_id: 'cust-2', quality_id: 'qual-1' }]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockResolvedValue([]),
                  };
                }
                if (selectCall === 3) {
                  // Recipe belongs to cust-1
                  return {
                    where: jest.fn().mockResolvedValue([{ id: 'recipe-uuid-1', customer_id: 'cust-1', quality_id: 'qual-1', status: 'ACTIVE' }]),
                  };
                }
                return { where: jest.fn().mockResolvedValue([]) };
              }),
            };
          }),
        };
        return callback(mockTx);
      });

      await expect(
        service.createProgramDirect({
          lot_id: 'lot-uuid-1',
          recipe_id: 'recipe-uuid-1',
          customer_id: 'cust-1',
          quality_id: 'qual-1',
          number_of_rolls: 1,
          meters_used: '200.000',
          expected_completion_date: '2026-09-02',
        }, 'user-1')
      ).rejects.toThrow(ConflictException);
    });

    it('TEST M: QUALITY/LOT VALIDATION - rejects when selected lot quality differs from program quality', async () => {
      mockDb.transaction.mockImplementation(async (callback: any) => {
        let selectCall = 0;
        const mockTx = {
          select: jest.fn().mockImplementation(() => {
            selectCall++;
            return {
              from: jest.fn().mockImplementation(() => {
                if (selectCall === 1) {
                  // Lot has qual-COTTON
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([{ id: 'lot-uuid-1', total_received_meters: '1000.000', customer_id: 'cust-1', quality_id: 'qual-COTTON' }]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockResolvedValue([]),
                  };
                }
                if (selectCall === 3) {
                  // Recipe has qual-SILK
                  return {
                    where: jest.fn().mockResolvedValue([{ id: 'recipe-uuid-1', customer_id: 'cust-1', quality_id: 'qual-SILK', status: 'ACTIVE' }]),
                  };
                }
                return { where: jest.fn().mockResolvedValue([]) };
              }),
            };
          }),
        };
        return callback(mockTx);
      });

      await expect(
        service.createProgramDirect({
          lot_id: 'lot-uuid-1',
          recipe_id: 'recipe-uuid-1',
          customer_id: 'cust-1',
          quality_id: 'qual-SILK',
          number_of_rolls: 1,
          meters_used: '200.000',
          expected_completion_date: '2026-09-02',
        }, 'user-1')
      ).rejects.toThrow(ConflictException);
    });

    it('TEST N: WEAVER/LOT VALIDATION - rejects when selected lot weaver differs from program selected weaver', async () => {
      mockDb.transaction.mockImplementation(async (callback: any) => {
        let selectCall = 0;
        const mockTx = {
          select: jest.fn().mockImplementation(() => {
            selectCall++;
            return {
              from: jest.fn().mockImplementation(() => {
                if (selectCall === 1) {
                  // Lot has weaver-OTHER
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([{ id: 'lot-uuid-1', total_received_meters: '1000.000', customer_id: 'cust-1', quality_id: 'qual-1', weaver_id: 'weaver-OTHER' }]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockResolvedValue([]),
                  };
                }
                if (selectCall === 3) {
                  // Recipe has weaver-XYZ
                  return {
                    where: jest.fn().mockResolvedValue([{ id: 'recipe-uuid-1', customer_id: 'cust-1', quality_id: 'qual-1', weaver_id: 'weaver-XYZ', status: 'ACTIVE' }]),
                  };
                }
                return { where: jest.fn().mockResolvedValue([]) };
              }),
            };
          }),
        };
        return callback(mockTx);
      });

      await expect(
        service.createProgramDirect({
          lot_id: 'lot-uuid-1',
          recipe_id: 'recipe-uuid-1',
          customer_id: 'cust-1',
          quality_id: 'qual-1',
          weaver_id: 'weaver-XYZ',
          number_of_rolls: 1,
          meters_used: '200.000',
          expected_completion_date: '2026-09-02',
        }, 'user-1')
      ).rejects.toThrow(ConflictException);
    });

    it('TEST O: OPTIONAL WEAVER - succeeds when weaver is not provided and customer + quality match lot', async () => {
      mockDb.transaction.mockImplementation(async (callback: any) => {
        let selectCall = 0;
        const mockTx = {
          execute: jest.fn().mockResolvedValue([{ code: 'PRG-20260901-0002' }]),
          select: jest.fn().mockImplementation(() => {
            return {
              from: jest.fn().mockImplementation((table) => {
                if (table === mastersSchema.qualities) {
                  return {
                    where: jest.fn().mockResolvedValue([
                      { id: 'qual-1', quality_name: 'Cotton 60s', customer_scope: 'GLOBAL' },
                    ]),
                  };
                }
                selectCall++;
                if (selectCall === 1) {
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([{ id: 'lot-uuid-1', total_received_meters: '1000.000', customer_id: 'cust-1', quality_id: 'qual-1', weaver_id: 'weaver-any' }]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockResolvedValue([]),
                  };
                }
                if (selectCall === 3) {
                  return {
                    where: jest.fn().mockResolvedValue([{ id: 'recipe-uuid-1', customer_id: 'cust-1', quality_id: 'qual-1', status: 'ACTIVE' }]),
                  };
                }
                if (selectCall === 4) {
                  return {
                    innerJoin: jest.fn().mockReturnValue({
                      where: jest.fn().mockReturnValue({
                        orderBy: jest.fn().mockResolvedValue([
                          { sequence_no: 1, process_id: 'proc-1', required_machine_class: 'JETS' },
                        ]),
                      }),
                    }),
                  };
                }
                if (selectCall === 5) {
                  return {
                    where: jest.fn().mockReturnValue({
                      orderBy: jest.fn().mockReturnValue({
                        for: jest.fn().mockResolvedValue([
                          { id: 'p-1', piece_number: 1 },
                        ]),
                      }),
                    }),
                  };
                }
                if (selectCall === 6) {
                  return {
                    innerJoin: jest.fn().mockReturnValue({
                      where: jest.fn().mockResolvedValue([]),
                    }),
                  };
                }
                return { where: jest.fn().mockResolvedValue([]) };
              }),
            };
          }),
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockReturnValue({
              where: jest.fn().mockResolvedValue([]),
            }),
          }),
          insert: jest.fn().mockImplementation((table) => ({
            values: jest.fn().mockImplementation((val) => ({
              returning: jest.fn().mockResolvedValue([{
                id: 'prog-uuid-13',
                program_id: 'PRG-20260901-0002',
                lot_id: 'lot-uuid-1',
                recipe_id: 'recipe-uuid-1',
                number_of_rolls: 1,
                meters_used: '150.000',
                status: 'PENDING_ALLOTMENT',
              }]),
            })),
          })),
        };
        return callback(mockTx);
      });

      const res = await service.createProgramDirect({
        lot_id: 'lot-uuid-1',
        recipe_id: 'recipe-uuid-1',
        customer_id: 'cust-1',
        quality_id: 'qual-1',
        // weaver_id omitted!
        number_of_rolls: 1,
        meters_used: '150.000',
        expected_completion_date: '2026-09-02',
      }, 'user-1');

      expect(res.program_id).toBe('PRG-20260901-0002');
    });

    it('TEST H: HISTORICAL DATA COMPATIBILITY - findOne returns shadeSplit data when shade_split_id is present', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              leftJoin: jest.fn().mockReturnValue({
                leftJoin: jest.fn().mockReturnValue({
                  leftJoin: jest.fn().mockReturnValue({
                    leftJoin: jest.fn().mockReturnValue({
                      leftJoin: jest.fn().mockReturnValue({
                        where: jest.fn().mockResolvedValue([{
                          program: { id: 'hist-prog-1', program_id: 'PRG-HIST-01', assigned_shade_meters: '1200.000', shade_split_id: 'split-hist-1' },
                          lot: { id: 'lot-1' },
                          shadeSplit: { id: 'split-hist-1', shade_code: 'NAVY-01', allocated_meters: '1200.000' },
                          recipe: { id: 'recipe-1', recipe_id: 'RCP-01' },
                          customer: { company_name: 'ABC Corp' },
                          weaver: null,
                          quality: { quality_name: 'Cotton 40s' },
                          color: { color_name: 'Navy Blue' },
                        }]),
                      }),
                    }),
                  }),
                }),
              }),
            }),
          }),
        }),
      }).mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue([]),
            }),
          }),
        }),
      }).mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          innerJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue([]),
            }),
          }),
        }),
      });

      const res = await service.findOne('hist-prog-1');
      expect(res.id).toBe('hist-prog-1');
      expect(res.assigned_shade_meters).toBe('1200.000');
      expect(res.shadeSplit?.shade_code).toBe('NAVY-01');
      expect(res.rolls).toEqual([]);
    });
  });

  describe('getProgramHistory', () => {
    it('should throw NotFoundException if program does not exist', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      await expect(service.getProgramHistory('invalid-id')).rejects.toThrow(NotFoundException);
    });

    it('should return chronological history with enriched user and machine names', async () => {
      // 1. Program exists
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'prog-1', program_id: 'PRG-2026-0001' }]),
        }),
      })
      // 2. Steps
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue([
                { step: { id: 'step-1', sequence_no: 1 }, process: { process_name: 'Dyeing' } },
              ]),
            }),
          }),
        }),
      })
      // 3. Executions
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([
              { execution: { id: 'exec-1', program_step_id: 'step-1', machine_id: 'mach-1' }, machine: { machine_name: 'Jet Dyeing 01' } },
            ]),
          }),
        }),
      })
      // 4. Breakdowns
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([]),
          }),
        }),
      })
      // 5. All machines
      .mockReturnValueOnce({
        from: jest.fn().mockResolvedValue([
          { id: 'mach-1', machine_name: 'Jet Dyeing 01', workstation_id: 'M-01' },
          { id: 'mach-2', machine_name: 'Jet Dyeing 02', workstation_id: 'M-02' },
        ]),
      })
      // 6. Users
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockResolvedValue([
            { id: 'user-1', username: 'raj_patel', employeeName: 'Raj Patel' },
            { id: 'user-2', username: 'mill_master', employeeName: 'Mill Master' },
          ]),
        }),
      })
      // 7. Audit logs
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockResolvedValue([
              {
                id: 'log-1',
                action: 'PROGRAM_CREATED',
                user_id: 'user-2',
                created_at: new Date('2026-08-31T09:00:00Z'),
                entity_type: 'programs',
                entity_id: 'prog-1',
                new_data: { programId: 'prog-1' },
              },
              {
                id: 'log-2',
                action: 'MACHINE_ALLOCATED',
                user_id: 'user-2',
                created_at: new Date('2026-08-31T09:15:00Z'),
                entity_type: 'process_executions',
                entity_id: 'exec-1',
                new_data: { programId: 'prog-1', programStepId: 'step-1', machineId: 'mach-1' },
              },
              {
                id: 'log-3',
                action: 'EXECUTION_STARTED',
                user_id: 'user-1',
                created_at: new Date('2026-08-31T09:20:00Z'),
                entity_type: 'process_executions',
                entity_id: 'exec-1',
                new_data: { programId: 'prog-1', programStepId: 'step-1', machineId: 'mach-1' },
              },
            ]),
          }),
        }),
      });

      const res = await service.getProgramHistory('prog-1');
      expect(res.program.id).toBe('prog-1');
      expect(res.steps).toHaveLength(1);
      expect(res.history).toHaveLength(3);
      expect(res.history[0].action).toBe('PROGRAM_CREATED');
      expect(res.history[0].userName).toBe('Mill Master');
      expect(res.history[1].action).toBe('MACHINE_ALLOCATED');
      expect(res.history[1].machineName).toBe('Jet Dyeing 01');
      expect(res.history[2].action).toBe('EXECUTION_STARTED');
      expect(res.history[2].userName).toBe('Raj Patel');
    });
  });

  describe('Customer Scoping Program Validation', () => {
    it('should reject direct program creation if quality is CUSTOMER_SPECIFIC and not assigned to program customer', async () => {
      mockDb.transaction.mockImplementation(async (callback: any) => {
        let selectCall = 0;
        const mockTx = {
          execute: jest.fn().mockResolvedValue([{ code: 'PRG-20260902-0001' }]),
          select: jest.fn().mockImplementation(() => ({
            from: jest.fn().mockImplementation((table) => {
              if (table === mastersSchema.qualities) {
                return {
                  where: jest.fn().mockResolvedValue([
                    { id: 'qual-specific-1', quality_name: 'Specific Silk', customer_scope: 'CUSTOMER_SPECIFIC' },
                  ]),
                };
              }
              if (table === mastersSchema.quality_customers) {
                return {
                  where: jest.fn().mockResolvedValue([]), // No matching assignment
                };
              }
              selectCall++;
              if (selectCall === 1) {
                return {
                  where: jest.fn().mockReturnValue({
                    for: jest.fn().mockResolvedValue([
                      { id: 'lot-1', customer_id: 'cust-unauthorized', quality_id: 'qual-specific-1', total_received_meters: '1000.000' },
                    ]),
                  }),
                };
              }
              if (selectCall === 2) {
                return { where: jest.fn().mockResolvedValue([]) };
              }
              if (selectCall === 3) {
                return {
                  where: jest.fn().mockResolvedValue([
                    { id: 'recipe-1', customer_id: 'cust-unauthorized', quality_id: 'qual-specific-1', status: 'ACTIVE' },
                  ]),
                };
              }
              return { where: jest.fn().mockResolvedValue([]) };
            }),
          })),
        };
        return callback(mockTx);
      });

      await expect(
        service.createProgramDirect(
          {
            lot_id: 'lot-1',
            recipe_id: 'recipe-1',
            customer_id: 'cust-unauthorized',
            quality_id: 'qual-specific-1',
            number_of_rolls: 1,
            meters_used: '100.000',
            expected_completion_date: '2026-09-10',
          },
          'user-1'
        )
      ).rejects.toThrow(ConflictException);
    });
  });
});
