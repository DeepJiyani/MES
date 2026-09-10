/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, useMemo } from 'react';
import { api } from '@/lib/api';
import { Search, CheckSquare, Square, RefreshCw, Shield, ShieldCheck, ShieldAlert } from 'lucide-react';

export interface Role {
  id: string;
  code: string;
  name: string;
  description?: string;
  default_permission_ids?: string[];
  default_permission_codes?: string[];
}

export interface Permission {
  id: string;
  code: string;
  module: string;
  action: string;
  description?: string;
}

interface PermissionsSelectorProps {
  roles: Role[];
  selectedRoleId: string;
  selectedPermissionIds: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}

export function PermissionsSelector({
  roles,
  selectedRoleId,
  selectedPermissionIds,
  onChange,
  disabled = false,
}: PermissionsSelectorProps) {
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Fetch all system permissions catalog
  useEffect(() => {
    api.get('/users/permissions')
      .then((res: any) => {
        setPermissions(res.data || []);
      })
      .catch((err: any) => {
        console.error('Failed to load permissions catalog', err);
      })
      .finally(() => setLoading(false));
  }, []);

  // Find active selected role
  const activeRole = useMemo(() => {
    return roles.find((r) => r.id === selectedRoleId);
  }, [roles, selectedRoleId]);

  const defaultRolePermIdsSet = useMemo(() => {
    return new Set(activeRole?.default_permission_ids || []);
  }, [activeRole]);

  const selectedSet = useMemo(() => {
    return new Set(selectedPermissionIds);
  }, [selectedPermissionIds]);

  // Group permissions by module
  const groupedPermissions = useMemo(() => {
    const EXCLUDED_MODULES = new Set([
      'chemical store',
      'hr & payroll',
      'quality control',
      'billing',
      'reports',
      'rework',
      'masters',
      'inwarding',
      'kanban',
    ]);

    const map: Record<string, Permission[]> = {};
    for (const p of permissions) {
      const mod = p.module || 'General';
      if (EXCLUDED_MODULES.has(mod.toLowerCase())) continue;
      if (['chemicals:fulfill', 'chemicals:request', 'execution:execute'].includes(p.code)) continue;
      if (!map[mod]) map[mod] = [];
      map[mod].push(p);
    }
    return map;
  }, [permissions]);

  // Filter permissions based on search query
  const filteredGroupedPermissions = useMemo(() => {
    if (!searchQuery.trim()) return groupedPermissions;
    const query = searchQuery.toLowerCase().trim();

    const filtered: Record<string, Permission[]> = {};
    for (const [mod, items] of Object.entries(groupedPermissions)) {
      const matched = items.filter(
        (item) =>
          mod.toLowerCase().includes(query) ||
          item.action.toLowerCase().includes(query) ||
          item.code.toLowerCase().includes(query) ||
          (item.description && item.description.toLowerCase().includes(query))
      );
      if (matched.length > 0) {
        filtered[mod] = matched;
      }
    }
    return filtered;
  }, [groupedPermissions, searchQuery]);

  // Toggle single permission
  const handleToggle = (id: string) => {
    if (disabled) return;
    const next = new Set(selectedSet);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    onChange(Array.from(next));
  };

  // Select all system permissions
  const handleSelectAll = () => {
    if (disabled) return;
    const allIds = permissions.map((p) => p.id);
    onChange(allIds);
  };

  // Clear all permissions
  const handleClearAll = () => {
    if (disabled) return;
    onChange([]);
  };

  // Reset to active role defaults
  const handleResetToRoleDefaults = () => {
    if (disabled || !activeRole?.default_permission_ids) return;
    onChange(activeRole.default_permission_ids);
  };

  // Module level toggle all
  const handleSelectModule = (moduleItems: Permission[]) => {
    if (disabled) return;
    const next = new Set(selectedSet);
    for (const item of moduleItems) {
      next.add(item.id);
    }
    onChange(Array.from(next));
  };

  const handleClearModule = (moduleItems: Permission[]) => {
    if (disabled) return;
    const next = new Set(selectedSet);
    for (const item of moduleItems) {
      next.delete(item.id);
    }
    onChange(Array.from(next));
  };

  if (loading) {
    return (
      <div className="p-6 border border-slate-200 rounded-lg bg-slate-50 text-center text-slate-500 text-xs">
        Loading permissions matrix...
      </div>
    );
  }

  const totalCount = permissions.length;
  const selectedCount = selectedSet.size;

  return (
    <div className="space-y-3 border border-slate-200 rounded-xl p-4 bg-slate-50/50 shadow-xs">
      {/* Header & Description */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">User Permissions</h3>
            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
              {selectedCount} of {totalCount} granted
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeRole ? (
              <>
                Role template: <span className="font-semibold text-slate-700">{activeRole.name}</span>
              </>
            ) : (
              'Select a role to populate baseline defaults, then customize specific permissions.'
            )}
          </p>
        </div>

        {/* Global Toolbar Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleSelectAll}
            disabled={disabled}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-white text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 transition disabled:opacity-50 cursor-pointer shadow-2xs"
          >
            <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
            Select All
          </button>
          <button
            type="button"
            onClick={handleClearAll}
            disabled={disabled}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-white text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 transition disabled:opacity-50 cursor-pointer shadow-2xs"
          >
            <Square className="w-3.5 h-3.5 text-rose-500" />
            Clear All
          </button>
          {activeRole && (
            <button
              type="button"
              onClick={handleResetToRoleDefaults}
              disabled={disabled}
              title="Reset checkboxes to the selected role's standard defaults"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 rounded-md hover:bg-blue-100 transition disabled:opacity-50 cursor-pointer shadow-2xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>
          )}
        </div>
      </div>

      {/* Search Filter */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter permissions by module or action (e.g. View, Create, Inward Lots, Weavers)..."
          className="w-full pl-8 pr-8 py-1.5 text-xs bg-white text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none shadow-2xs"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 font-bold px-1"
          >
            ✕
          </button>
        )}
      </div>

      {/* ERPNext-Style Document Permission Matrix Table */}
      <div className="overflow-x-auto bg-white rounded-lg border border-slate-200 shadow-2xs max-h-[480px] overflow-y-auto">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-100 sticky top-0 z-10">
            <tr>
              <th className="py-2 px-3 text-left font-semibold text-slate-700 uppercase tracking-wider w-44">
                Module / Document
              </th>
              <th className="py-2 px-3 text-left font-semibold text-slate-700 uppercase tracking-wider">
                Permissions &amp; Actions
              </th>
              <th className="py-2 px-3 text-right font-semibold text-slate-700 uppercase tracking-wider w-24">
                Toggle
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {Object.entries(filteredGroupedPermissions).length === 0 ? (
              <tr>
                <td colSpan={3} className="py-6 text-center text-slate-400 text-xs italic">
                  No permissions matching &ldquo;{searchQuery}&rdquo;
                </td>
              </tr>
            ) : (
              Object.entries(filteredGroupedPermissions).map(([modName, items]) => {
                const modSelectedCount = items.filter((p) => selectedSet.has(p.id)).length;
                const allModSelected = items.length > 0 && modSelectedCount === items.length;

                return (
                  <tr key={modName} className="hover:bg-slate-50/70 transition">
                    {/* Module Name & Status */}
                    <td className="py-2 px-3 align-middle">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-900 text-xs">
                          {modName}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 text-[10px] rounded font-mono font-semibold ${
                            modSelectedCount === items.length
                              ? 'bg-emerald-100 text-emerald-800'
                              : modSelectedCount > 0
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {modSelectedCount}/{items.length}
                        </span>
                      </div>
                    </td>

                    {/* Compact Permission Action Chips */}
                    <td className="py-2 px-3 align-middle">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {items.map((perm) => {
                          const isChecked = selectedSet.has(perm.id);
                          const isRoleDefault = defaultRolePermIdsSet.has(perm.id);
                          const isCustomAdded = isChecked && !isRoleDefault && activeRole;
                          const isRemovedDefault = !isChecked && isRoleDefault && activeRole;

                          return (
                            <label
                              key={perm.id}
                              title={`${perm.description || perm.action} (${perm.code})`}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-xs font-medium cursor-pointer transition select-none ${
                                isChecked
                                  ? 'bg-blue-50 border-blue-300 text-blue-900 shadow-2xs font-semibold'
                                  : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggle(perm.id)}
                                disabled={disabled}
                                className="w-3.5 h-3.5 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                              />
                              <span>{perm.action}</span>

                              {/* Subtle Status Badges */}
                              {isRoleDefault && (
                                <span title="Included in role defaults">
                                  <ShieldCheck className="w-3 h-3 text-blue-600 inline" />
                                </span>
                              )}
                              {isCustomAdded && (
                                <span className="text-[10px] font-bold text-emerald-700" title="Custom permission granted beyond role defaults">
                                  +
                                </span>
                              )}
                              {isRemovedDefault && (
                                <span title="Removed from role defaults">
                                  <ShieldAlert className="w-3 h-3 text-amber-600 inline" />
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    </td>

                    {/* Quick Module Toggle */}
                    <td className="py-2 px-3 text-right whitespace-nowrap align-middle">
                      <button
                        type="button"
                        onClick={() => (allModSelected ? handleClearModule(items) : handleSelectModule(items))}
                        disabled={disabled}
                        className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {allModSelected ? 'Clear' : 'Select All'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
