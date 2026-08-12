import { Test, TestingModule } from '@nestjs/testing';
import { RolesGuard } from './roles.guard';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { QualitysController } from '../../qualities/qualities.controller';
import { CustomersController } from '../../customers/customers.controller';

describe('Master Data RBAC Matrix Tests', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesGuard,
        {
          provide: Reflector,
          useValue: {
            getAllAndOverride: jest.fn((key, targets) => {
              // Extract metadata if needed or return mock value
              return null;
            }),
          },
        },
      ],
    }).compile();

    guard = module.get<RolesGuard>(RolesGuard);
    reflector = module.get<Reflector>(Reflector);
  });

  const createMockContext = (role: string, requiredRoles: string[]): ExecutionContext => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(requiredRoles);
    return {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: jest.fn().mockReturnValue({
        getRequest: () => ({ user: { role } }),
      }),
    } as unknown as ExecutionContext;
  };

  it('should allow MILL_MASTER to create Qualities', () => {
    const ctx = createMockContext('MILL_MASTER', ['MILL_MASTER']);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('should REJECT GATE_CLERK from creating Qualities (HTTP 403)', () => {
    const ctx = createMockContext('GATE_CLERK', ['MILL_MASTER']);
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('should ALLOW GATE_CLERK to create Customers', () => {
    const ctx = createMockContext('GATE_CLERK', ['MILL_MASTER', 'GATE_CLERK']);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('should REJECT MACHINE_OPERATOR from reading Master Data (HTTP 403)', () => {
    const ctx = createMockContext('MACHINE_OPERATOR', [
      'MILL_MASTER',
      'GATE_CLERK',
      'LAB_ASSISTANT',
      'PRODUCTION_PLANNER',
      'DISPATCH_BILLING',
      'HR_ADMIN',
    ]);
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('should ALLOW LAB_ASSISTANT to read Master Data', () => {
    const ctx = createMockContext('LAB_ASSISTANT', [
      'MILL_MASTER',
      'GATE_CLERK',
      'LAB_ASSISTANT',
      'PRODUCTION_PLANNER',
      'DISPATCH_BILLING',
      'HR_ADMIN',
    ]);
    expect(guard.canActivate(ctx)).toBe(true);
  });
});
