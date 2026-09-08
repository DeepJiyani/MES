/* eslint-disable */
'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import {
  X,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  Save,
  Loader2,
  Layers,
  FlaskConical,
  Flame,
  Info,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { InstructionTypeParams } from '@/components/lab/InstructionTypeParams';

export interface ProgramRecipeEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  program: any;
  onSaved: () => void;
}

export function ProgramRecipeEditorModal({
  isOpen,
  onClose,
  program,
  onSaved,
}: ProgramRecipeEditorModalProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reverting, setReverting] = useState(false);
  const [recipeData, setRecipeData] = useState<any>(null);
  const [processes, setProcesses] = useState<any[]>([]);
  const [activeProcessIndex, setActiveProcessIndex] = useState(0);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    if (!isOpen || !program) {
      setRecipeData(null);
      setProcesses([]);
      setError('');
      setSuccessMessage('');
      setShowResetConfirm(false);
      setHasChanges(false);
      return;
    }

    const fetchEffectiveRecipe = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get(`/programs/${program.id}/effective-recipe`);
        setRecipeData(res.data);
        // Deep clone processes for isolated local editing
        const cloned = JSON.parse(JSON.stringify(res.data?.processes || []));
        setProcesses(cloned);
        setActiveProcessIndex(0);
      } catch (err: any) {
        console.error('Failed to load effective recipe for editing:', err);
        setError(err.response?.data?.message || 'Failed to load recipe processes');
      } finally {
        setLoading(false);
      }
    };

    fetchEffectiveRecipe();
  }, [isOpen, program]);

  if (!isOpen || !program) return null;

  const currentProcess = processes[activeProcessIndex];

  // Update instruction parameters
  const handleUpdateInstructionParams = (
    procIdx: number,
    opIdx: number,
    instIdx: number,
    newParams: Record<string, any>
  ) => {
    const next = [...processes];
    const target = next[procIdx]?.operations?.[opIdx]?.instructions?.[instIdx];
    if (target) {
      target.params = newParams;
      setProcesses(next);
      setHasChanges(true);
    }
  };

  // Update chemical ID & label
  const handleUpdateInstructionChemical = (
    procIdx: number,
    opIdx: number,
    instIdx: number,
    chemicalId: string,
    opt?: any
  ) => {
    const next = [...processes];
    const target = next[procIdx]?.operations?.[opIdx]?.instructions?.[instIdx];
    if (target) {
      target.chemical_id = chemicalId;
      if (opt?.label) {
        target.chemical_name = opt.label;
      }
      setProcesses(next);
      setHasChanges(true);
    }
  };

  // Update color ID & label
  const handleUpdateInstructionColor = (
    procIdx: number,
    opIdx: number,
    instIdx: number,
    colorId: string,
    opt?: any
  ) => {
    const next = [...processes];
    const target = next[procIdx]?.operations?.[opIdx]?.instructions?.[instIdx];
    if (target) {
      target.color_id = colorId;
      if (opt?.label) {
        target.color_name = opt.label;
      }
      setProcesses(next);
      setHasChanges(true);
    }
  };

  // Update instruction notes
  const handleUpdateInstructionNotes = (
    procIdx: number,
    opIdx: number,
    instIdx: number,
    notes: string
  ) => {
    const next = [...processes];
    const target = next[procIdx]?.operations?.[opIdx]?.instructions?.[instIdx];
    if (target) {
      target.notes = notes;
      setProcesses(next);
      setHasChanges(true);
    }
  };

  // Save changes for this program
  const handleSaveCustomRecipe = async () => {
    setError('');
    setSuccessMessage('');
    setSaving(true);
    try {
      await api.put(`/programs/${program.id}/custom-recipe`, {
        processes,
      });
      setSuccessMessage('Recipe parameters updated successfully for this Program!');
      setTimeout(() => {
        onSaved();
        onClose();
      }, 900);
    } catch (err: any) {
      console.error('Failed to save custom recipe:', err);
      setError(
        err.response?.data?.message ||
          'Failed to save custom recipe parameters. Ensure you have MILL_MASTER permissions.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Revert back to Master Recipe
  const handleResetToMaster = async () => {
    setError('');
    setSuccessMessage('');
    setReverting(true);
    try {
      await api.delete(`/programs/${program.id}/custom-recipe`);
      setSuccessMessage('Program reverted back to original approved Master Recipe.');
      setShowResetConfirm(false);
      setTimeout(() => {
        onSaved();
        onClose();
      }, 900);
    } catch (err: any) {
      console.error('Failed to revert custom recipe:', err);
      setError(
        err.response?.data?.message ||
          'Failed to reset recipe. Ensure you have MILL_MASTER permissions.'
      );
    } finally {
      setReverting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col border border-slate-200 animate-in zoom-in-95 duration-150 overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-start justify-between bg-slate-50">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="p-1.5 bg-amber-100 text-amber-800 rounded-lg">
                <Sparkles className="w-4 h-4" />
              </span>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Customize Recipe for Program
              </h2>
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                {program.program_id}
              </span>
              {recipeData?.is_customized ? (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                  Customized Override Active
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-100 text-emerald-800 border border-emerald-300">
                  Standard Master Recipe
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Master Recipe: <strong className="font-mono text-purple-700">{recipeData?.recipe_id || 'N/A'}</strong> (Rev {recipeData?.revision_no ?? 1})
              {recipeData?.quality_name && ` • Quality: ${recipeData.quality_name}`}
              {(recipeData?.color_code || recipeData?.shade_code) && ` • Shade: ${recipeData.color_code || recipeData.shade_code}`}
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

        {/* Isolation Notice Banner */}
        <div className="px-5 py-3 bg-amber-50 border-b border-amber-200/80 flex items-center gap-2.5 text-xs text-amber-900">
          <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
          <div className="leading-tight">
            <strong>Single-Instance Isolation Notice:</strong> These parameter adjustments apply{' '}
            <span className="underline font-bold">only to this Program</span>. The approved Master Recipe{' '}
            <span className="font-mono font-semibold">({recipeData?.recipe_id || 'Master'})</span> is NOT modified and other programs remain unaffected.
          </div>
        </div>

        {/* Feedback Alerts */}
        {error && (
          <div className="mx-5 mt-4 p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-lg flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="mx-5 mt-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Reset Confirmation Prompt */}
        {showResetConfirm && (
          <div className="mx-5 mt-4 p-4 bg-amber-50 border-2 border-amber-300 rounded-xl space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="text-xs font-bold text-amber-950 uppercase tracking-wide">
                  Revert Program to Master Recipe?
                </h4>
                <p className="text-xs text-amber-900 leading-relaxed">
                  Are you sure you want to discard all instance recipe modifications for Program{' '}
                  <strong className="font-mono">{program.program_id}</strong>? The program will revert
                  directly to the original parameters defined in Master Recipe{' '}
                  <strong className="font-mono">{recipeData?.recipe_id}</strong>.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                disabled={reverting}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition"
              >
                No, Keep Customizations
              </button>
              <button
                type="button"
                onClick={handleResetToMaster}
                disabled={reverting}
                className="px-3 py-1.5 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg flex items-center gap-1.5 transition shadow-2xs disabled:opacity-50"
              >
                {reverting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                <span>Yes, Discard and Reset to Master</span>
              </button>
            </div>
          </div>
        )}

        {/* Modal Main Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {loading ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto" />
              <p className="text-xs text-slate-500 font-medium">
                Loading recipe processes and instructions...
              </p>
            </div>
          ) : processes.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <p className="text-xs text-slate-600 font-medium">
                No process steps or instructions found for this recipe.
              </p>
            </div>
          ) : (
            <>
              {/* Process Step Navigation Tabs */}
              <div className="border-b border-slate-200 flex items-center gap-2 overflow-x-auto pb-1">
                {processes.map((proc, pIdx) => {
                  const isActive = pIdx === activeProcessIndex;
                  return (
                    <button
                      key={proc.id || pIdx}
                      type="button"
                      onClick={() => setActiveProcessIndex(pIdx)}
                      className={`px-3.5 py-2 rounded-t-lg text-xs font-bold whitespace-nowrap transition flex items-center gap-2 border-b-2 ${
                        isActive
                          ? 'border-blue-600 text-blue-700 bg-blue-50/50'
                          : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full text-[10px] flex items-center justify-center font-mono ${
                          isActive
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {proc.sequence_no || pIdx + 1}
                      </span>
                      <span>{proc.process_name || 'Process'}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Process Details */}
              {currentProcess && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <div>
                      <span className="text-xs font-bold text-slate-800">
                        Process #{currentProcess.sequence_no || activeProcessIndex + 1}: {currentProcess.process_name}
                      </span>
                      {currentProcess.required_machine_class && (
                        <p className="text-[11px] text-slate-500 font-mono">
                          Machine Class: <span className="font-semibold text-blue-700">{currentProcess.required_machine_class}</span>
                        </p>
                      )}
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500 bg-white px-2.5 py-1 rounded border border-slate-200">
                      {currentProcess.operations?.length || 0} Operations
                    </span>
                  </div>

                  {/* Operations List */}
                  {(!currentProcess.operations || currentProcess.operations.length === 0) ? (
                    <div className="text-center py-6 text-slate-400 text-xs italic bg-slate-50 rounded-lg border border-slate-200">
                      No operations defined for this process.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {currentProcess.operations.map((op: any, opIdx: number) => (
                        <div
                          key={op.id || opIdx}
                          className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-3"
                        >
                          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                            <div className="flex items-center gap-2">
                              <span className="w-4 h-4 rounded-full bg-slate-100 text-slate-700 font-mono text-[10px] flex items-center justify-center font-bold">
                                {op.sequence_no || opIdx + 1}
                              </span>
                              <h4 className="text-xs font-bold text-slate-900">
                                {op.operation_name || `Operation ${opIdx + 1}`}
                              </h4>
                            </div>
                            <span className="text-[10px] font-mono text-slate-400">
                              {op.instructions?.length || 0} instructions
                            </span>
                          </div>

                          {/* Instructions List */}
                          {(!op.instructions || op.instructions.length === 0) ? (
                            <p className="text-slate-400 text-[11px] italic">No instructions in this operation.</p>
                          ) : (
                            <div className="space-y-3.5">
                              {op.instructions.map((inst: any, instIdx: number) => (
                                <div
                                  key={inst.id || instIdx}
                                  className="bg-slate-50/70 border border-slate-200 rounded-lg p-3 space-y-2.5 transition hover:border-blue-200"
                                >
                                  {/* Instruction Header */}
                                  <div className="flex items-center justify-between flex-wrap gap-1">
                                    <div className="flex items-center gap-2">
                                      <span className="text-[10px] font-mono text-slate-500 font-bold">
                                        #{inst.sequence_no || instIdx + 1}
                                      </span>
                                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-mono">
                                        {inst.instruction_type}
                                      </span>
                                      {(inst.chemical_name || inst.color_name) && (
                                        <span className="text-xs font-semibold text-slate-800">
                                          {inst.chemical_name || inst.color_name}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Instruction Parameters Editor */}
                                  <div className="bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs">
                                    <InstructionTypeParams
                                      instructionType={inst.instruction_type}
                                      params={inst.params || {}}
                                      onChangeParams={(newParams) =>
                                        handleUpdateInstructionParams(activeProcessIndex, opIdx, instIdx, newParams)
                                      }
                                      chemicalId={inst.chemical_id}
                                      onChangeChemicalId={(id, opt) =>
                                        handleUpdateInstructionChemical(activeProcessIndex, opIdx, instIdx, id, opt)
                                      }
                                      colorId={inst.color_id}
                                      onChangeColorId={(id, opt) =>
                                        handleUpdateInstructionColor(activeProcessIndex, opIdx, instIdx, id, opt)
                                      }
                                      initialChemicalLabel={
                                        inst.chemical_name
                                          ? `${inst.chemical_name} (${inst.chemical_code || ''})`
                                          : undefined
                                      }
                                      initialColorLabel={
                                        inst.color_name
                                          ? `${inst.color_name} (${inst.color_code || ''})`
                                          : undefined
                                      }
                                    />

                                    {/* Instruction Notes */}
                                    <div className="mt-2.5 pt-2 border-t border-slate-100">
                                      <input
                                        type="text"
                                        placeholder="Instruction remarks / special directions..."
                                        value={inst.notes || ''}
                                        onChange={(e) =>
                                          handleUpdateInstructionNotes(activeProcessIndex, opIdx, instIdx, e.target.value)
                                        }
                                        className="w-full text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none"
                                      />
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between flex-wrap gap-2">
          <div>
            {recipeData?.is_customized && (
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                disabled={saving || reverting}
                className="px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg flex items-center gap-1.5 transition disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to Master Recipe</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving || reverting}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold rounded-lg transition text-xs disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveCustomRecipe}
              disabled={saving || reverting || loading}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition text-xs flex items-center gap-1.5 shadow-xs disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Changes for This Program</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
