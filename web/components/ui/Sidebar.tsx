"use client";

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import { hueForPath, hueVars, SPECTRUM, SPECTRUM_SWATCH, type HueName } from '@/lib/module-colors';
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
  /** Module colour, see lib/module-colors.ts */
  hue: HueName;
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
    hue: 'lagoon',
    roles: ['MILL_MASTER', 'PRODUCTION_PLANNER', 'GATE_CLERK'],
  },

  // 2. MATERIALS & INVENTORY
  {
    label: 'Materials & Inventory',
    icon: Package,
    hue: 'sky',
    children: [
      { href: '/inward', label: 'Inward Lots', icon: Package, roles: ['MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER'] },
      { href: '/inward/sample', label: 'Inward Sample', icon: FlaskConical, roles: ['MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER'] },
    ],
  },

  // 3. QUALITY
  {
    label: 'Quality',
    icon: ShieldCheck,
    hue: 'violet',
    children: [
      { href: '/lab', label: 'Lab Trials', icon: FlaskConical, roles: ['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER'] },
      { href: '/recipes', label: 'Master Recipes', icon: BookOpen, roles: ['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR'] },
    ],
  },

  // 4. PRODUCTION
  {
    label: 'Production',
    icon: Factory,
    hue: 'indigo',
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
    hue: 'rose',
    roles: ['MILL_MASTER', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR'],
  },

  // 6. MASTERS
  {
    label: 'Masters',
    icon: Database,
    hue: 'orange',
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
    hue: 'fuchsia',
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
        className={`fixed inset-y-0 left-0 z-50 w-[17rem] bg-ink-900 text-white min-h-screen flex flex-col flex-shrink-0 select-none transform transition-transform duration-300 ease-in-out md:static md:translate-x-0 md:z-auto ${
          isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Dye spectrum band: the app's signature, one stripe per module colour */}
        <div aria-hidden="true" className="h-1 flex-shrink-0" style={{ background: SPECTRUM }} />

        {/* Header */}
        <div className="p-4 border-b border-ink-800 flex-shrink-0 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-lg ring-1 ring-white/25 flex-shrink-0"
                style={{ background: SPECTRUM_SWATCH }}
              />
              Mill Master MES
            </h1>
            {user && (
              <p className="text-xs text-gray-400 mt-1 flex items-center gap-1.5">
                <span>Role:</span>
                <span className="px-1.5 py-0.5 rounded bg-ink-800 text-blue-300 font-semibold uppercase tracking-wider text-[10px]">
                  {user.role}
                </span>
              </p>
            )}
          </div>
          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={onClose}
            className="md:hidden p-1.5 text-gray-400 hover:text-white rounded-md hover:bg-ink-800 transition focus:outline-none"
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
                  aria-current={active ? 'page' : undefined}
                  style={hueVars(group.hue)}
                  className={`relative flex items-center px-3 py-2 text-sm rounded-md transition-colors ${
                    active
                      ? 'bg-[color-mix(in_srgb,var(--hue-dark)_20%,transparent)] text-white font-semibold'
                      : 'text-gray-300 hover:bg-ink-800 hover:text-white'
                  }`}
                >
                  {active && <span aria-hidden="true" className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-[var(--hue-dark)]" />}
                  <Icon className="w-4 h-4 mr-3 flex-shrink-0 text-[var(--hue-dark)]" />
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
              <div key={group.label} className="pt-0.5" style={hueVars(group.hue)}>
                <button
                  type="button"
                  aria-expanded={isGroupOpen}
                  aria-controls={submenuId}
                  onClick={() => toggleGroup(group.label)}
                  className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-md transition-colors ${
                    hasActiveChild && !isGroupOpen
                      ? 'text-white bg-ink-800/80 font-medium'
                      : isGroupOpen
                      ? 'text-white bg-ink-800/40 font-medium'
                      : 'text-gray-300 hover:bg-ink-800 hover:text-white'
                  }`}
                >
                  <div className="flex items-center truncate">
                    <Icon className="w-4 h-4 mr-3 flex-shrink-0 text-[var(--hue-dark)]" />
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
                  className={`mt-1 pl-4 space-y-0.5 border-l border-ink-800 ml-5 ${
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
                        aria-current={active ? 'page' : undefined}
                        style={hueVars(hueForPath(child.href))}
                        className={`relative flex items-center px-3 py-1.5 text-xs rounded-md transition-colors ${
                          active
                            ? 'bg-[color-mix(in_srgb,var(--hue-dark)_20%,transparent)] text-white font-semibold'
                            : 'text-gray-300 hover:bg-ink-800 hover:text-white'
                        }`}
                      >
                        {active && <span aria-hidden="true" className="absolute -left-[17px] top-1 bottom-1 w-[3px] rounded-full bg-[var(--hue-dark)]" />}
                        <ChildIcon className={`w-3.5 h-3.5 mr-2.5 flex-shrink-0 text-[var(--hue-dark)] ${active ? '' : 'opacity-80'}`} />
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
      <div className="p-3 border-t border-ink-800 flex-shrink-0">
        <button
          type="button"
          onClick={() => {
            onClose?.();
            logout();
          }}
          className="flex items-center w-full px-3 py-2 text-sm text-gray-300 hover:bg-ink-800 hover:text-red-400 rounded-md transition-colors font-medium"
        >
          <LogOut className="w-4 h-4 mr-3 flex-shrink-0" />
          Logout
        </button>
      </div>
    </aside>
    </>
  );
}
