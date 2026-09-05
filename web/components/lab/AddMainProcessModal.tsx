/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React, { useState, useCallback } from 'react';
import { X, Plus, AlertCircle } from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { Autocomplete, AutocompleteOption } from '@/components/ui/Autocomplete';
import { api } from '@/lib/api';

interface AddMainProcessModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: {
    process_id: string;
    notes?: string;
    insert_after_sequence_no?: number;
  }) => Promise<void>;
  processMasters?: any[];
  existingProcesses: any[];
  onNavigateToCreate?: (route: string, targetKey: string, currentData: any) => void;
  initialSelectedProcessId?: string;
}

export const AddMainProcessModal: React.FC<AddMainProcessModalProps> = ({
  isOpen,
  onClose,
  onSave,
  processMasters = [],
  existingProcesses,
  onNavigateToCreate,
  initialSelectedProcessId,
}) => {
  const [selectedProcessId, setSelectedProcessId] = useState<string>(
    initialSelectedProcessId || '',
  );
  const [notes, setNotes] = useState<string>('');
  const [positionChoice, setPositionChoice] = useState<'end' | 'start' | 'after'>('end');
  const [insertAfterSeq, setInsertAfterSeq] = useState<number | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchProcesses = useCallback(async (query: string): Promise<AutocompleteOption[]> => {
    try {
      const q = query.trim();
      const res = await api.get(`/processes?search=${encodeURIComponent(q)}&pageSize=20&status=ACTIVE`);
      const data = res.data?.data || res.data || [];
      return data.map((p: any) => ({
        id: p.id,
        label: p.process_name,
        subLabel: `(${p.process_code})${p.required_machine_class ? ' • ' + p.required_machine_class : ''}`,
      }));
    } catch (err) {
      console.error('Failed to search processes:', err);
      return [];
    }
  }, []);

  const resolveProcess = useCallback(async (id: string): Promise<AutocompleteOption | null> => {
    try {
      const res = await api.get(`/processes/${id}`);
      const p = res.data;
      if (p) {
        return {
          id: p.id,
          label: p.process_name,
          subLabel: `(${p.process_code})${p.required_machine_class ? ' • ' + p.required_machine_class : ''}`,
        };
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  React.useEffect(() => {
    if (initialSelectedProcessId) {
      setSelectedProcessId(initialSelectedProcessId);
    }
  }, [initialSelectedProcessId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProcessId) {
      setError('Please select a Main Process from the master list.');
      return;
    }

    let insertSeq: number | undefined = undefined;
    if (positionChoice === 'start') {
      insertSeq = -1;
    } else if (positionChoice === 'after') {
      insertSeq = insertAfterSeq;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onSave({
        process_id: selectedProcessId,
        notes: notes.trim() || undefined,
        insert_after_sequence_no: insertSeq === -1 ? undefined : insertSeq,
      });
      setSelectedProcessId('');
      setNotes('');
      setPositionChoice('end');
      onClose();
    } catch (err: any) {
      setError(
        err?.response?.data?.message || err?.message || 'Failed to add main process',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="font-semibold text-slate-900">
              Add Main Process
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Select an overarching process stage (e.g. Scouring, Dyeing, Soaping)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 rounded-lg p-1 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Process Master Selector */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Process Master <span className="text-rose-500">*</span>
              </label>
              <AddNewButton
                onAddNew={() => {
                  if (onNavigateToCreate) {
                    onNavigateToCreate('/processes/new', 'addProcessModal.selectedProcessId', {
                      showAddProcessModal: true,
                      processDraft: {
                        notes,
                        positionChoice,
                        insertAfterSeq,
                      },
                    });
                  } else {
                    window.location.href = `/processes/new?returnUrl=${encodeURIComponent(window.location.pathname + window.location.search)}&targetKey=addProcessModal.selectedProcessId`;
                  }
                }}
                label="+ Add New Process"
              />
            </div>
            <Autocomplete
              value={selectedProcessId}
              resolveOption={resolveProcess}
              fetchOptions={fetchProcesses}
              staticOptions={processMasters.map((pm) => ({
                id: pm.id,
                label: pm.process_name,
                subLabel: `(${pm.process_code})${pm.required_machine_class ? ' • ' + pm.required_machine_class : ''}`,
              }))}
              onChange={(val) => {
                setSelectedProcessId(val);
                setError(null);
              }}
              placeholder="Search or select process master..."
              size="md"
            />
          </div>

          {/* Position in Sequence */}
          {existingProcesses.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Route Order
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPositionChoice('end')}
                  className={`py-1.5 px-2 text-xs font-medium rounded-lg border text-center transition-colors ${
                    positionChoice === 'end'
                      ? 'border-blue-500 bg-blue-50 text-blue-700 font-semibold'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  At End
                </button>
                <button
                  type="button"
                  onClick={() => setPositionChoice('start')}
                  className={`py-1.5 px-2 text-xs font-medium rounded-lg border text-center transition-colors ${
                    positionChoice === 'start'
                      ? 'border-blue-500 bg-blue-50 text-blue-700 font-semibold'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  At Top
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPositionChoice('after');
                    if (existingProcesses.length > 0 && !insertAfterSeq) {
                      setInsertAfterSeq(existingProcesses[0].sequence_no);
                    }
                  }}
                  className={`py-1.5 px-2 text-xs font-medium rounded-lg border text-center transition-colors ${
                    positionChoice === 'after'
                      ? 'border-blue-500 bg-blue-50 text-blue-700 font-semibold'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  After...
                </button>
              </div>

              {positionChoice === 'after' && (
                <div className="mt-2">
                  <select
                    value={insertAfterSeq ?? existingProcesses[0]?.sequence_no}
                    onChange={(e) => setInsertAfterSeq(Number(e.target.value))}
                    className="w-full text-xs rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-slate-900"
                  >
                    {existingProcesses.map((proc, idx) => (
                      <option key={proc.id} value={proc.sequence_no}>
                        After #{idx + 1}: {proc.process_name} ({proc.process_code})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Process Notes (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Scouring stage for cotton/spandex blend"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium shadow-xs disabled:opacity-50 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{isSubmitting ? 'Adding...' : 'Add Main Process'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
