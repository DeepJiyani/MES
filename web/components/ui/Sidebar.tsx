/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  Users,
  Home,
  LogOut,
  Database,
  Settings,
  Palette,
  Zap,
  Wrench,
  Factory,
  Package,
  FlaskConical,
  BookOpen,
  Layers,
  Kanban,
  PlayCircle,
  ShieldCheck,
  AlertTriangle,
  Truck,
  BarChart3,
  ChevronDown,
  LucideIcon,
} from 'lucide-react';

interface SubMenuItem {
  href: string;
  label: string;
  icon: LucideIcon;
  roles: string[];
}

interface NavGroup {
  label: string;
  icon: LucideIcon;
  href?: string;
  roles?: string[];
  children?: SubMenuItem[];
}

const NAVIGATION_ITEMS: NavGroup[] = [
  // 1. DASHBOARD
  {
    href: '/dashboard',
    label: 'Dashboard',
    icon: Home,
    roles: ['MILL_MASTER', 'PRODUCTION_PLANNER', 'GATE_CLERK'],
  },

  // 2. MATERIALS & INVENTORY
  {
    label: 'Materials & Inventory',
    icon: Package,
    children: [
      { href: '/inward', label: 'Inward Lots', icon: Package, roles: ['MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'DISPATCH_BILLING'] },
      { href: '/inward/sample', label: 'Inward Sample', icon: FlaskConical, roles: ['MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'DISPATCH_BILLING'] },
      { href: '/store', label: 'Chemical Store', icon: Database, roles: ['MILL_MASTER', 'GATE_CLERK', 'MACHINE_OPERATOR', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT'] },
    ],
  },

  // 3. QUALITY
  {
    label: 'Quality',
    icon: ShieldCheck,
    children: [
      { href: '/lab', label: 'Lab Trials', icon: FlaskConical, roles: ['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER'] },
      { href: '/recipes', label: 'Master Recipes', icon: BookOpen, roles: ['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR', 'DISPATCH_BILLING'] },
      { href: '/qc', label: 'Quality Control', icon: ShieldCheck, roles: ['MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'MACHINE_OPERATOR', 'DISPATCH_BILLING'] },
    ],
  },

  // 4. PRODUCTION
  {
    label: 'Production',
    icon: Factory,
    children: [
      { href: '/programs', label: 'Programs', icon: Layers, roles: ['MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'GATE_CLERK', 'MACHINE_OPERATOR', 'DISPATCH_BILLING'] },
      { href: '/planning', label: 'Planning / Kanban', icon: Kanban, roles: ['MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'MACHINE_OPERATOR'] },
      { href: '/execution', label: 'Execution Workstation', icon: PlayCircle, roles: ['MILL_MASTER', 'MACHINE_OPERATOR', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'DISPATCH_BILLING'] },
    ],
  },

  // 5. BREAKDOWNS & MAINTENANCE
  {
    href: '/breakdowns',
    label: 'Breakdowns & Maintenance',
    icon: AlertTriangle,
    roles: ['MILL_MASTER', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR'],
  },

  // 6. DISPATCH & BILLING
  {
    href: '/outward',
    label: 'Dispatch & Billing',
    icon: Truck,
    roles: ['MILL_MASTER', 'DISPATCH_BILLING', 'HR_ADMIN', 'PRODUCTION_PLANNER', 'GATE_CLERK'],
  },

  // 7. HR & PAYROLL
  {
    label: 'HR & Payroll',
    icon: Users,
    children: [
      { href: '/hr', label: 'Employees & Attendance', icon: Users, roles: ['MILL_MASTER', 'HR_ADMIN'] },
      { href: '/payroll', label: 'Payroll', icon: Database, roles: ['MILL_MASTER', 'HR_ADMIN'] },
    ],
  },

  // 8. REPORTS
  {
    href: '/reports',
    label: 'Reports & P&L',
    icon: BarChart3,
    roles: ['MILL_MASTER'],
  },

  // 9. MASTERS
  {
    label: 'Masters',
    icon: Database,
    children: [
      { href: '/customers', label: 'Customers', icon: Database, roles: ['MILL_MASTER', 'GATE_CLERK'] },
      { href: '/weavers', label: 'Weavers', icon: Factory, roles: ['MILL_MASTER', 'GATE_CLERK'] },
      { href: '/qualities', label: 'Fabric Qualities', icon: Settings, roles: ['MILL_MASTER'] },
      { href: '/colors', label: 'Colors', icon: Palette, roles: ['MILL_MASTER'] },
      { href: '/processes', label: 'Processes', icon: Zap, roles: ['MILL_MASTER'] },
      { href: '/machines', label: 'Machines', icon: Wrench, roles: ['MILL_MASTER'] },
      { href: '/chemicals', label: 'Chemicals', icon: FlaskConical, roles: ['MILL_MASTER'] },
    ],
  },

  // 10. ADMINISTRATION
  {
    label: 'Administration',
    icon: Settings,
    children: [
      { href: '/users', label: 'User Management', icon: Users, roles: ['MILL_MASTER'] },
    ],
  },
];

const ROUTE_PERMISSIONS: Record<string, string[]> = {
  '/dashboard': ['dashboard:read'],
  '/inward': ['inward:read', 'inwarding:read'],
  '/inward/sample': ['inward:read', 'inwarding:read', 'sample:read'],
  '/store': ['store:read', 'chemicals:read'],
  '/lab': ['lab:read'],
  '/recipes': ['recipes:read', 'lab:read'],
  '/qc': ['qc:read'],
  '/programs': ['programs:read'],
  '/planning': ['planning:read', 'kanban:read'],
  '/execution': ['execution:read'],
  '/breakdowns': ['breakdowns:read'],
  '/outward': ['outward:read', 'billing:read'],
  '/hr': ['hr:read'],
  '/payroll': ['payroll:read', 'hr:read'],
  '/reports': ['reports:read'],
  '/customers': ['customers:read', 'masters:read'],
  '/weavers': ['weavers:read', 'masters:read'],
  '/qualities': ['qualities:read', 'masters:read'],
  '/colors': ['colors:read', 'masters:read'],
  '/processes': ['processes:read', 'masters:read'],
  '/machines': ['machines:read', 'masters:read'],
  '/chemicals': ['chemicals:read', 'masters:read'],
  '/users': ['users:read', 'users:manage'],
};

export default function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const isItemPermitted = useCallback(
    (item: { href?: string; roles?: string[] }): boolean => {
      if (!user) return false;
      if (user.role === 'MILL_MASTER') return true;

      if (item.href && user.permissions && Array.isArray(user.permissions)) {
        const routePerms = ROUTE_PERMISSIONS[item.href];
        if (routePerms) {
          return routePerms.some((p) => user.permissions?.includes(p));
        }
      }

      return item.roles ? item.roles.includes(user.role) : true;
    },
    [user]
  );

  const isRouteActive = useCallback((href: string) => {
    if (href === '/dashboard') {
      return pathname === '/dashboard';
    }
    if (href === '/inward') {
      return pathname === '/inward' || pathname === '/inward/new' || (pathname.startsWith('/inward/') && !pathname.startsWith('/inward/sample'));
    }
    if (href === '/inward/sample') {
      return pathname === '/inward/sample' || pathname.startsWith('/inward/sample/');
    }
    return pathname === href || pathname.startsWith(href + '/');
  }, [pathname]);

  const isGroupActive = useCallback((children?: SubMenuItem[]) => {
    if (!children) return false;
    return children.some(child => isRouteActive(child.href));
  }, [isRouteActive]);

  // Auto-expand group if a child route is active
  useEffect(() => {
    NAVIGATION_ITEMS.forEach(group => {
      if (group.children && isGroupActive(group.children)) {
        setOpenGroups(prev => ({
          ...prev,
          [group.label]: true,
        }));
      }
    });
  }, [pathname, isGroupActive]);

  const toggleGroup = (groupLabel: string) => {
    setOpenGroups(prev => ({
      ...prev,
      [groupLabel]: !prev[groupLabel],
    }));
  };

  return (
    <aside aria-label="Sidebar Navigation" className="w-64 bg-gray-900 text-white min-h-screen flex flex-col flex-shrink-0 select-none">
      {/* Header */}
      <div className="p-4 border-b border-gray-800 flex-shrink-0">
        <h1 className="text-xl font-bold tracking-tight text-white">Mill Master MES</h1>
        {user && (
          <p className="text-xs text-gray-400 mt-1 flex items-center gap-1.5">
            <span>Role:</span>
            <span className="px-1.5 py-0.5 rounded bg-gray-800 text-blue-400 font-semibold uppercase tracking-wider text-[10px]">
              {user.role}
            </span>
          </p>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto overflow-x-hidden">
        {NAVIGATION_ITEMS.map(group => {
          // Direct top-level navigation item
          if (group.href) {
            if (!isItemPermitted(group)) return null;
            const Icon = group.icon;
            const active = isRouteActive(group.href);

            return (
              <Link
                key={group.href}
                href={group.href}
                className={`flex items-center px-3 py-2 text-sm rounded-md transition-colors ${
                  active
                    ? 'bg-blue-600 text-white font-semibold shadow-xs'
                    : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 mr-3 flex-shrink-0" />
                <span className="truncate">{group.label}</span>
              </Link>
            );
          }

          // Expandable Submenu group
          if (group.children) {
            const visibleChildren = group.children.filter(
              child => isItemPermitted(child)
            );
            if (visibleChildren.length === 0) return null;

            const Icon = group.icon;
            const isGroupOpen = !!openGroups[group.label];
            const hasActiveChild = isGroupActive(visibleChildren);
            const submenuId = `submenu-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

            return (
              <div key={group.label} className="pt-0.5">
                <button
                  type="button"
                  aria-expanded={isGroupOpen}
                  aria-controls={submenuId}
                  onClick={() => toggleGroup(group.label)}
                  className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-md transition-colors ${
                    hasActiveChild && !isGroupOpen
                      ? 'text-blue-400 bg-gray-800/80 font-medium'
                      : isGroupOpen
                      ? 'text-white bg-gray-800/40 font-medium'
                      : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                  }`}
                >
                  <div className="flex items-center truncate">
                    <Icon className="w-4 h-4 mr-3 flex-shrink-0 text-gray-400" />
                    <span className="truncate">{group.label}</span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform duration-200 ${
                      isGroupOpen ? 'rotate-180 text-gray-200' : ''
                    }`}
                  />
                </button>

                <div
                  id={submenuId}
                  className={`mt-1 pl-4 space-y-0.5 border-l border-gray-800 ml-5 ${
                    isGroupOpen ? 'block' : 'hidden'
                  }`}
                >
                  {visibleChildren.map(child => {
                    const ChildIcon = child.icon;
                    const active = isRouteActive(child.href);

                    return (
                      <Link
                        key={child.href}
                        href={child.href}
                        className={`flex items-center px-3 py-1.5 text-xs rounded-md transition-colors ${
                          active
                            ? 'bg-blue-600 text-white font-semibold shadow-xs'
                            : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                        }`}
                      >
                        <ChildIcon className="w-3.5 h-3.5 mr-2.5 flex-shrink-0 opacity-75" />
                        <span className="truncate">{child.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          }

          return null;
        })}
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-gray-800 flex-shrink-0">
        <button
          type="button"
          onClick={logout}
          className="flex items-center w-full px-3 py-2 text-sm text-gray-300 hover:bg-gray-800 hover:text-red-400 rounded-md transition-colors font-medium"
        >
          <LogOut className="w-4 h-4 mr-3 flex-shrink-0" />
          Logout
        </button>
      </div>
    </aside>
  );
}
