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
  ShieldCheck,
  AlertTriangle,
  ChevronDown,
  LucideIcon,
  X,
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
      { href: '/inward', label: 'Inward Lots', icon: Package, roles: ['MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER'] },
      { href: '/inward/sample', label: 'Inward Sample', icon: FlaskConical, roles: ['MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER'] },
    ],
  },

  // 3. QUALITY
  {
    label: 'Quality',
    icon: ShieldCheck,
    children: [
      { href: '/lab', label: 'Lab Trials', icon: FlaskConical, roles: ['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER'] },
      { href: '/recipes', label: 'Master Recipes', icon: BookOpen, roles: ['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR'] },
    ],
  },

  // 4. PRODUCTION
  {
    label: 'Production',
    icon: Factory,
    children: [
      { href: '/programs', label: 'Programs', icon: Layers, roles: ['MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'GATE_CLERK', 'MACHINE_OPERATOR'] },
      { href: '/planning', label: 'Planning / Kanban', icon: Kanban, roles: ['MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'MACHINE_OPERATOR'] },
    ],
  },

  // 5. BREAKDOWNS & MAINTENANCE
  {
    href: '/breakdowns',
    label: 'Breakdowns & Maintenance',
    icon: AlertTriangle,
    roles: ['MILL_MASTER', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR'],
  },

  // 6. MASTERS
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

  // 7. ADMINISTRATION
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
  '/lab': ['lab:read'],
  '/recipes': ['recipes:read', 'lab:read'],
  '/programs': ['programs:read'],
  '/planning': ['planning:read', 'kanban:read'],
  '/breakdowns': ['breakdowns:read'],
  '/outward': ['outward:read', 'inward:read'],
  '/customers': ['customers:read', 'masters:read'],
  '/weavers': ['weavers:read', 'masters:read'],
  '/qualities': ['qualities:read', 'masters:read'],
  '/colors': ['colors:read', 'masters:read'],
  '/processes': ['processes:read', 'masters:read'],
  '/machines': ['machines:read', 'masters:read'],
  '/chemicals': ['chemicals:read', 'masters:read'],
  '/users': ['users:read', 'users:manage'],
};

export interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export default function Sidebar({ isOpen = false, onClose }: SidebarProps) {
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
    <>
      {/* Mobile Backdrop Overlay */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 md:hidden transition-opacity"
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Sidebar Navigation"
        className={`fixed inset-y-0 left-0 z-50 w-[17rem] bg-slate-100 text-slate-700 border-r border-slate-200 min-h-screen flex flex-col flex-shrink-0 select-none transform transition-transform duration-300 ease-in-out md:static md:translate-x-0 md:z-auto ${
          isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-200 flex-shrink-0 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Mill Master MES</h1>
            {user && (
              <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                <span>Role:</span>
                <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-semibold uppercase tracking-wider text-[10px]">
                  {user.role}
                </span>
              </p>
            )}
          </div>
          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={onClose}
            className="md:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-200 transition focus:outline-none"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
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
                  onClick={() => onClose?.()}
                  className={`flex items-center px-3 py-2 text-sm rounded-md transition-colors ${
                    active
                      ? 'bg-white text-blue-700 font-semibold shadow-xs ring-1 ring-slate-200'
                      : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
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
                      ? 'text-blue-700 bg-white/70 font-medium'
                      : isGroupOpen
                      ? 'text-slate-900 bg-slate-200/50 font-medium'
                      : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                >
                  <div className="flex items-center truncate">
                    <Icon className="w-4 h-4 mr-3 flex-shrink-0 text-slate-500" />
                    <span className="truncate">{group.label}</span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 flex-shrink-0 transition-transform duration-200 ${
                      isGroupOpen ? 'rotate-180 text-slate-600' : ''
                    }`}
                  />
                </button>

                <div
                  id={submenuId}
                  className={`mt-1 pl-4 space-y-0.5 border-l border-slate-200 ml-5 ${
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
                        onClick={() => onClose?.()}
                        className={`flex items-center px-3 py-1.5 text-xs rounded-md transition-colors ${
                          active
                            ? 'bg-white text-blue-700 font-semibold shadow-xs ring-1 ring-slate-200'
                            : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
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
      <div className="p-3 border-t border-slate-200 flex-shrink-0">
        <button
          type="button"
          onClick={() => {
            onClose?.();
            logout();
          }}
          className="flex items-center w-full px-3 py-2 text-sm text-slate-600 hover:bg-red-50 hover:text-red-700 rounded-md transition-colors font-medium"
        >
          <LogOut className="w-4 h-4 mr-3 flex-shrink-0" />
          Logout
        </button>
      </div>
    </aside>
    </>
  );
}
