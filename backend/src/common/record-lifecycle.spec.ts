import { Test, TestingModule } from '@nestjs/testing';
import { CustomersService } from '../customers/customers.service';
import { WeaversService } from '../weavers/weavers.service';
import { ColorsService } from '../colors/colors.service';
import { QualitysService } from '../qualities/qualities.service';
import { ProcesssService } from '../processes/processes.service';
import { ChemicalsService } from '../chemicals/chemicals.service';
import { MachinesService } from '../machines/machines.service';
import { LabService } from '../lab/lab.service';
import { RecipesService } from '../recipes/recipes.service';
import { InwardService } from '../inward/inward.service';
import { ProgramsService } from '../programs/programs.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import { ConflictException, BadRequestException, NotFoundException } from '@nestjs/common';

describe('System-Wide Record Lifecycle Management', () => {
  let customersService: CustomersService;
  let weaversService: WeaversService;
  let colorsService: ColorsService;
  let qualitiesService: QualitysService;
  let processesService: ProcesssService;
  let chemicalsService: ChemicalsService;
  let machinesService: MachinesService;
  let labService: LabService;
  let recipesService: RecipesService;
  let inwardService: InwardService;
  let programsService: ProgramsService;

  let mockAuditService: any;
  let mockPlanningGateway: any;

  beforeEach(async () => {
    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
    };
    mockPlanningGateway = {
      emitToRoom: jest.fn(),
    };
  });

  describe('Customer Lifecycle', () => {
    it('should deactivate active customer', async () => {
      const mockDb: any = {
        transaction: jest.fn(async (cb) => {
          const fakeTx = {
            select: jest.fn().mockReturnValue({
              from: jest.fn().mockReturnValue({
                where: jest.fn().mockResolvedValue([{ id: 'c-1', is_active: true }]),
              }),
            }),
            update: jest.fn().mockReturnValue({
              set: jest.fn().mockReturnValue({
                where: jest.fn().mockReturnValue({
                  returning: jest.fn().mockResolvedValue([{ id: 'c-1', is_active: false }]),
                }),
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

      customersService = module.get<CustomersService>(CustomersService);
      const res = await customersService.deactivate('c-1', 'user-1');
      expect(res.is_active).toBe(false);
      expect(mockAuditService.logTx).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ action: 'DEACTIVATE_CUSTOMER' }));
    });

    it('should reactivate deactivated customer', async () => {
      const mockDb: any = {
        transaction: jest.fn(async (cb) => {
          const fakeTx = {
            select: jest.fn().mockReturnValue({
              from: jest.fn().mockReturnValue({
                where: jest.fn().mockResolvedValue([{ id: 'c-1', is_active: false }]),
              }),
            }),
            update: jest.fn().mockReturnValue({
              set: jest.fn().mockReturnValue({
                where: jest.fn().mockReturnValue({
                  returning: jest.fn().mockResolvedValue([{ id: 'c-1', is_active: true }]),
                }),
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

      customersService = module.get<CustomersService>(CustomersService);
      const res = await customersService.reactivate('c-1', 'user-1');
      expect(res.is_active).toBe(true);
      expect(mockAuditService.logTx).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ action: 'REACTIVATE_CUSTOMER' }));
    });

    it('should block customer deletion when referenced by inward lots or recipes', async () => {
      const mockDb: any = {
        transaction: jest.fn(async (cb) => {
          const fakeTx = {
            select: jest.fn().mockImplementation(() => ({
              from: jest.fn().mockReturnValue({
                where: jest.fn().mockImplementation(() => {
                  return Promise.resolve([{ id: 'lot-1' }]);
                }),
              }),
            })),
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

      customersService = module.get<CustomersService>(CustomersService);
      await expect(customersService.remove('c-1', 'user-1')).rejects.toThrow(ConflictException);
    });

    it('should allow customer deletion when 0 references exist', async () => {
      const mockDb: any = {
        transaction: jest.fn(async (cb) => {
          let callCount = 0;
          const fakeTx = {
            select: jest.fn().mockImplementation(() => ({
              from: jest.fn().mockReturnValue({
                where: jest.fn().mockImplementation(() => {
                  callCount++;
                  if (callCount === 1) {
                    return Promise.resolve([{ id: 'c-1', customer_code: 'CUST-000001' }]);
                  }
                  return Promise.resolve([]); // 0 refs
                }),
              }),
            })),
            delete: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                returning: jest.fn().mockResolvedValue([{ id: 'c-1' }]),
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

      customersService = module.get<CustomersService>(CustomersService);
      const res = await customersService.remove('c-1', 'user-1');
      expect(res.success).toBe(true);
      expect(mockAuditService.logTx).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ action: 'DELETE_CUSTOMER' }));
    });
  });

  describe('Machine Lifecycle', () => {
    it('should deactivate IDLE machine to INACTIVE', async () => {
      const mockDb: any = {
        transaction: jest.fn(async (cb) => {
          const fakeTx = {
            select: jest.fn().mockReturnValue({
              from: jest.fn().mockReturnValue({
                where: jest.fn().mockResolvedValue([{ id: 'm-1', status: 'IDLE', version: 1 }]),
              }),
            }),
            update: jest.fn().mockReturnValue({
              set: jest.fn().mockReturnValue({
                where: jest.fn().mockReturnValue({
                  returning: jest.fn().mockResolvedValue([{ id: 'm-1', status: 'INACTIVE', is_operational: false }]),
                }),
              }),
            }),
          };
          return await cb(fakeTx);
        }),
      };

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          MachinesService,
          { provide: DRIZZLE, useValue: mockDb },
          { provide: AuditService, useValue: mockAuditService },
        ],
      }).compile();

      machinesService = module.get<MachinesService>(MachinesService);
      const res = await machinesService.deactivate('m-1', 'user-1');
      expect(res.status).toBe('INACTIVE');
      expect(res.is_operational).toBe(false);
    });

    it('should reject deactivation if machine is RUNNING', async () => {
      const mockDb: any = {
        transaction: jest.fn(async (cb) => {
          const fakeTx = {
            select: jest.fn().mockReturnValue({
              from: jest.fn().mockReturnValue({
                where: jest.fn().mockResolvedValue([{ id: 'm-1', status: 'RUNNING', version: 1 }]),
              }),
            }),
          };
          return await cb(fakeTx);
        }),
      };

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          MachinesService,
          { provide: DRIZZLE, useValue: mockDb },
          { provide: AuditService, useValue: mockAuditService },
        ],
      }).compile();

      machinesService = module.get<MachinesService>(MachinesService);
      await expect(machinesService.deactivate('m-1', 'user-1')).rejects.toThrow(ConflictException);
    });

    it('should reactivate INACTIVE machine to IDLE', async () => {
      const mockDb: any = {
        transaction: jest.fn(async (cb) => {
          const fakeTx = {
            select: jest.fn().mockReturnValue({
              from: jest.fn().mockReturnValue({
                where: jest.fn().mockResolvedValue([{ id: 'm-1', status: 'INACTIVE', version: 1 }]),
              }),
            }),
            update: jest.fn().mockReturnValue({
              set: jest.fn().mockReturnValue({
                where: jest.fn().mockReturnValue({
                  returning: jest.fn().mockResolvedValue([{ id: 'm-1', status: 'IDLE', is_operational: true }]),
                }),
              }),
            }),
          };
          return await cb(fakeTx);
        }),
      };

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          MachinesService,
          { provide: DRIZZLE, useValue: mockDb },
          { provide: AuditService, useValue: mockAuditService },
        ],
      }).compile();

      machinesService = module.get<MachinesService>(MachinesService);
      const res = await machinesService.reactivate('m-1', 'user-1');
      expect(res.status).toBe('IDLE');
      expect(res.is_operational).toBe(true);
    });
  });

  describe('Recipe Lifecycle', () => {
    it('should deactivate ACTIVE recipe to INACTIVE', async () => {
      const mockDb: any = {
        transaction: jest.fn(async (cb) => {
          const fakeTx = {
            select: jest.fn().mockReturnValue({
              from: jest.fn().mockReturnValue({
                where: jest.fn().mockResolvedValue([{ id: 'r-1', status: 'ACTIVE' }]),
              }),
            }),
            update: jest.fn().mockReturnValue({
              set: jest.fn().mockReturnValue({
                where: jest.fn().mockReturnValue({
                  returning: jest.fn().mockResolvedValue([{ id: 'r-1', status: 'INACTIVE' }]),
                }),
              }),
            }),
          };
          return await cb(fakeTx);
        }),
      };

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          RecipesService,
          { provide: DRIZZLE, useValue: mockDb },
          { provide: AuditService, useValue: mockAuditService },
          { provide: PlanningGateway, useValue: mockPlanningGateway },
        ],
      }).compile();

      recipesService = module.get<RecipesService>(RecipesService);
      const res = await recipesService.deactivateRecipe('r-1', 'user-1');
      expect(res.status).toBe('INACTIVE');
    });

    it('should reactivate INACTIVE recipe to ACTIVE', async () => {
      const mockDb: any = {
        transaction: jest.fn(async (cb) => {
          const fakeTx = {
            select: jest.fn().mockReturnValue({
              from: jest.fn().mockReturnValue({
                where: jest.fn().mockResolvedValue([{ id: 'r-1', status: 'INACTIVE' }]),
              }),
            }),
            update: jest.fn().mockReturnValue({
              set: jest.fn().mockReturnValue({
                where: jest.fn().mockReturnValue({
                  returning: jest.fn().mockResolvedValue([{ id: 'r-1', status: 'ACTIVE' }]),
                }),
              }),
            }),
          };
          return await cb(fakeTx);
        }),
      };

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          RecipesService,
          { provide: DRIZZLE, useValue: mockDb },
          { provide: AuditService, useValue: mockAuditService },
          { provide: PlanningGateway, useValue: mockPlanningGateway },
        ],
      }).compile();

      recipesService = module.get<RecipesService>(RecipesService);
      const res = await recipesService.reactivateRecipe('r-1', 'user-1');
      expect(res.status).toBe('ACTIVE');
    });
  });
});
