"use client";

import { useAuth } from '@/lib/auth/AuthContext';
import { Plus } from 'lucide-react';

export interface AddNewButtonProps {
  onAddNew: () => void;
  allowedRoles?: string[];
  label?: string;
  className?: string;
}

export function AddNewButton({
  onAddNew,
  allowedRoles,
  label = '+ Add New',
  className = '',
}: AddNewButtonProps) {
  const { user } = useAuth();

  // If specific roles are specified and current user's role is not included, do not render (RBAC check)
  if (allowedRoles && (!user || !allowedRoles.includes(user.role))) {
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
