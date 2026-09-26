/* eslint-disable */
'use client';

import React, { useState, useEffect, useRef } from 'react';
import { api } from '@/lib/api';
import {
  X,
  FileText,
  Cpu,
  FlaskConical,
  Download,
  Palette,
  Flame,
  Clock,
  Waves,
  CheckCircle2,
  Layers,
  Loader2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { INSTRUCTION_TYPES } from '@/lib/instruction-types';
import { calculateRecipeQuantity } from '@/lib/recipe-calc';

export interface ProcessDetailsModalProps {
  step: any | null;
  onClose: () => void;
  companyName?: string;
  companyLogo?: string;
  paramCatalog?: Record<string, { name: string; unit: string }>;
}

function formatStepQuantity(step?: any): string {
  if (!step) return 'N/A';
  const val =
    step.program?.assigned_shade_meters ||
    step.assigned_shade_meters ||
    step.program?.meters_used ||
    step.meters_used;
  if (val && val !== 'N/A') {
    const num = parseFloat(val);
    return !isNaN(num) ? `${num.toLocaleString(undefined, { minimumFractionDigits: 1 })} m` : `${val} m`;
  }
  const rolls = step.program?.number_of_rolls || step.number_of_rolls;
  if (rolls) {
    return `${rolls} Takas`;
  }
  return 'N/A';
}

export function ProcessDetailsModal({
  step: selectedDetailStep,
  onClose,
  companyName,
  companyLogo,
  paramCatalog = {},
}: ProcessDetailsModalProps) {
  const [loading, setLoading] = useState(false);
  const [recipeData, setRecipeData] = useState<any>(null);
  const [error, setError] = useState('');
  const [downloadingSheet, setDownloadingSheet] = useState(false);
  const printSheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selectedDetailStep) {
      setRecipeData(null);
      setError('');
      return;
    }

    const programId =
      selectedDetailStep.program?.id ||
      selectedDetailStep.program_id;

    const recipeId =
      selectedDetailStep.program?.recipe_id ||
      selectedDetailStep.recipe?.id ||
      selectedDetailStep.recipe?.recipe_id ||
      selectedDetailStep.step?.recipe_id ||
      selectedDetailStep.recipe_id;

    if (!programId && !recipeId) {
      setRecipeData(null);
      return;
    }

    let isMounted = true;
    const fetchRecipe = async () => {
      setLoading(true);
      setError('');
      try {
        if (programId) {
          const res = await api.get(`/programs/${programId}/effective-recipe`);
          if (isMounted) {
            setRecipeData(res.data);
            return;
          }
        }
        if (recipeId) {
          const res = await api.get(`/recipes/${recipeId}`);
          if (isMounted) {
            setRecipeData(res.data);
          }
        }
      } catch (err: any) {
        if (isMounted) {
          // Fallback to recipeId if program effective-recipe failed
          if (programId && recipeId) {
            try {
              const res = await api.get(`/recipes/${recipeId}`);
              if (isMounted) {
                setRecipeData(res.data);
                return;
              }
            } catch {}
          }
          console.warn('Failed to load recipe v2 details for modal:', err);
          setError(err.response?.data?.message || 'Could not load recipe details');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchRecipe();

    return () => {
      isMounted = false;
    };
  }, [selectedDetailStep]);

  if (!selectedDetailStep) return null;

  // Check whether we have v2 processes or v1 steps
  const isV2 = Array.isArray(recipeData?.processes) && recipeData.processes.length > 0;
  const isV1 = Array.isArray(recipeData?.steps) && recipeData.steps.length > 0;

  // Resolve matching process or step
  const currentStepSeq = selectedDetailStep.step?.sequence_no || selectedDetailStep.sequence_no;
  const currentProcessId = selectedDetailStep.step?.process_id || selectedDetailStep.process_id || selectedDetailStep.process?.id;

  const matchedV2Process = isV2
    ? recipeData.processes.find(
        (p: any) =>
          (currentStepSeq && Number(p.sequence_no) === Number(currentStepSeq)) ||
          (currentProcessId && p.process_id === currentProcessId)
      ) || recipeData.processes[0]
    : null;

  const matchedV1Step = isV1
    ? recipeData.steps.find(
        (s: any) =>
          (currentStepSeq && Number(s.sequence_no) === Number(currentStepSeq)) ||
          (currentProcessId && s.process_id === currentProcessId)
      ) || recipeData.steps[0]
    : selectedDetailStep.recipeStep;

  // Helper to render instruction parameter summary
  const renderInstructionParam = (instruction: any) => {
    const type = instruction.instruction_type;
    const params = instruction.params || {};
    const totalWater = recipeData?.total_water_liters ?? selectedDetailStep.program?.total_water_liters;
    const totalFabricWeight = recipeData?.total_fabric_weight_kg ?? selectedDetailStep.program?.total_fabric_weight_kg;

    switch (type) {
      case 'ADD_CHEMICAL': {
        const calc = calculateRecipeQuantity({
          dosage: params.dosage,
          unit: params.unit,
          instructionType: 'ADD_CHEMICAL',
          totalWater,
          totalFabricWeight,
        });

        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-slate-900">
              {instruction.chemical_name || 'Chemical'}
            </span>
            {instruction.chemical_code && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
                {instruction.chemical_code}
              </span>
            )}
            <span className="text-blue-700 font-bold font-mono text-xs">
              — {calc.displayQuantity}
            </span>
          </div>
        );
      }

      case 'ADD_COLOR_DYE': {
        const calc = calculateRecipeQuantity({
          dosage: params.dosage,
          unit: params.unit,
          instructionType: 'ADD_COLOR_DYE',
          totalWater,
          totalFabricWeight,
        });

        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-slate-900">
              {instruction.color_name || 'Color'}
            </span>
            {instruction.color_code && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-fuchsia-50 text-fuchsia-700 font-mono">
                {instruction.color_code}
              </span>
            )}
            <span className="text-fuchsia-700 font-bold font-mono text-xs">
              — {calc.displayQuantity}
            </span>
          </div>
        );
      }

      case 'TEMPERATURE_RAMP':
        return (
          <span className="text-slate-800">
            Ramp{' '}
            {params.start_temp ? (
              <span className="font-semibold">{params.start_temp}°C → </span>
            ) : (
              'to '
            )}
            <span className="font-semibold">{params.end_temp}°C</span> @{' '}
            <span className="font-bold text-amber-700 font-mono">
              {params.rise_rate} {params.rate_unit || '°C/min'}
            </span>
            {params.duration && (
              <span className="text-slate-600">
                {' '}for <span className="font-semibold">{params.duration} {params.time_unit || 'min'}</span>
              </span>
            )}
          </span>
        );

      case 'HOLD':
        return (
          <span className="text-slate-800">
            Hold for{' '}
            <span className="font-bold text-orange-700 font-mono">
              {params.duration} {params.time_unit || 'min'}
            </span>
            {params.temperature ? (
              <span>
                {' '}at <span className="font-semibold">{params.temperature}°C</span>
              </span>
            ) : null}
          </span>
        );

      case 'TEMPERATURE':
        return (
          <span className="text-slate-800">
            Set temperature to{' '}
            <span className="font-bold text-rose-700 font-mono">
              {params.value || params.temperature} {params.unit || '°C'}
            </span>
            {params.duration && (
              <span className="text-slate-600">
                {' '}for <span className="font-semibold">{params.duration} {params.time_unit || 'min'}</span>
              </span>
            )}
          </span>
        );

      case 'RUN':
        return (
          <span className="text-slate-800">
            Circulate / Run for{' '}
            <span className="font-bold text-emerald-700 font-mono">
              {params.duration} {params.time_unit || 'min'}
            </span>
          </span>
        );

      case 'FILL':
        return (
          <span className="text-slate-800">
            Fill liquor bath
            {params.volume ? (
              <span className="font-bold text-cyan-700 font-mono">
                {' '}— {params.volume} {params.unit || 'L'}
              </span>
            ) : (
              ' to required level'
            )}
          </span>
        );

      case 'DRAIN':
        return <span className="text-slate-700 font-medium">Drain liquor bath</span>;

      case 'COLD_WASH':
        return (
          <span className="text-slate-800">
            Cold water rinse
            {params.duration && (
              <span>
                {' '}for <span className="font-bold text-sky-700 font-mono">{params.duration} {params.time_unit || 'min'}</span>
              </span>
            )}
            {params.cycles && (
              <span className="text-slate-500 font-mono"> ({params.cycles} cycles)</span>
            )}
          </span>
        );

      case 'HOT_WASH':
        return (
          <span className="text-slate-800">
            Hot water wash
            {params.temperature && (
              <span> @ <span className="font-semibold text-red-700 font-mono">{params.temperature}°C</span></span>
            )}
            {params.duration && (
              <span> for <span className="font-bold text-red-700 font-mono">{params.duration} {params.time_unit || 'min'}</span></span>
            )}
          </span>
        );

      case 'PH_CHECK':
        return (
          <span className="text-slate-800">
            Verify pH:{' '}
            <span className="font-bold text-purple-700 font-mono">
              {params.min_ph !== undefined && params.min_ph !== null && String(params.min_ph).trim() !== ''
                ? (params.max_ph ? `${params.min_ph} – ${params.max_ph}` : params.min_ph)
                : (params.target_ph || '—')}
            </span>
          </span>
        );

      case 'SAMPLE_CHECK':
        return (
          <span className="text-slate-800">
            Inspect sample for <span className="font-semibold capitalize">{params.check_type || 'shade'}</span>
            {params.notes && <span className="text-slate-500 text-xs"> — {params.notes}</span>}
          </span>
        );

      case 'CUSTOM':
        return (
          <span className="text-slate-800">
            {params.description || instruction.notes || 'Custom instruction'}
          </span>
        );

      default:
        return (
          <span className="text-slate-800 font-mono">
            {Object.entries(params)
              .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`)
              .join(' | ')}
          </span>
        );
    }
  };

  const getInstructionIcon = (type: string) => {
    switch (type) {
      case 'ADD_CHEMICAL':
        return <FlaskConical className="w-3.5 h-3.5 text-blue-600" />;
      case 'ADD_COLOR_DYE':
        return <Palette className="w-3.5 h-3.5 text-fuchsia-600" />;
      case 'TEMPERATURE':
      case 'TEMPERATURE_RAMP':
      case 'HOT_WASH':
        return <Flame className="w-3.5 h-3.5 text-amber-600" />;
      case 'HOLD':
      case 'RUN':
        return <Clock className="w-3.5 h-3.5 text-orange-600" />;
      case 'FILL':
      case 'DRAIN':
      case 'COLD_WASH':
        return <Waves className="w-3.5 h-3.5 text-sky-600" />;
      case 'PH_CHECK':
      case 'SAMPLE_CHECK':
        return <CheckCircle2 className="w-3.5 h-3.5 text-purple-600" />;
      default:
        return <FileText className="w-3.5 h-3.5 text-slate-500" />;
    }
  };

  // Download printable sheet
  const handleDownloadProcessSheet = async () => {
    if (!printSheetRef.current) return;
    try {
      setDownloadingSheet(true);
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(printSheetRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
      });
      const link = document.createElement('a');
      const programId = selectedDetailStep.program?.program_id || selectedDetailStep.program_id || 'PRG';
      const seq = currentStepSeq || 1;
      link.download = `Process-Sheet-${programId}-Step-${seq}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('Failed to download process sheet:', err);
      alert('Failed to generate process sheet. Please try again.');
    } finally {
      setDownloadingSheet(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
        <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-slate-200 animate-in zoom-in-95 duration-150">
          {/* Modal Header */}
          <div className="p-4 sm:p-5 border-b border-slate-200 flex items-start justify-between bg-slate-50/90 rounded-t-xl">
            <div className="space-y-1.5 w-full pr-4">
              {/* Company Branding */}
              {(companyName || companyLogo) && (
                <div className="flex items-center gap-3 bg-white px-3 py-2 rounded-lg border border-slate-200 shadow-2xs mb-2">
                  {companyLogo && (
                    <img
                      src={companyLogo}
                      alt="Company Logo"
                      className="h-8 w-auto max-w-[100px] object-contain rounded"
                    />
                  )}
                  {companyName && (
                    <span className="text-sm font-bold text-slate-900 tracking-wide">
                      {companyName}
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 uppercase tracking-wide">
                  {matchedV2Process?.process_name ||
                    selectedDetailStep.process?.process_name ||
                    selectedDetailStep.process_name ||
                    'Process'}
                </span>
                <span className="text-xs font-semibold text-slate-600">
                  Step #{currentStepSeq || 1}
                </span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                    (selectedDetailStep.step?.status || selectedDetailStep.status) ===
                    'PENDING_RECIPE_APPROVAL'
                      ? 'bg-amber-100 text-amber-800 border border-amber-200'
                      : (selectedDetailStep.step?.status || selectedDetailStep.status) ===
                          'IN_PROGRESS' ||
                        selectedDetailStep.execution?.status === 'IN_PROGRESS'
                      ? 'bg-blue-100 text-blue-800'
                      : (selectedDetailStep.step?.status || selectedDetailStep.status) ===
                        'COMPLETED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-800'
                  }`}
                >
                  {selectedDetailStep.execution?.status ||
                    selectedDetailStep.step?.status ||
                    selectedDetailStep.status ||
                    'PENDING'}
                </span>
                {isV2 && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                    Recipe v2
                  </span>
                )}
                {recipeData?.is_customized ? (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-amber-600" />
                    Instance Customized
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-300">
                    Master Recipe
                  </span>
                )}
              </div>
              <h2 className="text-base font-bold text-slate-900">
                Program {selectedDetailStep.program?.program_id || selectedDetailStep.program_id} · <span className="text-blue-700">{selectedDetailStep.process?.process_name || selectedDetailStep.step?.step_name || 'Process'}</span>
              </h2>
              <div className="text-xs text-slate-700 font-medium">
                Lot {selectedDetailStep.lot?.lot_number || selectedDetailStep.lot?.lot_id || 'N/A'} · {selectedDetailStep.customer?.company_name || 'N/A'}{(selectedDetailStep.weaver?.weaver_name || selectedDetailStep.lot?.weaver_name) ? ` · ${selectedDetailStep.weaver?.weaver_name || selectedDetailStep.lot?.weaver_name}` : ''}
              </div>
              <div className="text-xs text-slate-600 font-semibold">
                {selectedDetailStep.quality?.quality_name || selectedDetailStep.lot?.quality_name || 'N/A'}
              </div>
              <p className="text-xs text-slate-500 pt-0.5">
                Required Machine Class:{' '}
                <strong className="text-blue-700 font-mono">
                  {matchedV2Process?.required_machine_class ||
                    selectedDetailStep.step?.required_machine_class ||
                    selectedDetailStep.required_machine_class ||
                    selectedDetailStep.process?.required_machine_class ||
                    'N/A'}
                </strong>
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Modal Body */}
          <div className="p-4 sm:p-6 overflow-y-auto space-y-5 text-xs text-slate-700">
            {/* Section 1: Program & Production Context */}
            <div className="rounded-lg border border-slate-200 p-3.5 bg-slate-50/60 space-y-2.5">
              <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                Program Specifications
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <span className="text-[10px] text-slate-400 block font-semibold uppercase">Customer</span>
                  <span className="font-medium text-slate-900">
                    {selectedDetailStep.customer?.company_name || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-semibold uppercase">Weaver</span>
                  <span className="font-medium text-slate-900">
                    {selectedDetailStep.weaver?.weaver_name || selectedDetailStep.lot?.weaver_name || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-semibold uppercase">Fabric Quality</span>
                  <span className="font-medium text-slate-900">
                    {selectedDetailStep.quality?.quality_name || selectedDetailStep.lot?.quality_name || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-semibold uppercase">Shade / Color</span>
                  <span className="font-medium text-slate-900">
                    {selectedDetailStep.shadeSplit?.shade_code || selectedDetailStep.color?.color_name || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-semibold uppercase">Assigned Quantity</span>
                  <span className="font-bold text-blue-700 font-mono text-sm">
                    {formatStepQuantity(selectedDetailStep)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-semibold uppercase">Recipe ID</span>
                  <span className="font-medium text-purple-800 font-mono">
                    {recipeData?.recipe_id ||
                      selectedDetailStep.recipe?.recipe_id ||
                      selectedDetailStep.recipe_id ||
                      'N/A'}
                    {recipeData?.status ? ` (${recipeData.status})` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-semibold uppercase">Target Due Date</span>
                  <span className="font-medium text-slate-900">
                    {selectedDetailStep.program?.expected_completion_date ||
                    selectedDetailStep.expected_completion_date
                      ? new Date(
                          selectedDetailStep.program?.expected_completion_date ||
                            selectedDetailStep.expected_completion_date
                        ).toLocaleDateString()
                      : 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-semibold uppercase">Priority</span>
                  <span className="font-semibold text-amber-800">
                    Priority: {selectedDetailStep.program?.priority ?? selectedDetailStep.priority ?? 0}
                  </span>
                </div>
                {(recipeData?.total_water_liters || selectedDetailStep.program?.total_water_liters) && (
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold uppercase">Total Water</span>
                    <span className="font-bold text-cyan-800 font-mono text-xs">
                      {parseFloat(recipeData?.total_water_liters || selectedDetailStep.program?.total_water_liters).toLocaleString(undefined, { minimumFractionDigits: 1 })} L
                    </span>
                  </div>
                )}
                {(recipeData?.total_fabric_weight_kg || selectedDetailStep.program?.total_fabric_weight_kg) && (
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold uppercase">Total Fabric Weight</span>
                    <span className="font-bold text-indigo-800 font-mono text-xs">
                      {parseFloat(recipeData?.total_fabric_weight_kg || selectedDetailStep.program?.total_fabric_weight_kg).toLocaleString(undefined, { minimumFractionDigits: 1 })} Kg
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Program-Specific Recipe Customization Banner */}
            {recipeData?.is_customized && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                  <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Program-Specific Recipe Active</span>
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  This Program is executing with customized recipe parameters for this instance only. The approved Master Recipe remains isolated and unchanged.
                </p>
                {Array.isArray(recipeData.modified_parameters) && recipeData.modified_parameters.length > 0 && (
                  <div className="pt-2 border-t border-amber-200/80 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900 block">
                      Modified Parameters ({recipeData.modified_parameters.length}):
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {recipeData.modified_parameters.map((param: any, pIdx: number) => (
                        <div
                          key={pIdx}
                          className="bg-white/90 px-2.5 py-1.5 rounded border border-amber-200/80 text-[11px] flex items-center justify-between shadow-2xs"
                        >
                          <span className="font-medium text-slate-800 truncate pr-2">
                            {param.chemical_name || param.color_name || param.process_name || param.parameter} ({param.parameter}):
                          </span>
                          <span className="font-mono font-bold text-amber-900 shrink-0">
                            {String(param.master_value ?? '')} &rarr; {String(param.custom_value ?? '')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Loading Indicator */}
            {loading && (
              <div className="p-6 rounded-lg border border-slate-200 bg-slate-50 text-center space-y-2">
                <Loader2 className="w-5 h-5 animate-spin mx-auto text-blue-600" />
                <p className="text-xs text-slate-500">Loading configured recipe parameters &amp; operations...</p>
              </div>
            )}

            {/* Error Indicator (non-fatal) */}
            {error && !loading && (
              <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* ========================================================================= */}
            {/* V2 DISPLAY: MAIN PROCESS → OPERATIONS → INSTRUCTIONS                      */}
            {/* ========================================================================= */}
            {!loading && isV2 && matchedV2Process && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                  <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-emerald-600" />
                    Process Operations &amp; Action Plan ({matchedV2Process.operations?.length || 0})
                  </h3>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {matchedV2Process.process_name || 'Process'} (Seq #{matchedV2Process.sequence_no})
                  </span>
                </div>

                {matchedV2Process.notes && (
                  <p className="text-xs text-slate-600 italic bg-slate-50 p-2.5 rounded border border-slate-200">
                    {matchedV2Process.notes}
                  </p>
                )}

                {(!matchedV2Process.operations || matchedV2Process.operations.length === 0) ? (
                  <div className="text-slate-400 italic py-3 text-center bg-slate-50 rounded-lg border border-slate-200">
                    No operations configured for this process step.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {matchedV2Process.operations.map((op: any, oIdx: number) => (
                      <div
                        key={op.id || oIdx}
                        className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5"
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <span className="font-bold text-slate-900 text-xs flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-[10px] font-bold border border-slate-200">
                              {oIdx + 1}
                            </span>
                            <span>{op.operation_name}</span>
                          </span>
                          <span className="text-[10px] font-medium text-slate-500 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                            {op.instructions?.length || 0} Action{op.instructions?.length === 1 ? '' : 's'}
                          </span>
                        </div>

                        {op.notes && (
                          <p className="text-[11px] text-slate-500 italic">{op.notes}</p>
                        )}

                        {op.instructions && op.instructions.length > 0 ? (
                          <div className="space-y-1.5 pt-1">
                            {op.instructions.map((inst: any, iIdx: number) => {
                              const meta = INSTRUCTION_TYPES[inst.instruction_type] || {
                                label: inst.instruction_type.replace(/_/g, ' '),
                                badgeColor: 'bg-slate-100 text-slate-800 border-slate-200',
                              };
                              return (
                                <div
                                  key={inst.id || iIdx}
                                  className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-md bg-slate-50/80 border border-slate-100 text-xs hover:bg-slate-50 transition"
                                >
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono text-slate-400 text-[10px]">
                                      #{iIdx + 1}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded font-semibold text-[10px] border flex items-center gap-1 ${meta.badgeColor}`}
                                    >
                                      {getInstructionIcon(inst.instruction_type)}
                                      <span>{meta.label}</span>
                                    </span>
                                    <div className="text-xs">
                                      {renderInstructionParam(inst)}
                                    </div>
                                  </div>
                                  {inst.notes && (
                                    <span className="text-slate-500 italic text-[11px]">
                                      {inst.notes}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="text-slate-400 italic text-xs py-1">
                            No instructions configured for this operation.
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ========================================================================= */}
            {/* V1 DISPLAY (FALLBACK): LEGACY TECHNICAL PARAMETERS & CHEMICALS            */}
            {/* ========================================================================= */}
            {!loading && !isV2 && (
              <>
                {/* Section 2: Technical Parameters */}
                <div className="rounded-lg border border-slate-200 p-3.5 bg-white space-y-3 shadow-2xs">
                  <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-indigo-600" />
                    Configured Technical Parameters
                  </h3>
                  {(() => {
                    const rStep = matchedV1Step;
                    const params: { label: string; value: any; unit?: string }[] = [];

                    if (rStep?.temperature_target || selectedDetailStep.step?.temperature_target) {
                      params.push({
                        label: 'Target Temperature',
                        value: rStep?.temperature_target || selectedDetailStep.step?.temperature_target,
                        unit: '°C',
                      });
                    }
                    if (rStep?.ramp_rate || selectedDetailStep.step?.ramp_rate) {
                      params.push({
                        label: 'Ramp Rate',
                        value: rStep?.ramp_rate || selectedDetailStep.step?.ramp_rate,
                        unit: '°C/min',
                      });
                    }
                    if (rStep?.dwell_time || selectedDetailStep.step?.dwell_time) {
                      params.push({
                        label: 'Dwell Time',
                        value: rStep?.dwell_time || selectedDetailStep.step?.dwell_time,
                        unit: 'min',
                      });
                    }

                    // Custom step parameters if present
                    const customParams =
                      selectedDetailStep.step?.parameters || rStep?.parameters || rStep?.technical_parameters;
                    if (customParams && typeof customParams === 'object') {
                      const entries = Array.isArray(customParams)
                        ? customParams[0] && typeof customParams[0] === 'object'
                          ? Object.entries(customParams[0])
                          : []
                        : Object.entries(customParams);

                      for (const [k, v] of entries) {
                        if (
                          v !== undefined &&
                          v !== null &&
                          v !== '' &&
                          !['TEMP_TARGET', 'RAMP_RATE', 'DWELL_TIME'].includes(k)
                        ) {
                          const def = paramCatalog[k] || { name: k.replace(/_/g, ' '), unit: '' };
                          params.push({
                            label: def.name,
                            value: v,
                            unit: def.unit,
                          });
                        }
                      }
                    }

                    if (params.length === 0) {
                      return (
                        <div className="text-slate-400 italic py-2">
                          No specific technical parameters configured for this process step.
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {params.map((p, pIdx) => (
                          <div
                            key={pIdx}
                            className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200"
                          >
                            <span className="font-semibold text-slate-700">{p.label}:</span>
                            <span className="font-bold text-slate-900 font-mono text-xs">
                              {p.value} {p.unit || ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                {/* Section 3: Chemicals & Auxiliaries */}
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/25 p-3.5 space-y-3">
                  <h3 className="font-bold text-emerald-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <FlaskConical className="w-3.5 h-3.5 text-emerald-600" />
                    Configured Chemicals &amp; Auxiliaries
                  </h3>
                  {(() => {
                    const chemicalsList =
                      matchedV1Step?.chemicals || selectedDetailStep.recipeStep?.chemicals || [];
                    if (!chemicalsList || chemicalsList.length === 0) {
                      return (
                        <div className="text-slate-500 italic py-1">
                          Chemicals: <strong className="text-slate-700 font-normal">None</strong>
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {chemicalsList.map((c: any, cIdx: number) => {
                          const totalWater = recipeData?.total_water_liters ?? selectedDetailStep.program?.total_water_liters;
                          const totalFabricWeight = recipeData?.total_fabric_weight_kg ?? selectedDetailStep.program?.total_fabric_weight_kg;
                          const calc = calculateRecipeQuantity({
                            dosage: c.dosage,
                            unit: c.unit,
                            instructionType: 'ADD_CHEMICAL',
                            totalWater,
                            totalFabricWeight,
                          });

                          return (
                            <div
                              key={cIdx}
                              className="flex items-center justify-between p-2 rounded-lg bg-white border border-emerald-200 shadow-2xs"
                            >
                              <div>
                                <span className="font-semibold text-slate-800">
                                  {c.chemical_name || c.chemical_code || 'Chemical'}
                                </span>
                                {c.chemical_code && (
                                  <span className="text-[10px] text-slate-400 block font-mono">
                                    {c.chemical_code}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono font-bold text-emerald-800 text-xs bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200">
                                {calc.displayQuantity}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </>
            )}
          </div>

          {/* Modal Footer */}
          <div className="p-3.5 border-t border-slate-200 bg-slate-50 rounded-b-xl flex items-center justify-between">
            <button
              type="button"
              onClick={handleDownloadProcessSheet}
              disabled={downloadingSheet}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition text-xs flex items-center gap-1.5 shadow-xs disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{downloadingSheet ? 'Generating Sheet...' : 'Download Process Sheet'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold rounded-lg transition text-xs"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* HIDDEN PRINT SHEET CANVAS GENERATOR                                       */}
      {/* ========================================================================= */}
      <div style={{ position: 'absolute', top: -9999, left: -9999, width: 800 }}>
        <div
          ref={printSheetRef}
          className="p-8 bg-white text-slate-900 space-y-6 font-sans border border-slate-300"
          style={{ width: 800 }}
        >
          {/* Header */}
          <div className="border-b-2 border-slate-800 pb-4 flex items-start justify-between">
            <div>
              <h1 className="text-xl font-bold uppercase tracking-wider text-slate-900">
                {companyName || 'Process Execution Sheet'}
              </h1>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                Program ID: {selectedDetailStep.program?.program_id || selectedDetailStep.program_id} | Date:{' '}
                {new Date().toLocaleDateString()}
              </p>
            </div>
            <div className="text-right">
              <span className="text-sm font-bold text-blue-700 block uppercase">
                {matchedV2Process?.process_name ||
                  selectedDetailStep.process?.process_name ||
                  selectedDetailStep.process_name ||
                  'Process'}
              </span>
              <span className="text-xs text-slate-600 font-mono">
                Step #{currentStepSeq || 1} — Class:{' '}
                {matchedV2Process?.required_machine_class ||
                  selectedDetailStep.step?.required_machine_class ||
                  selectedDetailStep.required_machine_class ||
                  'N/A'}
              </span>
              {recipeData?.is_customized && (
                <span className="text-[10px] font-bold text-amber-800 uppercase block font-mono mt-0.5">
                  [ Customized for this Program ]
                </span>
              )}
            </div>
          </div>

          {/* Program Context Grid */}
          <div className="grid grid-cols-3 gap-3 text-xs border border-slate-300 p-3 rounded bg-slate-50">
            <div>
              <span className="text-[10px] text-slate-500 uppercase block">Customer</span>
              <span className="font-bold">{selectedDetailStep.customer?.company_name || 'N/A'}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 uppercase block">Fabric Quality</span>
              <span className="font-bold">
                {selectedDetailStep.quality?.quality_name || selectedDetailStep.lot?.quality_name || 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 uppercase block">Shade</span>
              <span className="font-bold">
                {selectedDetailStep.shadeSplit?.shade_code || selectedDetailStep.color?.color_name || 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 uppercase block">Quantity</span>
              <span className="font-bold font-mono">
                {formatStepQuantity(selectedDetailStep)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 uppercase block">Recipe</span>
              <span className="font-bold font-mono">
                {recipeData?.recipe_id ||
                  selectedDetailStep.recipe?.recipe_id ||
                  selectedDetailStep.recipe_id ||
                  'N/A'}
              </span>
            </div>
            {(recipeData?.total_water_liters || selectedDetailStep.program?.total_water_liters) && (
              <div>
                <span className="text-[10px] text-slate-500 uppercase block">Total Water</span>
                <span className="font-bold font-mono">
                  {parseFloat(recipeData?.total_water_liters || selectedDetailStep.program?.total_water_liters).toLocaleString(undefined, { minimumFractionDigits: 1 })} L
                </span>
              </div>
            )}
            {(recipeData?.total_fabric_weight_kg || selectedDetailStep.program?.total_fabric_weight_kg) && (
              <div>
                <span className="text-[10px] text-slate-500 uppercase block">Fabric Weight</span>
                <span className="font-bold font-mono">
                  {parseFloat(recipeData?.total_fabric_weight_kg || selectedDetailStep.program?.total_fabric_weight_kg).toLocaleString(undefined, { minimumFractionDigits: 1 })} Kg
                </span>
              </div>
            )}
          </div>

          {/* v2 Operations & Instructions */}
          {isV2 && matchedV2Process ? (
            <div className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b pb-1">
                Process Operations &amp; Execution Steps
              </h2>
              {matchedV2Process.operations?.map((op: any, oIdx: number) => (
                <div key={op.id || oIdx} className="border border-slate-300 rounded p-3 space-y-2 bg-slate-50">
                  <div className="font-bold text-xs text-slate-900 border-b border-slate-200 pb-1">
                    {oIdx + 1}. {op.operation_name}
                  </div>
                  <div className="space-y-1 text-xs">
                    {op.instructions?.map((inst: any, iIdx: number) => (
                      <div key={inst.id || iIdx} className="flex items-center justify-between py-0.5 border-b border-slate-100 last:border-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-slate-400 text-[10px]">#{iIdx + 1}</span>
                          <span className="font-bold text-[10px] uppercase text-slate-700 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                            {inst.instruction_type.replace(/_/g, ' ')}
                          </span>
                          <span>{renderInstructionParam(inst)}</span>
                        </div>
                        {inst.notes && <span className="text-slate-500 italic text-[10px]">{inst.notes}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* v1 Fallback */
            <div className="space-y-4 text-xs">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b pb-1">
                Parameters &amp; Chemicals
              </h2>
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2 border rounded">
                  <span className="block text-[10px] text-slate-500 uppercase">Target Temp</span>
                  <span className="font-bold">
                    {matchedV1Step?.temperature_target ? `${matchedV1Step.temperature_target} °C` : 'N/A'}
                  </span>
                </div>
                <div className="p-2 border rounded">
                  <span className="block text-[10px] text-slate-500 uppercase">Ramp Rate</span>
                  <span className="font-bold">
                    {matchedV1Step?.ramp_rate ? `${matchedV1Step.ramp_rate} °C/min` : 'N/A'}
                  </span>
                </div>
                <div className="p-2 border rounded">
                  <span className="block text-[10px] text-slate-500 uppercase">Dwell Time</span>
                  <span className="font-bold">
                    {matchedV1Step?.dwell_time ? `${matchedV1Step.dwell_time} min` : 'N/A'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
