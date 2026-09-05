/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React, { useState } from 'react';
import { X, Plus, AlertCircle } from 'lucide-react';

interface AddOperationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: {
    operation_name: string;
    notes?: string;
    insert_after_sequence_no?: number;
  }) => Promise<void>;
  existingOperations: any[];
  mainProcessName?: string;
}

export const AddOperationModal: React.FC<AddOperationModalProps> = ({
  isOpen,
  onClose,
  onSave,
  existingOperations,
  mainProcessName,
}) => {
  const [operationName, setOperationName] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [positionChoice, setPositionChoice] = useState<'end' | 'start' | 'after'>('end');
  const [insertAfterSeq, setInsertAfterSeq] = useState<number | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!operationName.trim()) {
      setError('Please provide an operation name.');
      return;
    }

    let insertSeq: number | undefined = undefined;
    if (positionChoice === 'start') {
      insertSeq = -1; // special indicator to insert at top
    } else if (positionChoice === 'after') {
      insertSeq = insertAfterSeq;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onSave({
        operation_name: operationName.trim(),
        notes: notes.trim() || undefined,
        insert_after_sequence_no: insertSeq === -1 ? undefined : insertSeq,
      });
      // Reset form
      setOperationName('');
      setNotes('');
      setPositionChoice('end');
      onClose();
    } catch (err: any) {
      setError(
        err?.response?.data?.message || err?.message || 'Failed to add operation',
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
              Add Operation
            </h3>
            {mainProcessName && (
              <p className="text-xs text-slate-500 mt-0.5">
                Adding to: <span className="font-medium text-slate-700">{mainProcessName}</span>
              </p>
            )}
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

          {/* Operation Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Operation Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Chemical Preparation, Scouring, Neutralization"
              value={operationName}
              onChange={(e) => {
                setOperationName(e.target.value);
                setError(null);
              }}
              autoFocus
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          {/* Position in Sequence */}
          {existingOperations.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Position in Process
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
                    if (existingOperations.length > 0 && !insertAfterSeq) {
                      setInsertAfterSeq(existingOperations[0].sequence_no);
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
                    value={insertAfterSeq ?? existingOperations[0]?.sequence_no}
                    onChange={(e) => setInsertAfterSeq(Number(e.target.value))}
                    className="w-full text-xs rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-slate-900"
                  >
                    {existingOperations.map((op, idx) => (
                      <option key={op.id} value={op.sequence_no}>
                        After #{idx + 1}: {op.operation_name}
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
              Operation Notes (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Ensure liquor ratio 1:8"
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
              <span>{isSubmitting ? 'Adding...' : 'Add Operation'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
