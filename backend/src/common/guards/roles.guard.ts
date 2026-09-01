import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';

export function getRequiredPermissionsForRequest(method: string, url: string): string[] {
  const cleanUrl = url.split('?')[0].replace(/\/+$/, '');
  const m = (method || 'GET').toUpperCase();

  // 1. Lab Trials
  if (cleanUrl.match(/\/lab-trials\/[^\/]+\/(submit|submit-for-approval|resubmit)$/i)) return ['lab:submit'];
  if (cleanUrl.match(/\/lab-trials\/[^\/]+\/(approve|reject)$/i)) return ['lab:approve'];
  if (cleanUrl.match(/\/lab-trials\/[^\/]+\/duplicate$/i)) return ['lab:create'];
  if (cleanUrl.match(/\/lab-trials\/[^\/]+\/steps/i)) {
    if (m === 'GET') return ['lab:read'];
    if (m === 'POST') return ['lab:create', 'lab:update'];
    if (m === 'PUT' || m === 'PATCH') return ['lab:update'];
    if (m === 'DELETE') return ['lab:delete', 'lab:update'];
  }
  if (cleanUrl.match(/\/lab-trials(\/[^\/]+)?$/i)) {
    if (m === 'GET') return ['lab:read'];
    if (m === 'POST') return ['lab:create'];
    if (m === 'PUT' || m === 'PATCH') return ['lab:update'];
    if (m === 'DELETE') return ['lab:delete'];
  }

  // 2. Recipes
  if (cleanUrl.match(/\/recipes\/[^\/]+\/duplicate$/i)) return ['recipes:create', 'lab:create'];
  if (cleanUrl.match(/\/recipes(\/[^\/]+)?$/i)) {
    if (m === 'GET') return ['recipes:read', 'lab:read'];
    if (m === 'POST') return ['recipes:create'];
    if (m === 'PUT' || m === 'PATCH') return ['recipes:update'];
    if (m === 'DELETE') return ['recipes:delete'];
  }

  // 3. Planning & Kanban
  if (cleanUrl.match(/\/planning\/(allocate|deallocate)$/i)) return ['planning:allocate', 'kanban:manage'];
  if (cleanUrl.match(/\/planning\/reroute$/i)) return ['planning:reroute', 'breakdowns:manage'];
  if (cleanUrl.match(/\/planning(\/kanban)?$/i)) return ['planning:read', 'kanban:read'];

  // 4. Execution Workstation
  if (cleanUrl.match(/\/executions\/[^\/]+\/(start|resume)$/i)) return ['execution:start', 'execution:execute'];
  if (cleanUrl.match(/\/executions\/[^\/]+\/complete$/i)) return ['execution:complete', 'execution:execute'];
  if (cleanUrl.match(/\/executions(\/[^\/]+)?$/i)) {
    if (m === 'GET') return ['execution:read'];
    if (m === 'POST') return ['execution:start', 'execution:execute'];
  }

  // 5. Breakdowns
  if (cleanUrl.match(/\/breakdowns\/[^\/]+\/reroute$/i)) return ['breakdowns:manage', 'planning:reroute'];
  if (cleanUrl.match(/\/breakdowns\/[^\/]+\/resolve$/i)) return ['breakdowns:manage'];
  if (cleanUrl.match(/\/breakdowns(\/[^\/]+)?$/i)) {
    if (m === 'GET') return ['breakdowns:read'];
    if (m === 'POST') return ['breakdowns:create'];
  }

  // 6. Programs
  if (cleanUrl.match(/\/programs\/[^\/]+\/history$/i)) return ['programs:history', 'programs:read'];
  if (cleanUrl.match(/\/programs(\/[^\/]+)?$/i)) {
    if (m === 'GET') return ['programs:read'];
    if (m === 'POST') return ['programs:create'];
    if (m === 'PUT' || m === 'PATCH') return ['programs:update'];
    if (m === 'DELETE') return ['programs:delete'];
  }

  // 7. QC
  if (cleanUrl.match(/\/qc\/[^\/]+\/release$/i) || cleanUrl.match(/\/qc\/override$/i)) return ['qc:release'];
  if (cleanUrl.match(/\/qc(\/[^\/]+)?$/i)) {
    if (m === 'GET') return ['qc:read'];
    if (m === 'POST') return ['qc:create'];
  }

  // 8. Inward Lots
  if (cleanUrl.match(/\/inward-lots\/[^\/]+\/shade-splits/i)) return ['inward:shade_split', 'inward:create'];
  if (cleanUrl.match(/\/inward-lots\/[^\/]+\/pieces/i)) {
    if (m === 'GET') return ['inward:read', 'inwarding:read'];
    if (m === 'POST') return ['inward:create', 'inwarding:create'];
    if (m === 'PUT' || m === 'PATCH') return ['inward:update'];
    if (m === 'DELETE') return ['inward:delete'];
  }
  if (cleanUrl.match(/\/inward-lots(\/[^\/]+)?$/i)) {
    if (m === 'GET') return ['inward:read', 'inwarding:read'];
    if (m === 'POST') return ['inward:create', 'inwarding:create'];
    if (m === 'PUT' || m === 'PATCH') return ['inward:update'];
    if (m === 'DELETE') return ['inward:delete'];
  }

  // 9. Store & Chemicals Requisitions
  if (cleanUrl.match(/\/store\/fulfill$/i)) return ['store:fulfill', 'chemicals:fulfill'];
  if (cleanUrl.match(/\/store\/requisitions$/i)) return ['store:request', 'chemicals:request'];
  if (cleanUrl.match(/\/store(\/[^\/]+)?$/i)) return ['store:read', 'chemicals:read'];

  // 10. Masters - Customers
  if (cleanUrl.match(/\/customers(\/[^\/]+)?$/i)) {
    if (m === 'GET') return ['customers:read', 'masters:read'];
    if (m === 'POST') return ['customers:create', 'masters:create'];
    if (m === 'PUT') return ['customers:update', 'masters:update'];
    if (m === 'PATCH' || m === 'DELETE') return ['customers:delete', 'masters:delete'];
  }

  // 11. Masters - Weavers
  if (cleanUrl.match(/\/weavers(\/[^\/]+)?$/i) || cleanUrl.match(/\/(loom-types|quality-ratings)/i)) {
    if (m === 'GET') return ['weavers:read', 'masters:read'];
    if (m === 'POST') return ['weavers:create', 'masters:create'];
    if (m === 'PUT') return ['weavers:update', 'masters:update'];
    if (m === 'PATCH' || m === 'DELETE') return ['weavers:delete', 'masters:delete'];
  }

  // 12. Masters - Qualities
  if (cleanUrl.match(/\/qualities(\/[^\/]+)?$/i) || cleanUrl.match(/\/fabric-types/i)) {
    if (m === 'GET') return ['qualities:read', 'masters:read'];
    if (m === 'POST') return ['qualities:create', 'masters:create'];
    if (m === 'PUT') return ['qualities:update', 'masters:update'];
    if (m === 'PATCH' || m === 'DELETE') return ['qualities:delete', 'masters:delete'];
  }

  // 13. Masters - Colors
  if (cleanUrl.match(/\/colors(\/[^\/]+)?$/i)) {
    if (m === 'GET') return ['colors:read', 'masters:read'];
    if (m === 'POST') return ['colors:create', 'masters:create'];
    if (m === 'PUT') return ['colors:update', 'masters:update'];
    if (m === 'PATCH' || m === 'DELETE') return ['colors:delete', 'masters:delete'];
  }

  // 14. Masters - Machines
  if (cleanUrl.match(/\/machines(\/[^\/]+)?$/i) || cleanUrl.match(/\/machine-classes/i)) {
    if (m === 'GET') return ['machines:read', 'masters:read'];
    if (m === 'POST') return ['machines:create', 'masters:create'];
    if (m === 'PUT') return ['machines:update', 'masters:update'];
    if (m === 'PATCH' || m === 'DELETE') return ['machines:delete', 'masters:delete'];
  }

  // 15. Masters - Chemicals
  if (cleanUrl.match(/\/chemicals(\/[^\/]+)?$/i) || cleanUrl.match(/\/chemical-units/i)) {
    if (m === 'GET') return ['chemicals:read', 'masters:read'];
    if (m === 'POST') return ['chemicals:create', 'masters:create'];
    if (m === 'PUT') return ['chemicals:update', 'masters:update'];
    if (m === 'PATCH' || m === 'DELETE') return ['chemicals:delete', 'masters:delete'];
  }

  // 16. Masters - Processes
  if (cleanUrl.match(/\/processes(\/[^\/]+)?$/i)) {
    if (m === 'GET') return ['processes:read', 'masters:read'];
    if (m === 'POST') return ['processes:create', 'masters:create'];
    if (m === 'PUT') return ['processes:update', 'masters:update'];
    if (m === 'PATCH' || m === 'DELETE') return ['processes:delete', 'masters:delete'];
  }

  // 17. Outward & Billing
  if (cleanUrl.match(/\/outward(\/[^\/]+)?$/i)) {
    if (m === 'GET') return ['outward:read', 'billing:read'];
    if (m === 'POST') return ['outward:create', 'billing:create'];
    if (m === 'PUT' || m === 'PATCH') return ['outward:update'];
  }

  // 18. HR & Payroll
  if (cleanUrl.match(/\/hr(\/[^\/]+)?$/i)) {
    if (m === 'GET') return ['hr:read'];
    if (m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE') return ['hr:manage'];
  }
  if (cleanUrl.match(/\/payroll(\/[^\/]+)?$/i)) {
    if (m === 'GET') return ['payroll:read', 'hr:read'];
    if (m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE') return ['payroll:manage', 'hr:manage'];
  }

  // 19. Users
  if (cleanUrl.match(/\/users(\/[^\/]+)?$/i)) {
    if (m === 'GET') return ['users:read'];
    if (m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE') return ['users:manage'];
  }

  // 20. Reports
  if (cleanUrl.match(/\/reports(\/[^\/]+)?$/i)) return ['reports:read'];

  return [];
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles) {
      return true;
    }

    const req = context.switchToHttp().getRequest();
    const user = req?.user;

    if (!user || !user.role) {
      throw new ForbiddenException('Insufficient permissions');
    }

    // MILL_MASTER has full access by design
    if (user.role === 'MILL_MASTER') {
      return true;
    }

    // If user has effective permissions array populated
    if (Array.isArray(user.permissions)) {
      const neededPerms = getRequiredPermissionsForRequest(req.method || 'GET', req.url || req.path || '');
      if (neededPerms.length > 0) {
        const hasPerm = neededPerms.some((p) => user.permissions.includes(p));
        if (hasPerm) {
          return true;
        }
        throw new ForbiddenException('Insufficient permissions');
      }
    }

    // Fallback to role check for backward compatibility
    if (!requiredRoles.includes(user.role)) {
      throw new ForbiddenException('Insufficient permissions');
    }

    return true;
  }
}
