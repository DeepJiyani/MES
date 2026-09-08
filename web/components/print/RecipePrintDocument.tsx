/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React from 'react';
import { PrintHeader } from './PrintHeader';
import { PrintFooter } from './PrintFooter';
import { RecipeProcessHierarchyPrint } from './RecipeProcessHierarchyPrint';

export interface RecipePrintDocumentProps {
  recipe: any;
}

export function RecipePrintDocument({ recipe }: RecipePrintDocumentProps) {
  if (!recipe) return null;

  const formattedApprovalDate = recipe.approved_at
    ? new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(recipe.approved_at))
    : 'Not Recorded';

  const statusBadgeClass =
    recipe.status === 'ACTIVE' || recipe.status === 'APPROVED'
      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
      : 'bg-amber-100 text-amber-900 border-amber-300';

  return (
    <div className="flex flex-col justify-between min-h-[inherit]">
      <div>
        {/* Mill Header */}
        <PrintHeader
          documentTitle="PRODUCTION RECIPE CARD"
          documentNumber={recipe.recipe_id || 'RECIPE'}
          status={recipe.status}
          statusBadgeClass={statusBadgeClass}
          subtitle={`Master Dyeing & Finishing Recipe — Revision ${recipe.revision_no ?? 1}`}
        />

        {/* Recipe Overview Metadata Grid */}
        <div className="mb-3 p-2.5 border border-slate-300 rounded bg-slate-50/50 print-avoid-break">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Customer</span>
              <span className="font-bold text-slate-900 truncate block">
                {recipe.customer_name
                  ? `${recipe.customer_name} ${recipe.customer_code ? `(${recipe.customer_code})` : ''}`
                  : 'Customer Assigned'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Weaver</span>
              <span className="font-bold text-slate-900 truncate block">
                {recipe.weaver_name
                  ? `${recipe.weaver_name} ${recipe.weaver_code ? `(${recipe.weaver_code})` : ''}`
                  : 'Weaver Assigned'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Fabric Quality</span>
              <span className="font-bold text-slate-900 truncate block">
                {recipe.quality_name
                  ? `${recipe.quality_name} ${recipe.quality_code ? `(${recipe.quality_code})` : ''}`
                  : 'Quality Assigned'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Color Master</span>
              <span className="font-bold text-purple-900 truncate block">
                {recipe.color_name
                  ? `${recipe.color_name} ${recipe.color_code ? `(${recipe.color_code})` : ''}`
                  : 'Color Assigned'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs pt-2 mt-2 border-t border-slate-200">
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Recipe Code</span>
              <span className="font-mono font-bold text-emerald-800">{recipe.recipe_id}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Revision No.</span>
              <span className="font-bold text-slate-800">Rev {recipe.revision_no ?? 1}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Approved Date</span>
              <span className="font-semibold text-slate-800">{formattedApprovalDate}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Hierarchy Architecture</span>
              <span className="font-bold text-slate-800">
                {recipe.processes && recipe.processes.length > 0 ? 'Structured v2 Route' : 'v1 Steps'}
              </span>
            </div>
          </div>
        </div>

        {/* Process Route Section */}
        <div className="space-y-1.5 mb-4">
          <div className="border-b border-slate-300 pb-1 flex items-center justify-between">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">
              {recipe.processes && recipe.processes.length > 0
                ? `Standard Process Route (${recipe.processes.length} Processes)`
                : `Process Steps (${recipe.steps?.length || 0} Steps)`}
            </h3>
            <span className="text-[9px] text-slate-500 font-mono">
              Immutable Cloned Production Standards
            </span>
          </div>

          <RecipeProcessHierarchyPrint
            processes={recipe.processes}
            steps={recipe.steps}
          />
        </div>
      </div>

      {/* Mill Signatures and Footer */}
      <PrintFooter />
    </div>
  );
}
