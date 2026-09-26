/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Copy, Layers, FlaskConical, Printer } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { PrintDocumentModal, RecipePrintDocument } from '@/components/print';

export default function MasterRecipeDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const { user } = useAuth();

  const [recipe, setRecipe] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showPrintModal, setShowPrintModal] = useState(false);

  const canDuplicate = user && ['MILL_MASTER', 'LAB_ASSISTANT'].includes(user.role);

  useEffect(() => {
    if (id) {
      setLoading(true);
      api.get(`/recipes/${id}`)
        .then((res: any) => {
          setRecipe(res.data);
          setError('');
        })
        .catch((err: any) => {
          setError(err.response?.data?.message || 'Failed to load recipe detail');
        })
        .finally(() => setLoading(false));
    }
  }, [id]);

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading master recipe...</div>;
  }

  if (error || !recipe) {
    return (
      <div className="p-6">
        <div className="p-4 bg-red-50 text-red-700 rounded border border-red-200 mb-4">{error || 'Recipe not found'}</div>
        <Link href="/recipes" className="text-blue-600 hover:underline">← Back to Master Recipes</Link>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900 font-mono">{recipe.recipe_id}</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
              {recipe.status}
            </span>
            <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-200 text-slate-700">
              Rev {recipe.revision_no}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">Approved Master Dyeing Recipe</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-semibold border border-slate-300 transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer flex-1 sm:flex-none"
            title="Print Master Recipe Card"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>Print</span>
          </button>
          {canDuplicate && (
            <Link
              href={`/lab/new?duplicateRecipeId=${recipe.id}`}
              className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-semibold hover:bg-purple-700 transition flex items-center justify-center gap-1.5 shadow-sm flex-1 sm:flex-none"
            >
              <Copy className="w-4 h-4" />
              Duplicate Recipe
            </Link>
          )}
          <Link href="/recipes" className="text-sm text-slate-600 hover:text-slate-900 font-medium w-full sm:w-auto text-center py-1 sm:py-0">
            ← Back to Master Recipes
          </Link>
        </div>
      </div>

      {/* Recipe Header Overview Card */}
      <div className="bg-white rounded-lg shadow border border-slate-200 p-4 sm:p-6 space-y-4">
        <h2 className="text-xs uppercase font-bold text-slate-400 tracking-wider">Master Recipe Configuration</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Customer</span>
            <p className="text-sm font-bold text-slate-900 mt-1">
              {recipe.customer_name ? `${recipe.customer_name} (${recipe.customer_code})` : 'Customer Assigned'}
            </p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Weaver</span>
            <p className="text-sm font-bold text-slate-900 mt-1">
              {recipe.weaver_name ? `${recipe.weaver_name} (${recipe.weaver_code})` : 'Weaver Assigned'}
            </p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Fabric Quality</span>
            <p className="text-sm font-bold text-slate-900 mt-1">
              {recipe.quality_name ? `${recipe.quality_name} (${recipe.quality_code})` : 'Quality Assigned'}
            </p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Color Master</span>
            <p className="text-sm font-bold text-purple-700 mt-1">
              {recipe.color_name ? `${recipe.color_name} (${recipe.color_code})` : 'Color Assigned'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-3 border-t border-slate-100">
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Recipe ID</span>
            <p className="text-base font-bold font-mono text-emerald-700 mt-1">{recipe.recipe_id}</p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Revision</span>
            <p className="text-base font-bold text-slate-900 mt-1">Revision {recipe.revision_no}</p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Approved Date</span>
            <p className="text-sm font-semibold text-slate-900 mt-1">
              {recipe.approved_at ? new Date(recipe.approved_at).toLocaleString() : 'N/A'}
            </p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Status</span>
            <p className="text-sm font-bold text-emerald-700 mt-1">{recipe.status}</p>
          </div>
        </div>
      </div>

      {/* Cloned Process Steps & Chemicals List */}
      <div className="bg-white rounded-lg shadow border border-slate-200 p-4 sm:p-6 space-y-6">
        <div className="border-b pb-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Layers className="w-5 h-5 text-emerald-600" />
                {recipe.processes && recipe.processes.length > 0
                  ? `Approved Recipe Process Route (${recipe.processes.length} Processes)`
                  : `Approved Recipe Process Steps (${recipe.steps?.length || 0})`}
              </h2>
              <p className="text-xs text-slate-500">
                {recipe.processes && recipe.processes.length > 0
                  ? 'Immutable cloned Main Processes, Operations, and Action Instructions attached to this master recipe revision'
                  : 'Immutable cloned steps and chemical dosings attached to this master recipe revision'}
              </p>
            </div>
            {recipe.processes && recipe.processes.length > 0 && (
              <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                v2 Hierarchy
              </span>
            )}
          </div>
        </div>

        {recipe.processes && recipe.processes.length > 0 ? (
          <div className="space-y-6">
            {recipe.processes.map((proc: any, pIdx: number) => (
              <div key={proc.id} className="border border-slate-200 rounded-xl p-5 bg-slate-50 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 bg-emerald-700 text-white rounded-lg flex items-center justify-center text-xs font-bold shrink-0">
                      {pIdx + 1}
                    </span>
                    <div>
                      <span className="font-bold text-slate-900 text-base">
                        {proc.process_name || proc.process_code || `Process ${proc.process_id}`}
                      </span>
                      {proc.process_code && (
                        <span className="ml-2 font-mono text-xs text-slate-500">({proc.process_code})</span>
                      )}
                      {proc.required_machine_class && (
                        <span className="ml-2 text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-200">
                          {proc.required_machine_class}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="text-xs font-medium text-slate-500">
                    {proc.operations?.length || 0} Operation{proc.operations?.length === 1 ? '' : 's'}
                  </span>
                </div>

                {proc.notes && (
                  <p className="text-xs text-slate-600 italic bg-white p-2.5 rounded border border-slate-200">
                    {proc.notes}
                  </p>
                )}

                <div className="space-y-3 pl-2 sm:pl-4 border-l-2 border-emerald-300">
                  {(!proc.operations || proc.operations.length === 0) ? (
                    <p className="text-xs text-slate-400">No operations defined.</p>
                  ) : (
                    proc.operations.map((op: any, oIdx: number) => (
                      <div key={op.id} className="bg-white rounded-lg p-4 border border-slate-200 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900 text-sm">
                            {oIdx + 1}. {op.operation_name}
                          </span>
                          <span className="text-xs text-slate-500">
                            {op.instructions?.length || 0} Action{op.instructions?.length === 1 ? '' : 's'}
                          </span>
                        </div>

                        {op.notes && (
                          <p className="text-xs text-slate-500 italic">{op.notes}</p>
                        )}

                        {op.instructions && op.instructions.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            {op.instructions.map((inst: any, iIdx: number) => (
                              <div
                                key={inst.id}
                                className="flex flex-wrap items-center justify-between gap-2 p-2 rounded bg-slate-50 border border-slate-100 text-xs"
                              >
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono text-slate-400 text-[11px]">#{iIdx + 1}</span>
                                  <span className="px-2 py-0.5 rounded font-semibold text-[10px] bg-slate-200 text-slate-800">
                                    {inst.instruction_type.replace(/_/g, ' ')}
                                  </span>
                                  {inst.chemical_name && (
                                    <span className="font-medium text-emerald-800">
                                      Chemical: <strong>{inst.chemical_name}</strong>
                                    </span>
                                  )}
                                  {inst.color_name && (
                                    <span className="font-medium text-purple-800">
                                      Color: <strong>{inst.color_name}</strong>
                                    </span>
                                  )}
                                  {inst.params && Object.keys(inst.params).length > 0 && (
                                    <span className="text-slate-600 font-mono">
                                      {Object.entries(inst.params)
                                        .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`)
                                        .join(' | ')}
                                    </span>
                                  )}
                                </div>
                                {inst.notes && (
                                  <span className="text-slate-500 italic text-[11px]">{inst.notes}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : !recipe.steps || recipe.steps.length === 0 ? (
          <p className="text-sm text-slate-400 py-8 text-center">No steps attached to this recipe.</p>
        ) : (
          <div className="space-y-4">
            {recipe.steps.map((step: any, idx: number) => {
              const processLabel = step.process_name || step.process_code || `Process ${step.process_id}`;
              return (
                <div key={step.id} className="border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 bg-emerald-700 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">
                        {step.sequence_no || idx + 1}
                      </span>
                      <div>
                        <span className="font-bold text-slate-900 text-base">{processLabel}</span>
                        {step.required_machine_class && (
                          <span className="ml-2 text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-200">
                            {step.required_machine_class}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Step Technical Parameters Table */}
                  {(() => {
                    const stepRows: Record<string, string>[] =
                      step.technical_parameters && Array.isArray(step.technical_parameters) && step.technical_parameters.length > 0
                        ? step.technical_parameters
                        : (step.temperature_target || step.ramp_rate || step.dwell_time)
                        ? [{
                            ...(step.temperature_target ? { TEMP_TARGET: String(step.temperature_target) } : {}),
                            ...(step.ramp_rate ? { RAMP_RATE: String(step.ramp_rate) } : {}),
                            ...(step.dwell_time ? { DWELL_TIME: String(step.dwell_time) } : {}),
                          }]
                        : [];

                    const paramCols = (step.applicable_parameters && step.applicable_parameters.length > 0)
                      ? step.applicable_parameters.filter((p: string) => p !== 'COLOR_COMPOSITION')
                      : ['TEMP_TARGET', 'RAMP_RATE', 'DWELL_TIME'];

                    const paramLabels: Record<string, { name: string; unit: string }> = {
                      TEMP_TARGET: { name: 'Temperature', unit: '°C' },
                      RAMP_RATE: { name: 'Ramp Rate', unit: '°C/min' },
                      DWELL_TIME: { name: 'Dwell Time', unit: 'min' },
                      PRESSURE: { name: 'Pressure', unit: 'bar' },
                      PH: { name: 'pH', unit: '' },
                      SPEED: { name: 'Speed', unit: 'm/min' },
                    };

                    return stepRows.length > 0 ? (
                      <div className="overflow-x-auto rounded border border-slate-200 bg-white shadow-2xs">
                        <table className="w-full text-xs text-left border-collapse">
                          <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200 uppercase text-[10px]">
                            <tr>
                              <th className="py-1 px-2 w-8 text-center text-slate-400">#</th>
                              {paramCols.map((pId: string) => {
                                const def = paramLabels[pId] || { name: pId.replace(/_/g, ' '), unit: '' };
                                return (
                                  <th key={pId} className="py-1 px-2">
                                    {def.name}{def.unit ? ` (${def.unit})` : ''}
                                  </th>
                                );
                              })}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {stepRows.map((r, rIdx) => (
                              <tr key={rIdx} className="hover:bg-slate-50/50">
                                <td className="py-1 px-2 text-center font-bold text-slate-400 text-[10px]">{rIdx + 1}</td>
                                {paramCols.map((pId: string) => (
                                  <td key={pId} className="py-1 px-2 font-mono font-medium text-slate-900 text-[11px]">
                                    {r[pId] || '-'}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 text-xs bg-white p-3 rounded border border-slate-200 text-slate-700">
                        <div>Temp Target: <span className="font-semibold text-slate-900">{step.temperature_target ? `${step.temperature_target} °C` : 'N/A'}</span></div>
                        <div>Ramp Rate: <span className="font-semibold text-slate-900">{step.ramp_rate ? `${step.ramp_rate} °C/min` : 'N/A'}</span></div>
                        <div>Dwell Time: <span className="font-semibold text-slate-900">{step.dwell_time ? `${step.dwell_time} min` : 'N/A'}</span></div>
                      </div>
                    );
                  })()}

                  {/* Color Dosings */}
                  {step.colors && step.colors.length > 0 && (
                    <div className="pl-4 border-l-2 border-purple-400 space-y-1 text-xs">
                      <span className="font-semibold text-purple-900 uppercase flex items-center gap-1">
                        <span className="w-3.5 h-3.5 rounded-full bg-purple-600 inline-block shrink-0" />
                        Color Dosing:
                      </span>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {step.colors.map((c: any) => {
                          const swatch = c.hex_code || c.color_code || '#9333ea';
                          return (
                            <span key={c.id || c.color_id} className="bg-purple-100 text-purple-900 px-2.5 py-1 rounded font-semibold border border-purple-200 inline-flex items-center gap-1.5">
                              <span
                                className="w-3 h-3 rounded-full border border-slate-300 shadow-2xs shrink-0"
                                style={{ backgroundColor: swatch }}
                              />
                              <span>{c.color_name || c.color_code || c.color_id} — </span>
                              <span className="font-mono text-purple-800 font-bold">{c.dosage} {c.unit}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Chemical Dosings */}
                  {step.chemicals && step.chemicals.length > 0 && (
                    <div className="pl-4 border-l-2 border-emerald-400 space-y-1 text-xs">
                      <span className="font-semibold text-emerald-900 uppercase flex items-center gap-1">
                        <FlaskConical className="w-3.5 h-3.5" />
                        Chemical Dosing:
                      </span>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {step.chemicals.map((c: any) => (
                          <span key={c.id} className="bg-emerald-100 text-emerald-900 px-2.5 py-1 rounded font-semibold border border-emerald-200">
                            {c.chemical_name || c.chemical_code || c.chemical_id} — <span className="font-mono text-emerald-800 font-bold">{c.dosage} {c.unit}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Step Sub-Processes */}
                  {step.sub_processes && step.sub_processes.length > 0 && (
                    <div className="p-3 bg-white border border-slate-200 rounded text-xs space-y-2 shadow-2xs">
                      <span className="font-bold text-slate-800 uppercase text-[10px] tracking-wider flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-blue-600 inline-block" />
                        Ordered Sub-Processes ({step.sub_processes.length}):
                      </span>
                      <div className="space-y-1.5 pl-2 border-l-2 border-blue-400">
                        {step.sub_processes.map((sp: any, spIdx: number) => (
                          <div key={spIdx} className="bg-slate-50/70 p-2 rounded border border-slate-200 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-900 text-[11px]">
                                {sp.sequence_no || spIdx + 1}. {sp.sub_process_name}
                              </span>
                              <div className="flex items-center gap-2 text-[10px] text-slate-600 font-mono">
                                {sp.temperature_target && <span className="bg-white px-1.5 py-0.5 rounded border border-slate-200">Temp: {sp.temperature_target} °C</span>}
                                {sp.dwell_time && <span className="bg-white px-1.5 py-0.5 rounded border border-slate-200">Time: {sp.dwell_time} min</span>}
                              </div>
                            </div>
                            {sp.chemicals && sp.chemicals.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {sp.chemicals.map((ch: any, chI: number) => {
                                  const name = ch.chemical_name || ch.chemical_code || 'Chemical';
                                  return (
                                    <span key={chI} className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-medium">
                                      {name}: <strong className="font-mono font-bold">{ch.dosage} {ch.unit}</strong>
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Reusable Print Document Modal */}
      <PrintDocumentModal
        isOpen={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        title="Master Recipe Print Preview"
        documentNumber={recipe.recipe_id}
      >
        <RecipePrintDocument recipe={recipe} />
      </PrintDocumentModal>
    </div>
  );
}
