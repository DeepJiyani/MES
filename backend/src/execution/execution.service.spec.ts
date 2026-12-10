import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionService } from './execution.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import { NotFoundException, ConflictException, ForbiddenException, BadRequestException } from '@nestjs/common';

describe('ExecutionService', () => {
  let service: ExecutionService;
  let mockDb: any;
  let mockAudit: any;
  let mockGateway: any;

  beforeEach(async () => {
    mockDb = {
      select: jest.fn(),
      transaction: jest.fn(async (cb) => cb(mockDb)),
      insert: jest.fn(),
      update: jest.fn(),
    };

    mockAudit = {
      logTx: jest.fn().mockResolvedValue(undefined),
    };

    mockGateway = {
      emitToRoom: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExecutionService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAudit },
        { provide: PlanningGateway, useValue: mockGateway },
      ],
    }).compile();

    service = module.get<ExecutionService>(ExecutionService);
  });

  describe('resumeStep', () => {
    it('should successfully resume a PAUSED execution when breakdown is resolved and machine is IDLE', async () => {
      let selectCount = 0;
      mockDb.select.mockImplementation(() => {
        selectCount++;
        return {
          from: jest.fn().mockImplementation(() => {
            if (selectCount === 1) {
              // 1. executionRows
              return {
                where: jest.fn().mockReturnValue({
                  for: jest.fn().mockResolvedValue([
                    { id: 'exec-1', status: 'PAUSED', machine_id: 'm-1', program_step_id: 'step-1', operator_id: 'user-1' },
                  ]),
                }),
              };
            }
            if (selectCount === 2) {
              // 2. machineRows
              return {
                where: jest.fn().mockReturnValue({
                  for: jest.fn().mockResolvedValue([
                    { id: 'm-1', status: 'IDLE', is_operational: true, version: 1 },
                  ]),
                }),
              };
            }
            if (selectCount === 3) {
              // 3. openBreakdowns (empty = resolved)
              return {
                where: jest.fn().mockResolvedValue([]),
              };
            }
            if (selectCount === 4) {
              // 4. conflictingExecutions (empty)
              return {
                where: jest.fn().mockResolvedValue([]),
              };
            }
            if (selectCount === 5) {
              // 5. stepRows
              return {
                where: jest.fn().mockReturnValue({
                  for: jest.fn().mockResolvedValue([
                    { id: 'step-1', program_id: 'prog-1', status: 'BREAKDOWN' },
                  ]),
                }),
              };
            }
            if (selectCount === 6) {
              // 6. programRows
              return {
                where: jest.fn().mockReturnValue({
                  for: jest.fn().mockResolvedValue([
                    { id: 'prog-1', status: 'BREAKDOWN', version: 2 },
                  ]),
                }),
              };
            }
            return { where: jest.fn().mockResolvedValue([]) };
          }),
        };
      });

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([
              { id: 'exec-1', status: 'IN_PROGRESS', machine_id: 'm-1', operator_id: 'user-1' },
            ]),
          }),
        }),
      });

      const result = await service.resumeStep('exec-1', 'user-1', 'MACHINE_OPERATOR');

      expect(result.id).toBe('exec-1');
      expect(result.status).toBe('IN_PROGRESS');
      expect(mockAudit.logTx).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
        action: 'EXECUTION_RESUMED',
        entityId: 'exec-1',
      }));
      expect(mockGateway.emitToRoom).toHaveBeenCalledWith('planning', 'PROCESS_STARTED', expect.objectContaining({
        executionId: 'exec-1',
        machineId: 'm-1',
      }));
    });

    it('should reject resuming a stale PAUSED execution whose step was already rerouted/completed', async () => {
      const rows: any[][] = [
        [{ id: 'exec-old', status: 'PAUSED', machine_id: 'm-broken', program_step_id: 'step-1', operator_id: 'user-1' }],
        [{ id: 'm-broken', status: 'IDLE', is_operational: true, version: 3 }], // repaired
        [], // no open breakdowns
        [], // no conflicting executions
        [{ id: 'step-1', program_id: 'prog-1', status: 'COMPLETED' }], // finished on the backup machine
      ];
      let call = 0;
      mockDb.select.mockImplementation(() => {
        const result = rows[call++] ?? [];
        const where = jest.fn().mockReturnValue(Object.assign(Promise.resolve(result), {
          for: jest.fn().mockResolvedValue(result),
        }));
        return { from: jest.fn().mockReturnValue({ where }) };
      });

      await expect(service.resumeStep('exec-old', 'user-1', 'MACHINE_OPERATOR')).rejects.toThrow('STEP_NOT_IN_BREAKDOWN');
      expect(mockDb.update).not.toHaveBeenCalled();
    });

    it('should reject resume if execution status is not PAUSED', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            for: jest.fn().mockResolvedValue([
              { id: 'exec-1', status: 'ALLOCATED', machine_id: 'm-1', program_step_id: 'step-1' },
            ]),
          }),
        }),
      });

      await expect(service.resumeStep('exec-1', 'user-1', 'MILL_MASTER')).rejects.toThrow(ConflictException);
    });

    it('should reject resume if machine is not IDLE', async () => {
      let selectCount = 0;
      mockDb.select.mockImplementation(() => {
        selectCount++;
        return {
          from: jest.fn().mockImplementation(() => {
            if (selectCount === 1) {
              return {
                where: jest.fn().mockReturnValue({
                  for: jest.fn().mockResolvedValue([
                    { id: 'exec-1', status: 'PAUSED', machine_id: 'm-1', program_step_id: 'step-1' },
                  ]),
                }),
              };
            }
            if (selectCount === 2) {
              return {
                where: jest.fn().mockReturnValue({
                  for: jest.fn().mockResolvedValue([
                    { id: 'm-1', status: 'MAINTENANCE', is_operational: false },
                  ]),
                }),
              };
            }
            return { where: jest.fn().mockResolvedValue([]) };
          }),
        };
      });

      await expect(service.resumeStep('exec-1', 'user-1', 'MILL_MASTER')).rejects.toThrow(ConflictException);
    });

    it('should reject resume if breakdown is still OPEN', async () => {
      let selectCount = 0;
      mockDb.select.mockImplementation(() => {
        selectCount++;
        return {
          from: jest.fn().mockImplementation(() => {
            if (selectCount === 1) {
              return {
                where: jest.fn().mockReturnValue({
                  for: jest.fn().mockResolvedValue([
                    { id: 'exec-1', status: 'PAUSED', machine_id: 'm-1', program_step_id: 'step-1' },
                  ]),
                }),
              };
            }
            if (selectCount === 2) {
              return {
                where: jest.fn().mockReturnValue({
                  for: jest.fn().mockResolvedValue([
                    { id: 'm-1', status: 'IDLE', is_operational: true },
                  ]),
                }),
              };
            }
            if (selectCount === 3) {
              return {
                where: jest.fn().mockResolvedValue([
                  { id: 'bd-1', status: 'OPEN', machine_id: 'm-1' },
                ]),
              };
            }
            return { where: jest.fn().mockResolvedValue([]) };
          }),
        };
      });

      await expect(service.resumeStep('exec-1', 'user-1', 'MILL_MASTER')).rejects.toThrow(ConflictException);
    });
  });

  describe('completeStep', () => {
    it('should complete final step, directly transition program and lot to COMPLETED, emit PROGRAM_COMPLETED without QC', async () => {
      let selectCount = 0;
      mockDb.select.mockImplementation(() => {
        selectCount++;
        return {
          from: jest.fn().mockImplementation(() => {
            if (selectCount === 1) {
              return {
                where: jest.fn().mockReturnValue({
                  for: jest.fn().mockResolvedValue([
                    {
                      id: 'exec-1',
                      status: 'IN_PROGRESS',
                      operator_id: 'user-1',
                      machine_id: 'm-1',
                      program_step_id: 'step-1',
                    },
                  ]),
                }),
              };
            }
            if (selectCount === 2) {
              return {
                where: jest.fn().mockResolvedValue([
                  { id: 'step-1', program_id: 'prog-1', sequence_no: 2 },
                ]),
              };
            }
            if (selectCount === 3) {
              return {
                where: jest.fn().mockReturnValue({
                  for: jest.fn().mockResolvedValue([
                    {
                      id: 'prog-1',
                      assigned_shade_meters: '1000.000',
                      lot_id: 'lot-child-1',
                      shade_split_id: 'split-1',
                      version: 1,
                    },
                  ]),
                }),
              };
            }
            if (selectCount === 4) {
              return {
                where: jest.fn().mockReturnValue({
                  orderBy: jest.fn().mockReturnValue({
                    limit: jest.fn().mockResolvedValue([]),
                  }),
                }),
              };
            }
            if (selectCount === 5) {
              return {
                where: jest.fn().mockResolvedValue([
                  { parent_lot_id: 'lot-parent-1' },
                ]),
              };
            }
            if (selectCount === 6) {
              return {
                where: jest.fn().mockResolvedValue([
                  { status: 'COMPLETED' },
                ]),
              };
            }
            return { where: jest.fn().mockResolvedValue([]) };
          }),
        };
      });

      const updatedExecRow = { id: 'exec-1', status: 'COMPLETED' };
      const updatedProgramRow = { id: 'prog-1', status: 'COMPLETED' };

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockImplementation(() => {
            return {
              returning: jest.fn().mockResolvedValue([
                selectCount >= 4 ? updatedProgramRow : updatedExecRow,
              ]),
            };
          }),
        }),
      });

      mockDb.insert.mockReturnValue({
        values: jest.fn().mockResolvedValue([]),
      });

      const result = await service.completeStep('exec-1', 'user-1', 'MACHINE_OPERATOR', {
        input_meters: 500,
        output_meters: 495,
      });

      expect(result.status).toBe('COMPLETED');
      expect(mockAudit.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'EXECUTION_COMPLETED',
          entityId: 'exec-1',
        }),
      );
      expect(mockAudit.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'PROGRAM_COMPLETED',
          entityId: 'prog-1',
          newData: expect.objectContaining({ status: 'COMPLETED' }),
        }),
      );

      expect(mockGateway.emitToRoom).toHaveBeenCalledWith(
        'planning',
        'PROCESS_COMPLETED',
        expect.objectContaining({
          executionId: 'exec-1',
          programId: 'prog-1',
          programStatus: 'COMPLETED',
          nextStepId: null,
        }),
      );
      expect(mockGateway.emitToRoom).toHaveBeenCalledWith(
        'planning',
        'PROGRAM_COMPLETED',
        { programId: 'prog-1' },
      );
      expect(mockGateway.emitToRoom).not.toHaveBeenCalledWith(
        'planning',
        'PROGRAM_FINAL_INSPECTION',
        expect.anything(),
      );
    });

    it('should complete intermediate step, advance to next step with PENDING_ALLOTMENT and emit PROGRAM_READY_FOR_NEXT_STEP', async () => {
      let selectCount = 0;
      mockDb.select.mockImplementation(() => {
        selectCount++;
        return {
          from: jest.fn().mockImplementation(() => {
            if (selectCount === 1) {
              return {
                where: jest.fn().mockReturnValue({
                  for: jest.fn().mockResolvedValue([
                    {
                      id: 'exec-1',
                      status: 'IN_PROGRESS',
                      operator_id: 'user-1',
                      machine_id: 'm-1',
                      program_step_id: 'step-1',
                    },
                  ]),
                }),
              };
            }
            if (selectCount === 2) {
              return {
                where: jest.fn().mockResolvedValue([
                  { id: 'step-1', program_id: 'prog-1', sequence_no: 1 },
                ]),
              };
            }
            if (selectCount === 3) {
              return {
                where: jest.fn().mockReturnValue({
                  for: jest.fn().mockResolvedValue([
                    {
                      id: 'prog-1',
                      assigned_shade_meters: '1000.000',
                      lot_id: 'lot-child-1',
                      version: 1,
                    },
                  ]),
                }),
              };
            }
            if (selectCount === 4) {
              return {
                where: jest.fn().mockReturnValue({
                  orderBy: jest.fn().mockReturnValue({
                    limit: jest.fn().mockResolvedValue([{ id: 'step-2', sequence_no: 2 }]),
                  }),
                }),
              };
            }
            return { where: jest.fn().mockResolvedValue([]) };
          }),
        };
      });

      const updatedProgramRow = { id: 'prog-1', status: 'PENDING_ALLOTMENT' };

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([updatedProgramRow]),
          }),
        }),
      });

      mockDb.insert.mockReturnValue({
        values: jest.fn().mockResolvedValue([]),
      });

      await service.completeStep('exec-1', 'user-1', 'MACHINE_OPERATOR', {
        input_meters: 500,
        output_meters: 495,
      });

      expect(mockAudit.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'PROGRAM_ADVANCED_TO_NEXT_STEP',
          entityId: 'prog-1',
          newData: expect.objectContaining({ status: 'PENDING_ALLOTMENT', next_step_id: 'step-2' }),
        }),
      );

      expect(mockGateway.emitToRoom).toHaveBeenCalledWith(
        'planning',
        'PROGRAM_READY_FOR_NEXT_STEP',
        { programId: 'prog-1', nextStepId: 'step-2' },
      );
    });

    it('should allow completing step with all inputs empty/optional', async () => {
      let selectCount = 0;
      mockDb.select.mockImplementation(() => {
        selectCount++;
        return {
          from: jest.fn().mockImplementation(() => {
            if (selectCount === 1) {
              return {
                where: jest.fn().mockReturnValue({
                  for: jest.fn().mockResolvedValue([
                    {
                      id: 'exec-1',
                      status: 'IN_PROGRESS',
                      operator_id: 'user-1',
                      machine_id: 'm-1',
                      program_step_id: 'step-1',
                    },
                  ]),
                }),
              };
            }
            if (selectCount === 2) {
              return {
                where: jest.fn().mockResolvedValue([
                  { id: 'step-1', program_id: 'prog-1', sequence_no: 1 },
                ]),
              };
            }
            if (selectCount === 3) {
              return {
                where: jest.fn().mockReturnValue({
                  for: jest.fn().mockResolvedValue([
                    {
                      id: 'prog-1',
                      assigned_shade_meters: '1000.000',
                      lot_id: 'lot-child-1',
                      shade_split_id: 'split-1',
                      version: 1,
                    },
                  ]),
                }),
              };
            }
            if (selectCount === 4) {
              return {
                where: jest.fn().mockReturnValue({
                  orderBy: jest.fn().mockReturnValue({
                    limit: jest.fn().mockResolvedValue([
                      { id: 'step-2', sequence_no: 2 },
                    ]),
                  }),
                }),
              };
            }
            return { where: jest.fn().mockResolvedValue([]) };
          }),
        };
      });

      let updateSetPayload: any = null;
      mockDb.update.mockReturnValue({
        set: jest.fn().mockImplementation((payload) => {
          if (!updateSetPayload) updateSetPayload = payload;
          return {
            where: jest.fn().mockImplementation(() => {
              return {
                returning: jest.fn().mockResolvedValue([
                  { id: 'exec-1', status: 'COMPLETED' },
                ]),
              };
            }),
          };
        }),
      });

      const result = await service.completeStep('exec-1', 'user-1', 'MACHINE_OPERATOR', {});
      expect(result.status).toBe('COMPLETED');
      expect(updateSetPayload.input_meters).toBeNull();
      expect(updateSetPayload.output_meters).toBeNull();
      expect(updateSetPayload.actual_temperature).toBeNull();
      expect(updateSetPayload.actual_speed).toBeNull();
      expect(updateSetPayload.notes).toBeNull();
    });
  });
});
