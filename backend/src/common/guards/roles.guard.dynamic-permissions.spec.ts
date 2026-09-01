import { RolesGuard } from './roles.guard';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';

describe('RolesGuard - Dynamic User Permissions Tests', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = {
      getAllAndOverride: jest.fn(),
    } as unknown as Reflector;
    guard = new RolesGuard(reflector);
  });

  function createMockContext(user: any, method: string, url: string): ExecutionContext {
    return {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: jest.fn().mockReturnValue({
        getRequest: () => ({
          user,
          method,
          url,
        }),
      }),
    } as unknown as ExecutionContext;
  }

  it('TEST 2: REMOVE DEFAULT - blocks user when role normally has permission but admin removed it', () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['MILL_MASTER', 'LAB_ASSISTANT']);

    // User is LAB_ASSISTANT, but customized permissions do NOT include lab:submit
    const user = {
      userId: 'u1',
      role: 'LAB_ASSISTANT',
      permissions: ['lab:read', 'lab:create', 'lab:update'], // lab:submit removed!
    };

    const ctx = createMockContext(user, 'POST', '/lab-trials/123/submit');
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('TEST 3: ADD CUSTOM - allows user when role does not have permission but admin added it', () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['MILL_MASTER', 'PRODUCTION_PLANNER']);

    // User is LAB_ASSISTANT, but admin granted machines:read and programs:create
    const user = {
      userId: 'u2',
      role: 'LAB_ASSISTANT',
      permissions: ['lab:read', 'lab:create', 'programs:create'],
    };

    const ctx = createMockContext(user, 'POST', '/programs');
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('TEST 6: CLEAR ALL - blocks all protected endpoints when user permissions are empty', () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['MILL_MASTER', 'PRODUCTION_PLANNER']);

    // User has empty customized permissions
    const user = {
      userId: 'u3',
      role: 'PRODUCTION_PLANNER',
      permissions: [],
    };

    const ctx = createMockContext(user, 'POST', '/programs');
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('TEST 7: SELECT ALL - allows access to all actions when user has all permissions', () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['MILL_MASTER', 'PRODUCTION_PLANNER']);

    const user = {
      userId: 'u4',
      role: 'GATE_CLERK',
      permissions: ['programs:create', 'planning:allocate', 'lab:approve'],
    };

    const ctx = createMockContext(user, 'POST', '/programs');
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('TEST 15: MILL_MASTER - retains full access unconditionally', () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['MILL_MASTER']);

    const user = {
      userId: 'u5',
      role: 'MILL_MASTER',
      permissions: [],
    };

    const ctx = createMockContext(user, 'POST', '/lab-trials/123/approve');
    expect(guard.canActivate(ctx)).toBe(true);
  });
});
