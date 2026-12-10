import { getRequiredPermissionsForRequest, RolesGuard } from './roles.guard';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { BASELINE_ROLE_PERMISSIONS } from '../../users/permissions.catalog';

// Regression: /lab-trials/:id/processes used to fall through to the `/processes` master-data
// rule, so Lab Assistants got 403 when building a v2 trial and Gate Clerks could read it.
describe('RolesGuard - lab trial builder routes', () => {
  const base = '/api/v1/lab-trials/11111111-1111-1111-1111-111111111111';

  it.each([
    ['GET', `${base}/processes`, ['lab:read']],
    ['POST', `${base}/processes`, ['lab:create', 'lab:update']],
    ['PUT', `${base}/processes/reorder`, ['lab:update']],
    ['PUT', `${base}/processes/p1`, ['lab:update']],
    ['DELETE', `${base}/processes/p1`, ['lab:delete', 'lab:update']],
    ['POST', `${base}/processes/p1/duplicate`, ['lab:create', 'lab:update']],
    ['POST', `${base}/processes/p1/operations`, ['lab:create', 'lab:update']],
    ['PUT', `${base}/processes/p1/operations/o1`, ['lab:update']],
    [
      'POST',
      `${base}/processes/p1/operations/o1/instructions`,
      ['lab:create', 'lab:update'],
    ],
    [
      'DELETE',
      `${base}/processes/p1/operations/o1/instructions/i1`,
      ['lab:delete', 'lab:update'],
    ],
    ['GET', `${base}/attachments`, ['lab:read']],
    ['POST', `${base}/attachments`, ['lab:create', 'lab:update']],
  ])('%s %s requires lab permissions', (method, url, expected) => {
    expect(getRequiredPermissionsForRequest(method, url)).toEqual(expected);
  });

  it('still maps the Processes master to processes:* permissions', () => {
    expect(
      getRequiredPermissionsForRequest('POST', '/api/v1/processes'),
    ).toEqual(['processes:create', 'masters:create']);
    expect(
      getRequiredPermissionsForRequest('PUT', '/api/v1/processes/abc'),
    ).toEqual(['processes:update', 'masters:update']);
  });

  function ctx(role: string, method: string, url: string): ExecutionContext {
    return {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({
          user: { role, permissions: BASELINE_ROLE_PERMISSIONS[role] },
          method,
          url,
        }),
      }),
    } as unknown as ExecutionContext;
  }

  function guardWithRoles(roles: string[]) {
    return new RolesGuard({
      getAllAndOverride: jest.fn().mockReturnValue(roles),
    } as unknown as Reflector);
  }

  it('lets a Lab Assistant add a main process to a trial', () => {
    const guard = guardWithRoles(['MILL_MASTER', 'LAB_ASSISTANT']);
    expect(
      guard.canActivate(ctx('LAB_ASSISTANT', 'POST', `${base}/processes`)),
    ).toBe(true);
  });

  it('lets a Lab Assistant load the customer and weaver pickers of the lab trial form', () => {
    const guard = guardWithRoles([
      'MILL_MASTER',
      'GATE_CLERK',
      'LAB_ASSISTANT',
      'PRODUCTION_PLANNER',
    ]);
    for (const url of [
      '/api/v1/customers?all=true',
      '/api/v1/weavers?all=true',
    ]) {
      expect(guard.canActivate(ctx('LAB_ASSISTANT', 'GET', url))).toBe(true);
    }
    expect(() =>
      guard.canActivate(ctx('LAB_ASSISTANT', 'POST', '/api/v1/customers')),
    ).toThrow(ForbiddenException);
  });

  it('does not let a Gate Clerk read lab trial processes', () => {
    const guard = guardWithRoles([
      'MILL_MASTER',
      'LAB_ASSISTANT',
      'PRODUCTION_PLANNER',
    ]);
    expect(() =>
      guard.canActivate(ctx('GATE_CLERK', 'GET', `${base}/processes`)),
    ).toThrow(ForbiddenException);
  });

  it('maps available-rolls and effective-recipe reads to the owning module', () => {
    expect(
      getRequiredPermissionsForRequest(
        'GET',
        '/api/v1/inward-lots/abc/available-rolls',
      ),
    ).toEqual(['inward:read', 'inwarding:read']);
    expect(
      getRequiredPermissionsForRequest(
        'GET',
        '/api/v1/programs/abc/effective-recipe',
      ),
    ).toEqual(['programs:read']);
  });
});
