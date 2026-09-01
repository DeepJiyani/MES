"use client";

import { useAuth } from '@/lib/auth/AuthContext';
import { Plus } from 'lucide-react';

export interface AddNewButtonProps {
  onAddNew: () => void;
  allowedRoles?: string[];
  permission?: string | string[];
  label?: string;
  className?: string;
}

export function AddNewButton({
  onAddNew,
  allowedRoles,
  permission,
  label = '+ Add New',
  className = '',
}: AddNewButtonProps) {
  const { user, hasPermission } = useAuth();

  if (user && user.role === 'MILL_MASTER') {
    // Mill master always has access
  } else if (permission) {
    if (!hasPermission(permission)) return null;
  } else if (allowedRoles && (!user || !allowedRoles.includes(user.role))) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={onAddNew}
      className={`inline-flex items-center gap-0.5 text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer transition ${className}`}
      title={`Create and add new entity`}
    >
      <Plus className="w-3 h-3 inline-block" />
      <span>{label.replace(/^\+\s*/, '')}</span>
    </button>
  );
}
