/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
'use client';

import React from 'react';
import { calculateRecipeQuantity } from '@/lib/recipe-calc';

export interface RecipeProcessHierarchyPrintProps {
  processes?: any[];
  steps?: any[]; // legacy v1 fallback
  isCustomized?: boolean;
  totalWater?: number | string | null;
  totalFabricWeight?: number | string | null;
}

export function RecipeProcessHierarchyPrint({
  processes,
  steps,
  isCustomized,
  totalWater,
  totalFabricWeight,
}: RecipeProcessHierarchyPrintProps) {
  const hasV2 = Array.isArray(processes) && processes.length > 0;
  const hasV1 = !hasV2 && Array.isArray(steps) && steps.length > 0;

  if (!hasV2 && !hasV1) {
    return (
      <div className="p-6 text-center text-slate-400 border border-dashed border-slate-300 rounded text-xs">
        No recipe processes or operations configured for this document.
      </div>
    );
  }

  // Helper to format instruction parameters cleanly
  const renderInstructionDetail = (inst: any) => {
    const params = inst.params || {};
    const type = inst.instruction_type || '';

    switch (type) {
      case 'ADD_CHEMICAL': {
        const calc = calculateRecipeQuantity({
          dosage: params.dosage || inst.dosage,
          unit: params.unit || inst.unit || 'g/L',
          instructionType: 'ADD_CHEMICAL',
          totalWater,
          totalFabricWeight,
        });

        return (
          <div className="text-xs">
            <span className="font-semibold text-slate-900">
              {inst.chemical_name || 'Chemical'}
            </span>
            {inst.chemical_code && (
              <span className="font-mono text-slate-500 text-[11px] ml-1">
                ({inst.chemical_code})
              </span>
            )}
            <span className="font-mono font-bold text-slate-800 ml-2">
              — {calc.displayQuantity}
            </span>
          </div>
        );
      }

      case 'ADD_COLOR_DYE': {
        const calc = calculateRecipeQuantity({
          dosage: params.dosage || inst.dosage,
          unit: params.unit || inst.unit || '%',
          instructionType: 'ADD_COLOR_DYE',
          totalWater,
          totalFabricWeight,
        });

        return (
          <div className="text-xs">
            <span className="font-semibold text-purple-900">
              {inst.color_name || 'Color / Dye'}
            </span>
            {inst.color_code && (
              <span className="font-mono text-slate-500 text-[11px] ml-1">
                ({inst.color_code})
              </span>
            )}
            <span className="font-mono font-bold text-purple-900 ml-2">
              — {calc.displayQuantity}
            </span>
          </div>
        );
      }

      case 'TEMPERATURE': {
        const tempVal = params.value || params.temperature || params.temp;
        return (
          <div className="text-xs text-slate-800">
            <span>Set Temperature: </span>
            <span className="font-bold font-mono text-rose-700">
              {tempVal ? `${tempVal} ${params.unit || '°C'}` : '—'}
            </span>
            {params.duration && (
              <span className="ml-2 text-slate-600">
                (Time: <strong className="font-mono">{params.duration} {params.time_unit || 'min'}</strong>)
              </span>
            )}
          </div>
        );
      }

      case 'TEMPERATURE_RAMP':
        return (
          <div className="text-xs text-slate-800">
            <span>Ramp: </span>
            {params.start_temp && (
              <span className="font-mono font-medium">{params.start_temp}°C → </span>
            )}
            <span className="font-bold font-mono text-amber-700">{params.end_temp || '—'}°C</span>
            {params.rise_rate && (
              <span className="ml-1.5 font-mono">
                @ <strong>{params.rise_rate} {params.rate_unit || '°C/min'}</strong>
              </span>
            )}
            {params.duration && (
              <span className="ml-2 text-slate-600">
                (Time: <strong className="font-mono">{params.duration} {params.time_unit || 'min'}</strong>)
              </span>
            )}
          </div>
        );

      case 'HOLD':
        return (
          <div className="text-xs text-slate-800">
            <span>Hold Duration: </span>
            <span className="font-bold font-mono text-orange-700">
              {params.duration || '—'} {params.time_unit || params.unit || 'min'}
            </span>
            {params.temperature && (
              <span className="ml-2">
                @ <strong className="font-mono">{params.temperature}°C</strong>
              </span>
            )}
          </div>
        );

      case 'HOT_WASH':
        return (
          <div className="text-xs text-slate-800">
            <span>Hot Water Wash</span>
            {params.temperature && (
              <span className="ml-1.5">
                @ <strong className="font-mono text-rose-700">{params.temperature}°C</strong>
              </span>
            )}
            {params.duration && (
              <span className="ml-2 text-slate-600">
                (Duration: <strong className="font-mono">{params.duration} {params.time_unit || 'min'}</strong>)
              </span>
            )}
          </div>
        );

      case 'COLD_WASH':
        return (
          <div className="text-xs text-slate-800">
            <span>Cold Ambient Water Rinse</span>
            {params.duration && (
              <span className="ml-1.5 text-slate-600">
                (Duration: <strong className="font-mono">{params.duration} {params.time_unit || 'min'}</strong>)
              </span>
            )}
            {params.cycles && (
              <span className="ml-1.5 text-slate-600 font-mono">
                ({params.cycles} cycles)
              </span>
            )}
          </div>
        );

      case 'PH_CHECK': {
        let phText = 'Target Verification';
        if (params.min_ph !== undefined && params.min_ph !== null && String(params.min_ph).trim() !== '') {
          phText = params.max_ph ? `${params.min_ph} – ${params.max_ph}` : `Min ${params.min_ph}`;
        } else if (params.target_ph) {
          phText = `Target ${params.target_ph}`;
        }
        return (
          <div className="text-xs text-slate-800">
            <span>pH Check: </span>
            <span className="font-bold font-mono text-purple-800">{phText}</span>
          </div>
        );
      }

      case 'RUN':
        return (
          <div className="text-xs text-slate-800">
            <span>Circulate / Agitate: </span>
            <span className="font-bold font-mono text-emerald-700">
              {params.duration || '—'} {params.time_unit || 'min'}
            </span>
          </div>
        );

      case 'FILL':
        return (
          <div className="text-xs text-slate-800">
            <span>Fill Bath Liquor</span>
            {params.volume ? (
              <span className="font-bold font-mono text-cyan-700 ml-1.5">
                — {params.volume} {params.unit || 'L'}
              </span>
            ) : null}
          </div>
        );

      case 'DRAIN':
        return <div className="text-xs text-slate-700">Drain Bath Liquor completely</div>;

      case 'SAMPLE_CHECK':
        return (
          <div className="text-xs text-slate-800">
            <span>Swatch / Parameter Check</span>
            {params.check_type && (
              <span className="font-semibold text-slate-700 ml-1.5 capitalize">
                ({params.check_type})
              </span>
            )}
          </div>
        );

      case 'CUSTOM':
      default: {
        const entries = Object.entries(params);
        return (
          <div className="text-xs text-slate-800">
            {params.description ? (
              <span>{params.description}</span>
            ) : entries.length > 0 ? (
              <span className="font-mono text-slate-700">
                {entries.map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join(' | ')}
              </span>
            ) : (
              <span>{inst.notes || 'Action / Step instruction'}</span>
            )}
          </div>
        );
      }
    }
  };

  const formatInstructionTypeLabel = (type: string) => {
    return (type || 'ACTION').replace(/_/g, ' ');
  };

  const formatProcessName = (rawName?: string, fallbackCode?: string) => {
    const raw = rawName || fallbackCode || 'Process';
    return raw.replace(/^#?\d+\s*[-–—:]*\s*/, '').trim() || raw;
  };

  return (
    <div className="space-y-3">
      {/* V2 PROCESS ROUTE HIERARCHY */}
      {hasV2 && (
        <div className="space-y-2.5">
          {processes!.map((proc: any, pIdx: number) => {
            const operations = proc.operations || [];
            return (
              <div
                key={proc.id || pIdx}
                className="border border-slate-300 rounded bg-white overflow-hidden"
              >
                {/* 1. Main Process Header */}
                <div className="bg-slate-100 border-b border-slate-300 px-3 py-1.5 flex items-center justify-between print-avoid-break">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-xs tracking-tight uppercase">
                      {formatProcessName(proc.process_name, proc.process_code)}
                    </span>
                    {proc.process_code && (
                      <span className="font-mono text-[11px] text-slate-500">
                        [{proc.process_code}]
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {proc.required_machine_class && (
                      <span className="text-[9px] font-mono font-semibold px-1.5 py-0.2 rounded bg-white border border-slate-300 text-slate-700 uppercase">
                        Machine: {proc.required_machine_class}
                      </span>
                    )}
                    <span className="text-[10px] font-medium text-slate-500">
                      {operations.length} {operations.length === 1 ? 'Operation' : 'Operations'}
                    </span>
                  </div>
                </div>

                {proc.notes && (
                  <div className="px-3 py-1 bg-slate-50/70 border-b border-slate-200 text-[10px] text-slate-600 italic print-avoid-break">
                    <strong>Process Note:</strong> {proc.notes}
                  </div>
                )}

                {/* 2. Operations & Instructions */}
                {operations.length === 0 ? (
                  <div className="p-2.5 text-center text-xs text-slate-400 italic">
                    No operations specified for this process.
                  </div>
                ) : (
                  <div className="p-2 space-y-2">
                    {operations.map((op: any, oIdx: number) => {
                      const instructions = op.instructions || [];
                      return (
                        <div
                          key={op.id || oIdx}
                          className="print-avoid-break border border-slate-200 rounded bg-white p-2 space-y-1.5"
                        >
                          {/* Operation Title */}
                          <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-xs text-slate-700 font-mono">
                                {oIdx + 1}.
                              </span>
                              <span className="font-semibold text-xs text-slate-900">
                                {op.operation_name || `Operation #${oIdx + 1}`}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-500 font-mono">
                              {instructions.length} Action{instructions.length === 1 ? '' : 's'}
                            </span>
                          </div>

                          {op.notes && (
                            <p className="text-[11px] text-slate-500 italic pl-1">
                              {op.notes}
                            </p>
                          )}

                          {/* 3. Instructions Table */}
                          {instructions.length > 0 ? (
                            <div className="overflow-x-auto">
                              <table className="min-w-full text-xs border border-slate-200 divide-y divide-slate-200">
                                <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase font-semibold">
                                  <tr>
                                    <th className="px-2 py-1 text-left w-8 font-mono">#</th>
                                    <th className="px-2 py-1 text-left w-28">Action</th>
                                    <th className="px-2 py-1 text-left">Parameters / Chemicals / Dosing</th>
                                    <th className="px-2 py-1 text-left w-36">Remarks</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 bg-white">
                                  {instructions.map((inst: any, iIdx: number) => (
                                    <tr key={inst.id || iIdx} className="hover:bg-slate-50">
                                      <td className="px-2 py-1 font-mono text-[10px] text-slate-400">
                                        {inst.sequence_no || iIdx + 1}
                                      </td>
                                      <td className="px-2 py-1">
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200 whitespace-nowrap uppercase">
                                          {formatInstructionTypeLabel(inst.instruction_type)}
                                        </span>
                                      </td>
                                      <td className="px-2 py-1">
                                        {renderInstructionDetail(inst)}
                                      </td>
                                      <td className="px-2 py-1 text-[11px] text-slate-500 italic">
                                        {inst.notes || '—'}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-400 italic pl-1">
                              No action instructions configured.
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* V1 LEGACY STEPS FALLBACK */}
      {hasV1 && (
        <div className="space-y-4">
          <div className="p-2 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900 font-medium">
            Note: This document contains legacy v1 process step configuration.
          </div>
          {steps!.map((step: any, sIdx: number) => (
            <div
              key={step.id || sIdx}
              className="print-avoid-break border border-slate-300 rounded bg-white p-3 space-y-3"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-slate-900">
                    {formatProcessName(step.process_name)}
                  </span>
                </div>
                {step.required_machine_class && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 uppercase">
                    Machine: {step.required_machine_class}
                  </span>
                )}
              </div>

              {/* Technical parameters */}
              {(step.temperature_target || step.ramp_rate || step.dwell_time || (step.technical_parameters && step.technical_parameters.length > 0)) && (
                <div className="text-xs space-y-1">
                  <span className="font-semibold text-slate-700 text-[11px] uppercase">Technical Parameters:</span>
                  <div className="flex flex-wrap gap-4 font-mono text-xs bg-slate-50 p-2 rounded border border-slate-100">
                    {step.temperature_target && (
                      <div>Target Temp: <strong>{step.temperature_target}°C</strong></div>
                    )}
                    {step.ramp_rate && (
                      <div>Ramp Rate: <strong>{step.ramp_rate}°C/min</strong></div>
                    )}
                    {step.dwell_time && (
                      <div>Hold Time: <strong>{step.dwell_time} min</strong></div>
                    )}
                  </div>
                </div>
              )}

              {/* Chemicals */}
              {step.chemicals && step.chemicals.length > 0 && (
                <div className="text-xs space-y-1">
                  <span className="font-semibold text-slate-700 text-[11px] uppercase">Chemical Dosings:</span>
                  <table className="min-w-full text-xs border border-slate-200 divide-y divide-slate-200">
                    <thead className="bg-slate-50 text-[10px] font-semibold text-slate-600 uppercase">
                      <tr>
                        <th className="px-2 py-1 text-left">Chemical</th>
                        <th className="px-2 py-1 text-right">Dosage</th>
                        <th className="px-2 py-1 text-left">Unit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {step.chemicals.map((c: any, cIdx: number) => {
                        const calc = calculateRecipeQuantity({
                          dosage: c.dosage,
                          unit: c.unit,
                          instructionType: 'ADD_CHEMICAL',
                          totalWater,
                          totalFabricWeight,
                        });
                        return (
                          <tr key={c.id || cIdx}>
                            <td className="px-2 py-1 font-semibold">{c.chemical_name || c.chemical_id}</td>
                            <td className="px-2 py-1 text-right font-mono font-bold">
                              {calc.isCalculated ? (
                                <span>{calc.calculatedQuantity} {calc.calculatedUnit} <span className="font-normal text-slate-500 text-[10px]">({c.dosage})</span></span>
                              ) : (
                                c.dosage
                              )}
                            </td>
                            <td className="px-2 py-1 font-mono text-slate-600">{c.unit}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Colors */}
              {step.colors && step.colors.length > 0 && (
                <div className="text-xs space-y-1">
                  <span className="font-semibold text-slate-700 text-[11px] uppercase">Colors / Dyes:</span>
                  <table className="min-w-full text-xs border border-slate-200 divide-y divide-slate-200">
                    <thead className="bg-purple-50 text-[10px] font-semibold text-purple-900 uppercase">
                      <tr>
                        <th className="px-2 py-1 text-left">Color</th>
                        <th className="px-2 py-1 text-right">Dosage</th>
                        <th className="px-2 py-1 text-left">Unit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {step.colors.map((col: any, colIdx: number) => {
                        const calc = calculateRecipeQuantity({
                          dosage: col.dosage,
                          unit: col.unit,
                          instructionType: 'ADD_COLOR_DYE',
                          totalWater,
                          totalFabricWeight,
                        });
                        return (
                          <tr key={col.id || colIdx}>
                            <td className="px-2 py-1 font-semibold text-purple-900">{col.color_name || col.color_id}</td>
                            <td className="px-2 py-1 text-right font-mono font-bold text-purple-900">
                              {calc.isCalculated ? (
                                <span>{calc.calculatedQuantity} {calc.calculatedUnit} <span className="font-normal text-slate-500 text-[10px]">({col.dosage})</span></span>
                              ) : (
                                col.dosage
                              )}
                            </td>
                            <td className="px-2 py-1 font-mono text-slate-600">{col.unit}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
