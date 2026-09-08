/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';
import { MainProcessCard } from './MainProcessCard';
import { AddMainProcessModal } from './AddMainProcessModal';
import {
  Plus,
  RefreshCw,
  Layers,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';

const DEFAULT_UNITS = ['g/L', '%', 'kg', 'g', 'ml/L', 'ppm', 'L', 'mL'];

interface ProcessBuilderProps {
  trialId: string;
  status: string;
  onChanged?: () => void;
}

export const ProcessBuilder: React.FC<ProcessBuilderProps> = ({
  trialId,
  status,
}) => {
  const editable = status === 'DRAFT' || status === 'REJECTED';

  const [processes, setProcesses] = useState<any[]>([]);
  const [processMasters] = useState<any[]>([]);
  const [chemicals] = useState<any[]>([]);
  const [colors] = useState<any[]>([]);
  const [units, setUnits] = useState<string[]>(DEFAULT_UNITS);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isAddProcessModalOpen, setIsAddProcessModalOpen] = useState<boolean>(false);

  // Restoration state for returning from Add New Chemical / Color / Process in the same tab
  const [restoredOpId, setRestoredOpId] = useState<string | null>(null);
  const [restoredInstId, setRestoredInstId] = useState<string | null>(null);
  const [restoredDraft, setRestoredDraft] = useState<any | null>(null);
  const [restoredProcessId, setRestoredProcessId] = useState<string | undefined>(undefined);

  // Preserve expanded/collapsed state per process across in-place data refreshes
  const [collapsedProcesses, setCollapsedProcesses] = useState<Record<string, boolean>>({});
  const toggleProcessExpand = (procId: string) => {
    setCollapsedProcesses((prev) => ({
      ...prev,
      [procId]: !prev[procId],
    }));
  };

  const handleUnitCreated = (newUnit: string) => {
    setUnits((prev) => (prev.includes(newUnit) ? prev : [...prev, newUnit]));
  };

  // Load supporting masters (units)
  const loadMasters = useCallback(async () => {
    try {
      const unitRes = await api.get('/chemicals/units');
      const data = unitRes.data;
      if (Array.isArray(data) && data.length > 0) {
        const names = data.map((u: any) => u.unit_name || u.name || u).filter(Boolean);
        setUnits((prev) => Array.from(new Set([...prev, ...names])));
      }
    } catch (err) {
      console.error('Failed to load units:', err);
    }
  }, []);

  useEffect(() => {
    loadMasters();
  }, [loadMasters]);

  // Window focus listener to refresh masters when returning from another tab (e.g. /chemicals/new or /processes/new)
  useEffect(() => {
    const handleFocus = () => {
      loadMasters();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [loadMasters]);

  // Fetch full nested processes hierarchy
  const fetchProcesses = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    else setIsRefreshing(true);
    setError(null);
    try {
      const res = await api.get(`/lab-trials/${trialId}/processes`);
      setProcesses(res.data || []);
    } catch (err: any) {
      setError(
        err?.response?.data?.message || err?.message || 'Failed to fetch process hierarchy',
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [trialId]);

  useEffect(() => {
    fetchProcesses();
  }, [fetchProcesses]);

  // Form State Preservation for same-tab Add New Chemical/Color/Process navigation
  const handleRestore = useCallback(
    async (restoredData: any, targetKey?: string, createdEntityId?: string) => {
      // Reload masters so newly created chemical, color, or process is present in state
      await loadMasters();
      fetchProcesses(true);

      if (restoredData?.showAddProcessModal) {
        setIsAddProcessModalOpen(true);
        if (createdEntityId) {
          setRestoredProcessId(createdEntityId);
        }
      }

      if (restoredData?.opId) {
        setRestoredOpId(restoredData.opId);
        setRestoredInstId(restoredData.instId || null);
        setRestoredDraft(restoredData.draft || null);
      }
    },
    [loadMasters, fetchProcesses]
  );

  const { navigateToCreate } = useFormStatePreservation({
    formKey: `v2_process_builder_${trialId}`,
    onRestore: handleRestore,
  });

  // Silent background sync without triggering full-page or builder reloading
  const syncProcessesSilently = useCallback(async () => {
    try {
      const res = await api.get(`/lab-trials/${trialId}/processes`);
      if (res.data) {
        setProcesses(res.data);
      }
    } catch (err: any) {
      console.error('Silent process sync error:', err);
    }
  }, [trialId]);

  const showToast = (msg?: string) => {
    if (msg) {
      setSuccessMessage(msg);
      setTimeout(() => setSuccessMessage(null), 3000);
    }
  };

  // --- Main Process Handlers ---
  const handleAddMainProcess = async (data: any) => {
    try {
      const res = await api.post(`/lab-trials/${trialId}/processes`, data);
      const createdProc = {
        ...res.data,
        operations: [],
      };
      setProcesses((prev) => {
        const copy = [...prev];
        if (data.insert_after_sequence_no !== undefined && data.insert_after_sequence_no !== null) {
          const idx = copy.findIndex((p) => p.sequence_no === data.insert_after_sequence_no);
          if (idx >= 0) {
            copy.splice(idx + 1, 0, createdProc);
            return copy;
          }
        }
        copy.push(createdProc);
        return copy;
      });
      showToast('Main Process added to recipe route');
      syncProcessesSilently();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to add Main Process');
      throw err;
    }
  };

  const handleMoveMainProcess = async (idx: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= processes.length) return;

    const reordered = [...processes];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);

    setProcesses(reordered);

    try {
      await api.put(`/lab-trials/${trialId}/processes/reorder`, {
        process_ids: reordered.map((p) => p.id),
      });
      syncProcessesSilently();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to reorder Main Processes');
      syncProcessesSilently();
    }
  };

  const handleDeleteMainProcess = async (procId: string) => {
    if (!confirm('Are you sure you want to delete this Main Process and all its operations?')) {
      return;
    }
    setProcesses((prev) => prev.filter((p) => p.id !== procId));
    try {
      await api.delete(`/lab-trials/${trialId}/processes/${procId}`);
      showToast('Main Process removed');
      syncProcessesSilently();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to delete Main Process');
      syncProcessesSilently();
    }
  };

  const handleDuplicateMainProcess = async (procId: string) => {
    try {
      const res = await api.post(`/lab-trials/${trialId}/processes/${procId}/duplicate`);
      const duplicatedProc = res.data;
      setProcesses((prev) => {
        const copy = [...prev];
        const idx = copy.findIndex((p) => p.id === procId);
        if (idx >= 0) {
          copy.splice(idx + 1, 0, duplicatedProc);
          return copy;
        }
        copy.push(duplicatedProc);
        return copy;
      });
      showToast('Main Process duplicated');
      syncProcessesSilently();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to duplicate Main Process');
      syncProcessesSilently();
    }
  };

  // --- Operation Handlers ---
  const handleAddOperation = async (procId: string, data: any) => {
    try {
      const res = await api.post(`/lab-trials/${trialId}/processes/${procId}/operations`, data);
      const newOp = {
        ...res.data,
        instructions: [],
      };
      setProcesses((prev) =>
        prev.map((proc) => {
          if (proc.id !== procId) return proc;
          const currentOps = proc.operations || [];
          const updatedOps = [...currentOps];
          if (data.insert_after_sequence_no !== undefined && data.insert_after_sequence_no !== null) {
            const idx = updatedOps.findIndex((o) => o.sequence_no === data.insert_after_sequence_no);
            if (idx >= 0) {
              updatedOps.splice(idx + 1, 0, newOp);
            } else {
              updatedOps.push(newOp);
            }
          } else {
            updatedOps.push(newOp);
          }
          return { ...proc, operations: updatedOps };
        }),
      );
      showToast('Operation added');
      syncProcessesSilently();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to add operation');
      throw err;
    }
  };

  const handleUpdateOperation = async (procId: string, opId: string, data: any) => {
    try {
      const res = await api.put(`/lab-trials/${trialId}/processes/${procId}/operations/${opId}`, data);
      setProcesses((prev) =>
        prev.map((proc) => {
          if (proc.id !== procId) return proc;
          return {
            ...proc,
            operations: (proc.operations || []).map((op: any) => {
              if (op.id !== opId) return op;
              return {
                ...op,
                ...res.data,
                operation_name: data.operation_name ?? op.operation_name,
                notes: data.notes !== undefined ? data.notes : op.notes,
              };
            }),
          };
        }),
      );
      showToast('Operation updated');
      syncProcessesSilently();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to update operation');
      throw err;
    }
  };

  const handleDeleteOperation = async (procId: string, opId: string) => {
    if (!confirm('Delete this operation and all its configured instructions?')) {
      return;
    }
    setProcesses((prev) =>
      prev.map((proc) => {
        if (proc.id !== procId) return proc;
        return {
          ...proc,
          operations: (proc.operations || []).filter((op: any) => op.id !== opId),
        };
      }),
    );
    try {
      await api.delete(`/lab-trials/${trialId}/processes/${procId}/operations/${opId}`);
      showToast('Operation deleted');
      syncProcessesSilently();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to delete operation');
      syncProcessesSilently();
    }
  };

  const handleReorderOperations = async (procId: string, operationIds: string[]) => {
    setProcesses((prev) =>
      prev.map((proc) => {
        if (proc.id !== procId) return proc;
        const opMap = new Map((proc.operations || []).map((o: any) => [o.id, o]));
        const sorted = operationIds.map((id) => opMap.get(id)).filter(Boolean);
        return { ...proc, operations: sorted };
      }),
    );
    try {
      await api.put(
        `/lab-trials/${trialId}/processes/${procId}/operations/reorder`,
        { operation_ids: operationIds },
      );
      syncProcessesSilently();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to reorder operations');
      syncProcessesSilently();
    }
  };

  const handleDuplicateOperation = async (procId: string, opId: string) => {
    try {
      const res = await api.post(
        `/lab-trials/${trialId}/processes/${procId}/operations/${opId}/duplicate`,
      );
      const duplicatedOp = res.data;
      setProcesses((prev) =>
        prev.map((proc) => {
          if (proc.id !== procId) return proc;
          const currentOps = proc.operations || [];
          const updatedOps = [...currentOps];
          const idx = updatedOps.findIndex((o) => o.id === opId);
          if (idx >= 0) {
            updatedOps.splice(idx + 1, 0, duplicatedOp);
          } else {
            updatedOps.push(duplicatedOp);
          }
          return { ...proc, operations: updatedOps };
        }),
      );
      showToast('Operation duplicated');
      syncProcessesSilently();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to duplicate operation');
      syncProcessesSilently();
    }
  };

  // --- Instruction Handlers ---
  const handleAddInstruction = async (procId: string, opId: string, data: any) => {
    try {
      const { chemical_name, color_name, ...payload } = data;
      const res = await api.post(
        `/lab-trials/${trialId}/processes/${procId}/operations/${opId}/instructions`,
        payload,
      );
      const newInst = res.data;
      const fullInst = {
        ...newInst,
        chemical_name: newInst.chemical_name || chemical_name,
        color_name: newInst.color_name || color_name,
      };

      setProcesses((prev) =>
        prev.map((proc) => {
          if (proc.id !== procId) return proc;
          return {
            ...proc,
            operations: (proc.operations || []).map((op: any) => {
              if (op.id !== opId) return op;
              return {
                ...op,
                instructions: [...(op.instructions || []), fullInst],
              };
            }),
          };
        }),
      );
      showToast('Instruction added');
      syncProcessesSilently();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to add instruction');
      throw err;
    }
  };

  const handleUpdateInstruction = async (
    procId: string,
    opId: string,
    instId: string,
    data: any,
  ) => {
    try {
      const { chemical_name, color_name, ...payload } = data;
      const res = await api.put(
        `/lab-trials/${trialId}/processes/${procId}/operations/${opId}/instructions/${instId}`,
        payload,
      );
      const updatedInst = res.data;

      setProcesses((prev) =>
        prev.map((proc) => {
          if (proc.id !== procId) return proc;
          return {
            ...proc,
            operations: (proc.operations || []).map((op: any) => {
              if (op.id !== opId) return op;
              return {
                ...op,
                instructions: (op.instructions || []).map((inst: any) => {
                  if (inst.id !== instId) return inst;
                  return {
                    ...inst,
                    ...updatedInst,
                    params: updatedInst.params || payload.params || inst.params,
                    chemical_name: updatedInst.chemical_name || chemical_name || inst.chemical_name,
                    color_name: updatedInst.color_name || color_name || inst.color_name,
                  };
                }),
              };
            }),
          };
        }),
      );
      showToast('Instruction updated');
      syncProcessesSilently();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to update instruction');
      throw err;
    }
  };

  const handleDeleteInstruction = async (
    procId: string,
    opId: string,
    instId: string,
  ) => {
    setProcesses((prev) =>
      prev.map((proc) => {
        if (proc.id !== procId) return proc;
        return {
          ...proc,
          operations: (proc.operations || []).map((op: any) => {
            if (op.id !== opId) return op;
            return {
              ...op,
              instructions: (op.instructions || []).filter((i: any) => i.id !== instId),
            };
          }),
        };
      }),
    );
    try {
      await api.delete(
        `/lab-trials/${trialId}/processes/${procId}/operations/${opId}/instructions/${instId}`,
      );
      showToast('Instruction removed');
      syncProcessesSilently();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to delete instruction');
      syncProcessesSilently();
    }
  };

  const handleReorderInstructions = async (
    procId: string,
    opId: string,
    instructionIds: string[],
  ) => {
    setProcesses((prev) =>
      prev.map((proc) => {
        if (proc.id !== procId) return proc;
        return {
          ...proc,
          operations: (proc.operations || []).map((op: any) => {
            if (op.id !== opId) return op;
            const instMap = new Map((op.instructions || []).map((i: any) => [i.id, i]));
            const sorted = instructionIds.map((id) => instMap.get(id)).filter(Boolean);
            return {
              ...op,
              instructions: sorted,
            };
          }),
        };
      }),
    );
    try {
      await api.put(
        `/lab-trials/${trialId}/processes/${procId}/operations/${opId}/instructions/reorder`,
        { instruction_ids: instructionIds },
      );
      syncProcessesSilently();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to reorder instructions');
      syncProcessesSilently();
    }
  };

  const handleDuplicateInstruction = async (
    procId: string,
    opId: string,
    instId: string,
  ) => {
    try {
      const res = await api.post(
        `/lab-trials/${trialId}/processes/${procId}/operations/${opId}/instructions/${instId}/duplicate`,
      );
      const duplicatedInst = res.data;
      setProcesses((prev) =>
        prev.map((proc) => {
          if (proc.id !== procId) return proc;
          return {
            ...proc,
            operations: (proc.operations || []).map((op: any) => {
              if (op.id !== opId) return op;
              const currentInsts = op.instructions || [];
              const updatedInsts = [...currentInsts];
              const idx = updatedInsts.findIndex((i) => i.id === instId);
              if (idx >= 0) {
                updatedInsts.splice(idx + 1, 0, duplicatedInst);
              } else {
                updatedInsts.push(duplicatedInst);
              }
              return {
                ...op,
                instructions: updatedInsts,
              };
            }),
          };
        }),
      );
      showToast('Action instruction duplicated');
      syncProcessesSilently();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to duplicate instruction');
      syncProcessesSilently();
    }
  };

  // Compute metrics
  const totalOperations = processes.reduce(
    (acc, p) => acc + (p.operations?.length || 0),
    0,
  );
  const totalInstructions = processes.reduce(
    (acc, p) =>
      acc +
      (p.operations || []).reduce(
        (opAcc: number, o: any) => opAcc + (o.instructions?.length || 0),
        0,
      ),
    0,
  );

  return (
    <div className="space-y-4">
      {/* Process Route Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              Process Route Architecture
            </h2>
            <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">
              v2 Hierarchy
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Main Process instances → Ordered Operations → Action Instructions & Parameters
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Summary stats */}
          {processes.length > 0 && (
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-medium text-slate-600">
              <span>{processes.length} Processes</span>
              <span>•</span>
              <span>{totalOperations} Operations</span>
              <span>•</span>
              <span>{totalInstructions} Actions</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => fetchProcesses(true)}
            disabled={isRefreshing}
            title="Refresh Route"
            className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>

          {editable && (
            <button
              type="button"
              onClick={() => setIsAddProcessModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Main Process</span>
            </button>
          )}
        </div>
      </div>

      {/* Status Notifications */}
      {error && (
        <div className="flex items-center gap-2 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading State */}
      {isLoading ? (
        <div className="py-16 text-center border border-slate-200 rounded-2xl bg-white">
          <RefreshCw className="w-8 h-8 mx-auto text-blue-600 animate-spin mb-2" />
          <p className="text-sm font-medium text-slate-600">
            Loading process route sequence...
          </p>
        </div>
      ) : processes.length === 0 ? (
        /* Empty State */
        <div className="py-16 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-white p-8">
          <Layers className="w-12 h-12 mx-auto text-slate-300 mb-3" />
          <h3 className="text-base font-semibold text-slate-800">
            No Main Processes Added Yet
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Build the lab trial route by adding overarching Main Processes (e.g. Scouring, Dyeing, Soaping). Each Main Process contains ordered operations and chemical or thermal action steps.
          </p>
          {editable && (
            <button
              type="button"
              onClick={() => setIsAddProcessModalOpen(true)}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Main Process</span>
            </button>
          )}
        </div>
      ) : (
        /* Main Processes Tree */
        <div className="space-y-4">
          {processes.map((proc, procIdx) => (
            <MainProcessCard
              key={proc.id}
              process={proc}
              index={procIdx}
              total={processes.length}
              editable={editable}
              isExpanded={!collapsedProcesses[proc.id]}
              onToggleExpand={() => toggleProcessExpand(proc.id)}
              chemicals={chemicals}
              colors={colors}
              units={units}
              onUnitCreated={handleUnitCreated}
              onNavigateToCreate={navigateToCreate}
              restoredState={
                restoredOpId
                  ? {
                      opId: restoredOpId,
                      instId: restoredInstId,
                      draft: restoredDraft,
                    }
                  : null
              }
              onClearRestored={() => {
                setRestoredOpId(null);
                setRestoredInstId(null);
                setRestoredDraft(null);
              }}
              onMoveUp={() => handleMoveMainProcess(procIdx, 'up')}
              onMoveDown={() => handleMoveMainProcess(procIdx, 'down')}
              onDuplicate={() => handleDuplicateMainProcess(proc.id)}
              onDelete={() => handleDeleteMainProcess(proc.id)}
              onAddOperation={(data) => handleAddOperation(proc.id, data)}
              onUpdateOperation={(opId, data) => handleUpdateOperation(proc.id, opId, data)}
              onDuplicateOperation={(opId) => handleDuplicateOperation(proc.id, opId)}
              onDeleteOperation={(opId) => handleDeleteOperation(proc.id, opId)}
              onReorderOperations={(opIds) => handleReorderOperations(proc.id, opIds)}
              onAddInstruction={(opId, data) => handleAddInstruction(proc.id, opId, data)}
              onUpdateInstruction={(opId, instId, data) =>
                handleUpdateInstruction(proc.id, opId, instId, data)
              }
              onDuplicateInstruction={(opId, instId) =>
                handleDuplicateInstruction(proc.id, opId, instId)
              }
              onDeleteInstruction={(opId, instId) =>
                handleDeleteInstruction(proc.id, opId, instId)
              }
              onReorderInstructions={(opId, instIds) =>
                handleReorderInstructions(proc.id, opId, instIds)
              }
            />
          ))}

          {/* Add Another Main Process Button */}
          {editable && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setIsAddProcessModalOpen(true)}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl border-2 border-dashed border-slate-300 text-sm font-semibold text-slate-600 hover:border-blue-500 hover:text-blue-600 hover:bg-blue-50/20 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Add Another Main Process</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Add Main Process Modal */}
      <AddMainProcessModal
        isOpen={isAddProcessModalOpen}
        onClose={() => {
          setIsAddProcessModalOpen(false);
          setRestoredProcessId(undefined);
        }}
        onSave={handleAddMainProcess}
        processMasters={processMasters}
        existingProcesses={processes}
        onNavigateToCreate={navigateToCreate}
        initialSelectedProcessId={restoredProcessId}
      />
      {/* Floating Success Toast (Zero Layout Shift) */}
      {successMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-xl bg-slate-900 text-white shadow-2xl text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}
    </div>
  );
};
