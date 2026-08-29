"use client";

import React from 'react';
import { Filter } from 'lucide-react';

export interface StatusOption {
  label: string;
  value: string;
  count?: number;
}

export interface StatusFilterProps {
  value: string;
  onChange: (value: string) => void;
  options: StatusOption[];
  label?: string;
  className?: string;
}

export function StatusFilter({
  value,
  onChange,
  options,
  label = "Status",
  className = "",
}: StatusFilterProps) {
  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
        <Filter className="w-3.5 h-3.5 text-slate-400" />
        {label}:
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="text-sm font-medium border border-slate-300 rounded-md bg-white text-slate-800 px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-sm cursor-pointer hover:border-slate-400 transition"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label} {opt.count !== undefined ? `(${opt.count})` : ''}
          </option>
        ))}
      </select>
    </div>
  );
}
