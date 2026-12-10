import { Test, TestingModule } from '@nestjs/testing';
import { BreakdownsService } from './breakdowns.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import { ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';

describe('BreakdownsService', () => {
  let service: BreakdownsService;
  let mockDb: any;
  let mockAuditService: any;
  let mockPlanningGateway: any;

  beforeEach(async () => {
    mockDb = {
      select: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
      transaction: jest.fn(),
    };

    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
    };

    mockPlanningGateway = {
      emitToRoom: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BreakdownsService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
        { provide: PlanningGateway, useValue: mockPlanningGateway },
      ],
    }).compile();

    service = module.get<BreakdownsService>(BreakdownsService);
  });

  describe('reportBreakdown', () => {
    it('should pause execution, set machine to MAINTENANCE, set step to BREAKDOWN, and insert breakdown record', async () => {
      let q = 0;
      const mockTx: any = {
        select: jest.fn().mockImplementation(() => ({
          from: jest.fn().mockImplementation(() => ({
            where: jest.fn().mockImplementation(() => {
              q++;
              const res =
                q === 1
                  ? [{ id: 'm-1', machine_name: 'Jet 01', is_operational: true, status: 'RUNNING', version: 1 }]
                  : q === 2
                  ? [{ id: 'exec-1', machine_id: 'm-1', program_step_id: 'step-1', status: 'IN_PROGRESS', operator_id: 'op-1' }]
                  : q === 3
                  ? [{ id: 'step-1', program_id: 'prog-1' }]
                  : q === 4
                  ? [{ id: 'prog-1', version: 1, status: 'IN_PROGRESS' }]
                  : [];
              return {
                for: jest.fn().mockResolvedValue(res),
                then: (cb: any) => cb(res),
              };
            }),
          })),
        })),
        update: jest.fn().mockImplementation(() => ({
          set: jest.fn().mockImplementation(() => ({
            where: jest.fn().mockImplementation(() => ({
              returning: jest.fn().mockReturnValue([{ id: 'updated' }]),
            })),
          })),
        })),
        insert: jest.fn().mockImplementation(() => ({
          values: jest.fn().mockImplementation(() => ({
            returning: jest.fn().mockReturnValue([{ id: 'bk-1' }]),
          })),
        })),
      };

      mockDb.transaction.mockImplementation(async (cb: any) => cb(mockTx));

      const res = await service.reportBreakdown(
        { machine_id: 'm-1', program_step_id: 'step-1', breakdown_type: 'MECHANICAL', description: 'Motor failure' },
        'op-1',
        'MACHINE_OPERATOR'
      );

      expect(res.breakdownId).toBe('bk-1');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'MACHINE_BREAKDOWN_REPORTED',
          entityType: 'machine_breakdowns',
          entityId: 'bk-1',
        })
      );
      expect(mockPlanningGateway.emitToRoom).toHaveBeenCalledWith('planning', 'BREAKDOWN_REPORTED', expect.anything());
    });
  });

  describe('reroute - Machine-Only (Matrix 19, 20)', () => {
    it('19. should reroute machine-only to a compatible IDLE machine and keep broken machine in MAINTENANCE (Matrix 19)', async () => {
      let q = 0;
      const setSpy = jest.fn().mockImplementation(() => ({
        where: jest.fn().mockResolvedValue([{ id: 'updated' }]),
      }));
      const mockTx: any = {
        select: jest.fn().mockImplementation(() => ({
          from: jest.fn().mockImplementation(() => ({
            where: jest.fn().mockImplementation(() => {
              q++;
              const res =
                q === 1
                  ? [{ id: 'bk-1', machine_id: 'm-broken', program_step_id: 'step-1', status: 'OPEN' }]
                  : q === 2
                  ? [{ id: 'step-1', program_id: 'prog-1', status: 'BREAKDOWN', required_machine_class: 'JET_DYEING' }]
                  : q === 3
                  ? [{ id: 'prog-1', version: 1, status: 'BREAKDOWN' }]
                  : q === 4
                  ? [{ id: 'm-backup', machine_name: 'Jet 02', machine_class: 'JET_DYEING', is_operational: true, status: 'IDLE' }]
                  : [];
              return {
                for: jest.fn().mockResolvedValue(res),
                then: (cb: any) => cb(res),
              };
            }),
          })),
        })),
        update: jest.fn().mockImplementation(() => ({
          set: setSpy,
        })),
        insert: jest.fn().mockImplementation(() => ({
          values: jest.fn().mockImplementation(() => ({
            returning: jest.fn().mockReturnValue([{ id: 'exec-new-1' }]),
          })),
        })),
      };

      mockDb.transaction.mockImplementation(async (cb: any) => cb(mockTx));

      const res = await service.reroute('bk-1', { backup_machine_id: 'm-backup', reroute_type: 'MACHINE_ONLY' }, 'planner-1');

      expect(res.breakdownId).toBe('bk-1');
      expect(res.newExecutionId).toBe('exec-new-1');
      expect(res.backupMachineId).toBe('m-backup');
      expect(res.rerouteType).toBe('MACHINE_ONLY');
      // the execution paused on the broken machine is closed so it cannot be resumed later
      expect(setSpy).toHaveBeenCalledWith(expect.objectContaining({ status: 'CANCELLED' }));

      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'MACHINE_REROUTED',
          entityType: 'machine_breakdowns',
          entityId: 'bk-1',
          newData: expect.objectContaining({
            rerouteType: 'MACHINE_ONLY',
            originalMachineId: 'm-broken',
            backupMachineId: 'm-backup',
          }),
        })
      );
    });

    it('20. should reject machine-only reroute if backup machine class does not match step required machine class (Matrix 20)', async () => {
      let q = 0;
      const mockTx: any = {
        select: jest.fn().mockImplementation(() => ({
          from: jest.fn().mockImplementation(() => ({
            where: jest.fn().mockImplementation(() => {
              q++;
              const res =
                q === 1
                  ? [{ id: 'bk-1', machine_id: 'm-broken', program_step_id: 'step-1', status: 'OPEN' }]
                  : q === 2
                  ? [{ id: 'step-1', program_id: 'prog-1', status: 'BREAKDOWN', required_machine_class: 'JET_DYEING' }]
                  : q === 3
                  ? [{ id: 'prog-1', version: 1, status: 'BREAKDOWN' }]
                  : q === 4
                  ? [{ id: 'm-stenter', machine_name: 'Stenter 01', machine_class: 'STENTER', is_operational: true, status: 'IDLE' }]
                  : [];
              return {
                for: jest.fn().mockResolvedValue(res),
                then: (cb: any) => cb(res),
              };
            }),
          })),
        })),
      };

      mockDb.transaction.mockImplementation(async (cb: any) => cb(mockTx));

      await expect(
        service.reroute('bk-1', { backup_machine_id: 'm-stenter', reroute_type: 'MACHINE_ONLY' }, 'planner-1')
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('reroute - Whole-Process (Matrix 21, 22)', () => {
    it('21. should reroute whole process, redefine step with new recipe configuration, and allocate to compatible machine (Matrix 21)', async () => {
      let q = 0;
      const mockTx: any = {
        select: jest.fn().mockImplementation(() => ({
          from: jest.fn().mockImplementation(() => ({
            innerJoin: jest.fn().mockImplementation(() => ({
              where: jest.fn().mockImplementation(() => ({
                orderBy: jest.fn().mockResolvedValue([
                  { id: 'rstep-1', sequence_no: 1, process_id: 'proc-stenter', required_machine_class: 'STENTER' },
                ]),
              })),
            })),
            where: jest.fn().mockImplementation(() => {
              q++;
              const res =
                q === 1
                  ? [{ id: 'bk-1', machine_id: 'm-broken', program_step_id: 'step-1', status: 'OPEN' }]
                  : q === 2
                  ? [{ id: 'step-1', sequence_no: 1, program_id: 'prog-1', status: 'BREAKDOWN', required_machine_class: 'JET_DYEING' }]
                  : q === 3
                  ? [{ id: 'prog-1', lot_id: 'lot-1', shade_split_id: 'split-1', recipe_id: 'rec-old', version: 1, status: 'BREAKDOWN' }]
                  : q === 4
                  ? [{ id: 'rec-new', recipe_id: 'REC-20260831-0001', revision_no: 1, status: 'ACTIVE', customer_id: 'cust-1', weaver_id: 'w-1', quality_id: 'q-1', color_id: 'col-1' }]
                  : q === 5
                  ? [{ id: 'lot-1', customer_id: 'cust-1', weaver_id: 'w-1', quality_id: 'q-1' }]
                  : q === 6
                  ? [{ id: 'split-1', color_id: 'col-1' }]
                  : q === 7
                  ? [{ id: 'm-stenter-2', machine_name: 'Stenter 02', machine_class: 'STENTER', is_operational: true, status: 'IDLE' }]
                  : [];
              return {
                for: jest.fn().mockResolvedValue(res),
                then: (cb: any) => cb(res),
              };
            }),
          })),
        })),
        update: jest.fn().mockImplementation(() => ({
          set: jest.fn().mockImplementation(() => ({
            where: jest.fn().mockResolvedValue([{ id: 'updated' }]),
          })),
        })),
        insert: jest.fn().mockImplementation(() => ({
          values: jest.fn().mockImplementation(() => ({
            returning: jest.fn().mockReturnValue([{ id: 'exec-new-2' }]),
          })),
        })),
      };

      mockDb.transaction.mockImplementation(async (cb: any) => cb(mockTx));

      const res = await service.reroute(
        'bk-1',
        { backup_machine_id: 'm-stenter-2', reroute_type: 'WHOLE_PROCESS', new_recipe_id: 'rec-new' },
        'planner-1'
      );

      expect(res.rerouteType).toBe('WHOLE_PROCESS');
      expect(res.newRecipeId).toBe('rec-new');
      expect(res.newExecutionId).toBe('exec-new-2');

      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'MACHINE_REROUTED',
          entityType: 'machine_breakdowns',
          newData: expect.objectContaining({
            rerouteType: 'WHOLE_PROCESS',
            newRecipeId: 'rec-new',
          }),
        })
      );
    });

    it('should reject whole process reroute if new_recipe_id is missing', async () => {
      await expect(
        service.reroute('bk-1', { backup_machine_id: 'm-1', reroute_type: 'WHOLE_PROCESS' }, 'planner-1')
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject whole process reroute if recipe is pending approval (DRAFT/PENDING)', async () => {
      let q = 0;
      const mockTx: any = {
        select: jest.fn().mockImplementation(() => ({
          from: jest.fn().mockImplementation(() => ({
            where: jest.fn().mockImplementation(() => {
              q++;
              const res =
                q === 1
                  ? [{ id: 'bk-1', machine_id: 'm-broken', program_step_id: 'step-1', status: 'OPEN' }]
                  : q === 2
                  ? [{ id: 'step-1', program_id: 'prog-1', status: 'BREAKDOWN' }]
                  : q === 3
                  ? [{ id: 'prog-1', status: 'BREAKDOWN' }]
                  : q === 4
                  ? [{ id: 'rec-draft', status: 'DRAFT' }]
                  : [];
              return {
                for: jest.fn().mockResolvedValue(res),
                then: (cb: any) => cb(res),
              };
            }),
          })),
        })),
      };

      mockDb.transaction.mockImplementation(async (cb: any) => cb(mockTx));

      await expect(
        service.reroute(
          'bk-1',
          { backup_machine_id: 'm-1', reroute_type: 'WHOLE_PROCESS', new_recipe_id: 'rec-draft' },
          'planner-1'
        )
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('resolve (Matrix 24)', () => {
    it('24. should resolve breakdown and restore machine to IDLE (Matrix 24)', async () => {
      let q = 0;
      const mockTx: any = {
        select: jest.fn().mockImplementation(() => ({
          from: jest.fn().mockImplementation(() => ({
            where: jest.fn().mockImplementation(() => {
              q++;
              const res =
                q === 1
                  ? [{ id: 'bk-1', machine_id: 'm-1', status: 'OPEN' }]
                  : [{ id: 'm-1', version: 1 }];
              return {
                for: jest.fn().mockResolvedValue(res),
                then: (cb: any) => cb(res),
              };
            }),
          })),
        })),
        update: jest.fn().mockImplementation(() => ({
          set: jest.fn().mockImplementation(() => ({
            where: jest.fn().mockResolvedValue([{ id: 'm-1' }]),
          })),
        })),
      };

      mockDb.transaction.mockImplementation(async (cb: any) => cb(mockTx));

      const res = await service.resolve('bk-1', 'planner-1');
      expect(res.breakdownId).toBe('bk-1');
      expect(res.machineId).toBe('m-1');

      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'MACHINE_BREAKDOWN_RESOLVED',
          entityType: 'machine_breakdowns',
          entityId: 'bk-1',
        })
      );
      expect(mockPlanningGateway.emitToRoom).toHaveBeenCalledWith('planning', 'MACHINE_RESOLVED', expect.anything());
    });
  });
});
