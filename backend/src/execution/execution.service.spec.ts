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
});
