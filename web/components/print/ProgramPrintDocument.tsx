/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { PrintHeader } from './PrintHeader';
import { PrintFooter } from './PrintFooter';
import { RecipeProcessHierarchyPrint } from './RecipeProcessHierarchyPrint';
import { Sparkles, Layers } from 'lucide-react';

export interface ProgramPrintDocumentProps {
  program: any;
}

export function ProgramPrintDocument({ program }: ProgramPrintDocumentProps) {
  const [effectiveRecipe, setEffectiveRecipe] = useState<any>(null);
  const [loadingRecipe, setLoadingRecipe] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (!program?.id) return;
    let isMounted = true;
    setLoadingRecipe(true);

    api.get(`/programs/${program.id}/effective-recipe`)
      .then((res) => {
        if (isMounted) {
          setEffectiveRecipe(res.data);
          setError('');
        }
      })
      .catch((err) => {
        if (isMounted) {
          console.warn('Failed to load effective recipe for print:', err);
          setError('Could not load effective program recipe. Showing fallback program data.');
        }
      })
      .finally(() => {
        if (isMounted) {
          setLoadingRecipe(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [program?.id]);

  if (!program) return null;

  const isCustomized = Boolean(
    program.is_recipe_customized || effectiveRecipe?.is_customized
  );

  const formattedCompletionDate = program.expected_completion_date
    ? new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date(program.expected_completion_date))
    : 'Not Specified';

  const statusBadgeClass =
    program.status === 'COMPLETED'
      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
      : program.status === 'IN_PROGRESS' || program.status === 'ALLOCATED'
      ? 'bg-blue-100 text-blue-900 border-blue-300'
      : program.status === 'BLOCKED'
      ? 'bg-red-100 text-red-900 border-red-300'
      : 'bg-amber-100 text-amber-900 border-amber-300';

  const processesToRender = effectiveRecipe?.processes || [];
  const stepsToRender = effectiveRecipe?.steps || [];

  return (
    <div className="flex flex-col justify-between min-h-[inherit]">
      <div>
        {/* Header */}
        <PrintHeader
          documentTitle="PRODUCTION PROGRAM RUN SHEET"
          documentNumber={program.program_id || 'PRG'}
          status={program.status}
          statusBadgeClass={statusBadgeClass}
          subtitle={`Production Job Card — Priority: ${program.priority ?? 0}`}
        />

        {/* Program Specifications / Metadata Grid */}
        <div className="mb-3 p-2.5 border border-slate-300 rounded bg-slate-50/50 print-avoid-break">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Customer</span>
              <span className="font-bold text-slate-900 truncate block">
                {program.customer?.company_name || 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Weaver</span>
              <span className="font-bold text-slate-900 truncate block">
                {program.weaver?.weaver_name || program.lot?.weaver_name || 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Fabric Quality</span>
              <span className="font-bold text-slate-900 truncate block">
                {program.quality?.quality_name || program.lot?.quality_name || 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Shade / Color</span>
              <span className="font-bold text-purple-900 truncate block">
                {program.shadeSplit?.shade_code || program.color?.color_name || 'N/A'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs pt-2 mt-2 border-t border-slate-200">
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Inward Lot #</span>
              <span className="font-mono font-bold text-slate-900">
                {program.lot?.lot_number || program.lot?.lot_id || 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Quantity Used</span>
              <span className="font-bold font-mono text-slate-900">
                {program.meters_used
                  ? `${parseFloat(program.meters_used).toLocaleString(undefined, { minimumFractionDigits: 1 })} m`
                  : program.assigned_shade_meters
                  ? `${parseFloat(program.assigned_shade_meters).toLocaleString(undefined, { minimumFractionDigits: 1 })} m`
                  : 'N/A'}
                {program.number_of_rolls && (
                  <span className="text-slate-500 font-normal ml-1">
                    ({program.number_of_rolls} Takas)
                  </span>
                )}
              </span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Expected Date</span>
              <span className="font-semibold text-slate-800">{formattedCompletionDate}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Assigned Recipe</span>
              <span className="font-mono font-bold text-indigo-900">
                {program.recipe?.recipe_id || effectiveRecipe?.recipe_id || 'N/A'}
              </span>
            </div>
            {program.total_water_liters && (
              <div>
                <span className="text-slate-500 uppercase font-semibold text-[9px] block">Total Water</span>
                <span className="font-mono font-bold text-cyan-800">
                  {parseFloat(program.total_water_liters).toLocaleString(undefined, { minimumFractionDigits: 1 })} L
                </span>
              </div>
            )}
            {program.total_fabric_weight_kg && (
              <div>
                <span className="text-slate-500 uppercase font-semibold text-[9px] block">Fabric Weight</span>
                <span className="font-mono font-bold text-indigo-800">
                  {parseFloat(program.total_fabric_weight_kg).toLocaleString(undefined, { minimumFractionDigits: 1 })} Kg
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Recipe Customization Indicator Banner */}
        <div className="mb-3 print-avoid-break">
          {isCustomized ? (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded text-xs text-amber-900 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px] text-amber-950">
                <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                <span>Program-Specific Recipe Customization Active</span>
              </div>
              <p className="text-[11px] text-amber-800">
                This program was executed with customized instance parameters. The effective recipe parameters below represent the actual values used for this run.
              </p>
              {Array.isArray(effectiveRecipe?.modified_parameters) && effectiveRecipe.modified_parameters.length > 0 && (
                <div className="pt-1.5 border-t border-amber-200">
                  <span className="text-[10px] font-bold uppercase text-amber-900 block mb-1">
                    Modified Parameters ({effectiveRecipe.modified_parameters.length}):
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {effectiveRecipe.modified_parameters.map((param: any, pIdx: number) => (
                      <div
                        key={pIdx}
                        className="bg-white/90 px-2 py-1 rounded border border-amber-200 text-[11px] flex items-center justify-between"
                      >
                        <span className="font-medium text-slate-800 truncate pr-2">
                          {param.chemical_name || param.color_name || param.process_name || param.parameter} ({param.parameter}):
                        </span>
                        <span className="font-mono font-bold text-amber-950 shrink-0">
                          {String(param.master_value ?? '')} &rarr; {String(param.custom_value ?? '')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700 flex items-center justify-between">
              <div>
                <strong>Execution Recipe:</strong> Standard Master Recipe (
                <span className="font-mono">{program.recipe?.recipe_id || 'MASTER'}</span>)
              </div>
              <span className="text-[10px] uppercase font-semibold text-slate-500">
                Unmodified Master Standard
              </span>
            </div>
          )}
        </div>

        {/* Assigned Whole Rolls Table (if present) */}
        {program.rolls && program.rolls.length > 0 && (
          <div className="mb-5 print-avoid-break">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              Assigned Takas ({program.rolls.length})
            </h4>
            <table className="min-w-full text-xs border border-slate-300 divide-y divide-slate-200">
              <thead className="bg-slate-100 text-slate-700 text-[10px] uppercase font-semibold">
                <tr>
                  <th className="px-2 py-1 text-left">Taka #</th>
                  <th className="px-2 py-1 text-left">Barcode / Identification</th>
                  <th className="px-2 py-1 text-right">Net Weight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white font-mono">
                {program.rolls.map((roll: any) => (
                  <tr key={roll.id}>
                    <td className="px-2 py-1 font-bold text-slate-900">Taka #{roll.piece_number}</td>
                    <td className="px-2 py-1 text-slate-600">{roll.barcode}</td>
                    <td className="px-2 py-1 text-right font-bold text-slate-800">
                      {roll.net_weight_kg ? `${parseFloat(roll.net_weight_kg).toFixed(2)} kg` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Effective Recipe Process Hierarchy */}
        <div className="space-y-2 mb-6">
          <div className="border-b border-slate-300 pb-1.5 flex items-center justify-between">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">
              Effective Process Route &amp; Technical Parameters
            </h3>
            <span className="text-[10px] text-slate-500 font-mono">
              {isCustomized ? 'Effective Instance Values' : 'Master Standards'}
            </span>
          </div>

          {loadingRecipe ? (
            <div className="p-6 text-center text-slate-400 text-xs italic">
              Loading effective recipe parameters...
            </div>
          ) : error ? (
            <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded text-xs">
              {error}
            </div>
          ) : (
            <RecipeProcessHierarchyPrint
              processes={processesToRender}
              steps={stepsToRender}
              isCustomized={isCustomized}
              totalWater={program.total_water_liters}
              totalFabricWeight={program.total_fabric_weight_kg}
            />
          )}
        </div>

        {/* Program Process Execution Plan Table */}
        {program.steps && program.steps.length > 0 && (
          <div className="mb-6 print-avoid-break">
            <div className="border-b border-slate-300 pb-1.5 mb-2">
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">
                Machine Allotment &amp; Process Step Status
              </h3>
            </div>
            <table className="min-w-full text-xs border border-slate-300 divide-y divide-slate-200">
              <thead className="bg-slate-100 text-slate-700 text-[10px] uppercase font-semibold">
                <tr>
                  <th className="px-2 py-1 text-left w-12 font-mono">Seq</th>
                  <th className="px-2 py-1 text-left">Process Name</th>
                  <th className="px-2 py-1 text-left">Machine Class</th>
                  <th className="px-2 py-1 text-left">Step Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {program.steps.map((step: any, idx: number) => (
                  <tr key={step.id}>
                    <td className="px-2 py-1 font-mono font-bold text-slate-900">#{idx + 1}</td>
                    <td className="px-2 py-1 font-semibold text-slate-800">
                      {step.process_name || step.process?.process_name || 'Process'}
                      {step.process_code && (
                        <span className="ml-1 text-[10px] font-mono text-slate-400">
                          ({step.process_code})
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1 font-mono text-slate-700">
                      {step.required_machine_class || '—'}
                    </td>
                    <td className="px-2 py-1">
                      <span className="font-mono text-[10px] font-bold uppercase text-slate-700">
                        {step.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Mill Signatures and Footer */}
      <PrintFooter />
    </div>
  );
}
