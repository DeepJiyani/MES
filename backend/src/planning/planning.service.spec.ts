import { Test, TestingModule } from '@nestjs/testing';
import { PlanningService } from './planning.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import { ConflictException, NotFoundException } from '@nestjs/common';

describe('PlanningService', () => {
  let service: PlanningService;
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
      select: jest.fn(),
      transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlanningService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
        { provide: PlanningGateway, useValue: mockPlanningGateway },
      ],
    }).compile();

    service = module.get<PlanningService>(PlanningService);
  });

  describe('getKanbanState', () => {
    it('should return machines columns with active executions and pending queue with left joins', async () => {
      let selectCount = 0;
      mockDb.select.mockImplementation(() => {
        selectCount++;
        return {
          from: jest.fn().mockImplementation(() => {
            if (selectCount === 1) {
              // machines
              return {
                orderBy: jest.fn().mockResolvedValue([
                  { id: 'm-1', machine_name: 'Stenter 1', machine_class: 'STENTER', is_operational: true, status: 'IDLE' },
                  { id: 'm-2', machine_name: 'Jet 1', machine_class: 'JET_DYEING', is_operational: true, status: 'IDLE' },
                ]),
              };
            }
            if (selectCount === 2) {
              // active executions
              return {
                innerJoin: jest.fn().mockReturnThis(),
                leftJoin: jest.fn().mockReturnThis(),
                where: jest.fn().mockResolvedValue([
                  {
                    execution: { id: 'exec-1', machine_id: 'm-1', status: 'ALLOCATED' },
                    step: { id: 'step-1' },
                    program: { id: 'prog-1', program_id: 'PRG-001', assigned_shade_meters: '500.000', recipe_id: null },
                    process: { process_name: 'Stentering' },
                    shadeSplit: { shade_code: 'NAVY-01' },
                    lot: { id: 'lot-1' },
                    customer: { company_name: 'Acme Textiles' },
                    weaver: null,
                    quality: null,
                    color: null,
                    recipe: null,
                  },
                ]),
              };
            }
            if (selectCount === 3) {
              // pending queue
              return {
                innerJoin: jest.fn().mockReturnThis(),
                leftJoin: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnValue({
                  orderBy: jest.fn().mockResolvedValue([
                    {
                      step: { id: 'step-2', status: 'PENDING_ALLOTMENT', required_machine_class: 'JET_DYEING' },
                      program: { id: 'prog-2', program_id: 'PRG-002', priority: 1, assigned_shade_meters: '300.000', recipe_id: null },
                      process: { process_name: 'Dyeing' },
                      shadeSplit: { shade_code: 'RED-01' },
                      lot: null,
                      customer: null,
                      weaver: null,
                      quality: null,
                      color: null,
                      recipe: null,
                    },
                  ]),
                }),
              };
            }
            if (selectCount === 4) {
              // breakdowns
              return {
                where: jest.fn().mockResolvedValue([]),
              };
            }
            if (selectCount === 5) {
              // all processes
              return {
                where: jest.fn().mockReturnValue({
                  orderBy: jest.fn().mockResolvedValue([
                    { id: 'proc-1', process_name: 'Stentering', required_machine_class: 'STENTER' },
                  ]),
                }),
              };
            }
            return { orderBy: jest.fn().mockResolvedValue([]), where: jest.fn().mockResolvedValue([]) };
          }),
        };
      });

      const state = await service.getKanbanState();

      expect(state.machines).toHaveLength(2);
      expect(state.machines[0].activeExecution).toBeDefined();
      expect(state.machines[1].activeExecution).toBeNull();
      expect(state.pendingQueue).toHaveLength(1);
      expect(state.pendingQueue[0].program.program_id).toBe('PRG-002');
    });
  });

  describe('allocateMachine', () => {
    const allocateDto = {
      program_step_id: 'step-uuid-1',
      machine_id: 'machine-uuid-1',
    };

    it('should allocate machine in transaction, update step and program status, log audit, and emit event', async () => {
      mockDb.transaction.mockImplementation(async (callback: any) => {
        let selectCall = 0;
        const mockTx = {
          select: jest.fn().mockImplementation(() => {
            selectCall++;
            return {
              from: jest.fn().mockImplementation(() => {
                if (selectCall === 1) {
                  // program step lock
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([
                        {
                          id: allocateDto.program_step_id,
                          program_id: 'prog-uuid-1',
                          status: 'PENDING_ALLOTMENT',
                          required_machine_class: 'STENTER',
                        },
                      ]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  // machine lock
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([
                        {
                          id: allocateDto.machine_id,
                          machine_class: 'STENTER',
                          is_operational: true,
                          status: 'IDLE',
                        },
                      ]),
                    }),
                  };
                }
                if (selectCall === 3) {
                  // active execution check
                  return {
                    where: jest.fn().mockReturnValue({
                      limit: jest.fn().mockResolvedValue([]), // No active executions
                    }),
                  };
                }
                if (selectCall === 4) {
                  // program lookup for optimistic locking
                  return {
                    where: jest.fn().mockResolvedValue([
                      {
                        id: 'prog-uuid-1',
                        status: 'PENDING_ALLOTMENT',
                        version: 1,
                      },
                    ]),
                  };
                }
                return { where: jest.fn().mockResolvedValue([]) };
              }),
            };
          }),
          insert: jest.fn().mockReturnValue({
            values: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([
                {
                  id: 'exec-uuid-1',
                  program_step_id: allocateDto.program_step_id,
                  machine_id: allocateDto.machine_id,
                  status: 'ALLOCATED',
                },
              ]),
            }),
          }),
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                returning: jest.fn().mockResolvedValue([
                  {
                    id: 'prog-uuid-1',
                    status: 'ALLOCATED',
                    version: 2,
                  },
                ]),
              }),
            }),
          }),
        };

        return callback(mockTx);
      });

      const result = await service.allocateMachine(allocateDto, 'user-uuid-1');

      expect(result.execution.status).toBe('ALLOCATED');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'MACHINE_ALLOCATED',
          entityType: 'process_executions',
        })
      );
      expect(mockPlanningGateway.emitToRoom).toHaveBeenCalledWith(
        'planning',
        'MACHINE_ALLOCATED',
        expect.objectContaining({
          executionId: 'exec-uuid-1',
          machineId: allocateDto.machine_id,
        })
      );
    });

    it('should throw ConflictException (HTTP 409) if step is in PENDING or already ALLOCATED', async () => {
      mockDb.transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          select: jest.fn().mockReturnValue({
            from: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                for: jest.fn().mockResolvedValue([
                  {
                    id: allocateDto.program_step_id,
                    program_id: 'prog-uuid-1',
                    status: 'PENDING', // Future step
                    required_machine_class: 'STENTER',
                  },
                ]),
              }),
            }),
          }),
        };
        return callback(mockTx);
      });

      await expect(service.allocateMachine(allocateDto, 'user-uuid-1')).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException (HTTP 409) if machine has active execution', async () => {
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
                        { id: allocateDto.program_step_id, program_id: 'prog-uuid-1', status: 'PENDING_ALLOTMENT', required_machine_class: 'STENTER' },
                      ]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([
                        { id: allocateDto.machine_id, machine_class: 'STENTER', is_operational: true, status: 'IDLE' },
                      ]),
                    }),
                  };
                }
                if (selectCall === 3) {
                  // Machine already has active execution
                  return {
                    where: jest.fn().mockReturnValue({
                      limit: jest.fn().mockResolvedValue([{ id: 'existing-exec', status: 'ALLOCATED' }]),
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

      await expect(service.allocateMachine(allocateDto, 'user-uuid-1')).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException (HTTP 409) if machine class mismatches', async () => {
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
                        { id: allocateDto.program_step_id, program_id: 'prog-uuid-1', status: 'PENDING_ALLOTMENT', required_machine_class: 'STENTER' },
                      ]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([
                        { id: allocateDto.machine_id, machine_class: 'JET_DYEING', is_operational: true, status: 'IDLE' },
                      ]),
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

      await expect(service.allocateMachine(allocateDto, 'user-uuid-1')).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException (RECIPE_PENDING_APPROVAL) if program status is PENDING_RECIPE_APPROVAL', async () => {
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
                        {
                          id: allocateDto.program_step_id,
                          program_id: 'prog-uuid-1',
                          status: 'PENDING_ALLOTMENT',
                          required_machine_class: 'STENTER',
                        },
                      ]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([
                        {
                          id: allocateDto.machine_id,
                          machine_class: 'STENTER',
                          is_operational: true,
                          status: 'IDLE',
                        },
                      ]),
                    }),
                  };
                }
                if (selectCall === 3) {
                  return {
                    where: jest.fn().mockReturnValue({
                      limit: jest.fn().mockResolvedValue([]),
                    }),
                  };
                }
                if (selectCall === 4) {
                  return {
                    where: jest.fn().mockResolvedValue([
                      {
                        id: 'prog-uuid-1',
                        status: 'PENDING_RECIPE_APPROVAL',
                        version: 1,
                      },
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

      await expect(service.allocateMachine(allocateDto, 'user-uuid-1')).rejects.toThrow(
        new ConflictException('RECIPE_PENDING_APPROVAL')
      );
    });

    it('should throw ConflictException (MACHINE_UNAVAILABLE) if machine status is not IDLE', async () => {
      for (const nonIdleStatus of ['RUNNING', 'MAINTENANCE', 'INACTIVE']) {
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
                          { id: allocateDto.program_step_id, program_id: 'prog-uuid-1', status: 'PENDING_ALLOTMENT', required_machine_class: 'STENTER' },
                        ]),
                      }),
                    };
                  }
                  if (selectCall === 2) {
                    return {
                      where: jest.fn().mockReturnValue({
                        for: jest.fn().mockResolvedValue([
                          { id: allocateDto.machine_id, machine_class: 'STENTER', is_operational: true, status: nonIdleStatus },
                        ]),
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

        await expect(service.allocateMachine(allocateDto, 'user-uuid-1')).rejects.toThrow(
          new ConflictException('MACHINE_UNAVAILABLE')
        );
      }
    });

    it('should throw ConflictException (MACHINE_UNAVAILABLE) if machine is_operational is false', async () => {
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
                        { id: allocateDto.program_step_id, program_id: 'prog-uuid-1', status: 'PENDING_ALLOTMENT', required_machine_class: 'STENTER' },
                      ]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([
                        { id: allocateDto.machine_id, machine_class: 'STENTER', is_operational: false, status: 'IDLE' },
                      ]),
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

      await expect(service.allocateMachine(allocateDto, 'user-uuid-1')).rejects.toThrow(
        new ConflictException('MACHINE_UNAVAILABLE')
      );
    });
  });

  describe('deallocateMachine', () => {
    const deallocateDto = {
      execution_id: 'exec-uuid-1',
    };

    it('should cancel allocated execution, revert step to PENDING_ALLOTMENT, update program with optimistic lock, log audit, and emit event', async () => {
      mockDb.transaction.mockImplementation(async (callback: any) => {
        let selectCall = 0;
        let updateCallCount = 0;
        const mockTx = {
          select: jest.fn().mockImplementation(() => {
            selectCall++;
            return {
              from: jest.fn().mockImplementation(() => {
                if (selectCall === 1) {
                  // execution lookup
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([
                        {
                          id: deallocateDto.execution_id,
                          program_step_id: 'step-uuid-1',
                          machine_id: 'machine-uuid-1',
                          status: 'ALLOCATED',
                        },
                      ]),
                    }),
                  };
                }
                if (selectCall === 2) {
                  // step lookup
                  return {
                    where: jest.fn().mockReturnValue({
                      for: jest.fn().mockResolvedValue([
                        { id: 'step-uuid-1', program_id: 'prog-uuid-1', status: 'ALLOCATED' },
                      ]),
                    }),
                  };
                }
                if (selectCall === 3) {
                  // program lookup
                  return {
                    where: jest.fn().mockResolvedValue([
                      { id: 'prog-uuid-1', status: 'ALLOCATED', version: 2 },
                    ]),
                  };
                }
                return { where: jest.fn().mockResolvedValue([]) };
              }),
            };
          }),
          update: jest.fn().mockImplementation(() => {
            updateCallCount++;
            return {
              set: jest.fn().mockReturnValue({
                where: jest.fn().mockReturnValue({
                  returning: jest.fn().mockImplementation(() => {
                    if (updateCallCount === 1) {
                      return [
                        {
                          id: deallocateDto.execution_id,
                          program_step_id: 'step-uuid-1',
                          machine_id: 'machine-uuid-1',
                          status: 'CANCELLED',
                          completed_at: new Date(),
                        },
                      ];
                    }
                    if (updateCallCount === 2) {
                      return [
                        {
                          id: 'step-uuid-1',
                          program_id: 'prog-uuid-1',
                          status: 'PENDING_ALLOTMENT',
                        },
                      ];
                    }
                    return [
                      {
                        id: 'prog-uuid-1',
                        status: 'PENDING_ALLOTMENT',
                        version: 3,
                      },
                    ];
                  }),
                }),
              }),
            };
          }),
        };

        return callback(mockTx);
      });

      const result = await service.deallocateMachine(deallocateDto, 'user-uuid-1');

      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'MACHINE_DEALLOCATED',
          entityType: 'process_executions',
          entityId: deallocateDto.execution_id,
        })
      );
      expect(mockPlanningGateway.emitToRoom).toHaveBeenCalledWith(
        'planning',
        'MACHINE_DEALLOCATED',
        expect.objectContaining({
          executionId: deallocateDto.execution_id,
          programId: 'prog-uuid-1',
        })
      );
    });

    it('should throw ConflictException (HTTP 409) if execution status is not ALLOCATED (e.g. IN_PROGRESS)', async () => {
      mockDb.transaction.mockImplementation(async (callback: any) => {
        const mockTx = {
          select: jest.fn().mockReturnValue({
            from: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                for: jest.fn().mockResolvedValue([
                  {
                    id: deallocateDto.execution_id,
                    program_step_id: 'step-uuid-1',
                    machine_id: 'machine-uuid-1',
                    status: 'IN_PROGRESS', // Cannot deallocate running job
                  },
                ]),
              }),
            }),
          }),
        };
        return callback(mockTx);
      });

      await expect(service.deallocateMachine(deallocateDto, 'user-uuid-1')).rejects.toThrow(ConflictException);
    });
  });
});
