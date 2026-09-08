/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React, { useState } from 'react';
import { InstructionRow } from './InstructionRow';
import { AddEditInstructionForm } from './AddEditInstructionForm';
import {
  ChevronUp,
  ChevronDown,
  Trash2,
  Plus,
  Edit2,
  Check,
  X,
  Layers,
  Copy,
} from 'lucide-react';

interface OperationCardProps {
  operation: any;
  index: number;
  total: number;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
  onDuplicate?: () => void;
  onUpdate: (data: { operation_name?: string; notes?: string }) => Promise<void>;
  onAddInstruction: (data: any) => Promise<void>;
  onUpdateInstruction: (instId: string, data: any) => Promise<void>;
  onDeleteInstruction: (instId: string) => Promise<void>;
  onDuplicateInstruction?: (instId: string) => Promise<void> | void;
  onReorderInstructions: (instructionIds: string[]) => Promise<void>;
  chemicals: any[];
  colors: any[];
  units?: string[];
  onUnitCreated?: (newUnit: string) => void;
  editable?: boolean;
  onNavigateToCreate?: (route: string, targetKey: string, draft: any) => void;
  restoredState?: { opId?: string; instId?: string | null; draft?: any } | null;
  onClearRestored?: () => void;
}

export const OperationCard: React.FC<OperationCardProps> = ({
  operation,
  index,
  total,
  onMoveUp,
  onMoveDown,
  onDelete,
  onDuplicate,
  onUpdate,
  onAddInstruction,
  onUpdateInstruction,
  onDeleteInstruction,
  onDuplicateInstruction,
  onReorderInstructions,
  chemicals,
  colors,
  units,
  onUnitCreated,
  editable = true,
  onNavigateToCreate,
  restoredState,
  onClearRestored,
}) => {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(operation.operation_name);
  const [isAddingInstruction, setIsAddingInstruction] = useState(false);
  const [editingInstructionId, setEditingInstructionId] = useState<string | null>(null);
  const [activeRestoredDraft, setActiveRestoredDraft] = useState<any>(null);

  React.useEffect(() => {
    setTitleDraft(operation.operation_name);
  }, [operation.operation_name]);

  React.useEffect(() => {
    if (restoredState && restoredState.opId === operation.id && restoredState.draft) {
      setActiveRestoredDraft(restoredState.draft);
      if (restoredState.instId) {
        setEditingInstructionId(restoredState.instId);
        setIsAddingInstruction(false);
      } else {
        setIsAddingInstruction(true);
        setEditingInstructionId(null);
      }
      onClearRestored?.();
    }
  }, [restoredState, operation.id, onClearRestored]);

  const instructions = operation.instructions || [];

  const handleSaveTitle = async () => {
    if (!titleDraft.trim()) return;
    await onUpdate({ operation_name: titleDraft.trim() });
    setIsEditingTitle(false);
  };

  const handleMoveInstruction = async (instIdx: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? instIdx - 1 : instIdx + 1;
    if (targetIdx < 0 || targetIdx >= instructions.length) return;

    const reordered = [...instructions];
    const [moved] = reordered.splice(instIdx, 1);
    reordered.splice(targetIdx, 0, moved);

    await onReorderInstructions(reordered.map((i) => i.id));
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 transition-all">
      {/* Operation Header */}
      <div className="flex items-center justify-between gap-3 mb-3 pb-2.5 border-b border-slate-200">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {/* Operation sequence */}
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-slate-200 text-slate-700 text-xs font-bold font-mono shrink-0">
            {index + 1}
          </span>

          {/* Operation Title / Inline Edit */}
          {isEditingTitle ? (
            <div className="flex items-center gap-1.5 flex-1 max-w-sm">
              <input
                type="text"
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveTitle();
                  if (e.key === 'Escape') {
                    setTitleDraft(operation.operation_name);
                    setIsEditingTitle(false);
                  }
                }}
                className="w-full text-sm font-semibold rounded-md border border-blue-400 bg-white px-2 py-1 text-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveTitle}
                className="p-1 rounded text-emerald-600 hover:bg-emerald-50"
              >
                <Check className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setTitleDraft(operation.operation_name);
                  setIsEditingTitle(false);
                }}
                className="p-1 rounded text-slate-400 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <h4 className="font-semibold text-sm text-slate-800 truncate">
                {operation.operation_name}
              </h4>
              {editable && (
                <button
                  type="button"
                  onClick={() => setIsEditingTitle(true)}
                  title="Rename Operation"
                  className="p-1 text-slate-400 hover:text-slate-600 rounded"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {operation.sub_process_name && operation.sub_process_name !== operation.operation_name && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-600 shrink-0">
              Template: {operation.sub_process_name}
            </span>
          )}

          <span className="text-[11px] text-slate-400 shrink-0 ml-auto">
            {instructions.length} {instructions.length === 1 ? 'action' : 'actions'}
          </span>
        </div>

        {/* Operation Controls */}
        {editable && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={index === 0}
              onClick={onMoveUp}
              title="Move Operation Up"
              className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200 disabled:opacity-30 disabled:pointer-events-none transition-colors"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={index === total - 1}
              onClick={onMoveDown}
              title="Move Operation Down"
              className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200 disabled:opacity-30 disabled:pointer-events-none transition-colors"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onDuplicate}
              title="Duplicate Operation"
              className="p-1 rounded text-slate-400 hover:text-purple-600 hover:bg-slate-200 transition-colors"
            >
              <Copy className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              title="Delete Operation"
              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Instructions Sequence List */}
      <div className="space-y-2">
        {instructions.length === 0 && !isAddingInstruction && (
          <div className="py-4 text-center border border-dashed border-slate-300 rounded-lg">
            <Layers className="w-6 h-6 mx-auto text-slate-300 mb-1" />
            <p className="text-xs text-slate-500">
              No actions configured for this operation yet.
            </p>
            {editable && (
              <button
                type="button"
                onClick={() => setIsAddingInstruction(true)}
                className="mt-2 text-xs font-semibold text-blue-600 hover:underline"
              >
                + Add first action / chemical
              </button>
            )}
          </div>
        )}

        {instructions.map((inst: any, instIdx: number) => {
          if (editingInstructionId === inst.id) {
            return (
              <AddEditInstructionForm
                key={inst.id}
                initialData={activeRestoredDraft || inst}
                chemicals={chemicals}
                colors={colors}
                units={units}
                onUnitCreated={onUnitCreated}
                onNavigateToCreate={(route, key, draft) =>
                  onNavigateToCreate?.(route, key, {
                    opId: operation.id,
                    instId: inst.id,
                    draft,
                  })
                }
                onSave={async (data) => {
                  await onUpdateInstruction(inst.id, data);
                  setEditingInstructionId(null);
                  setActiveRestoredDraft(null);
                }}
                onCancel={() => {
                  setEditingInstructionId(null);
                  setActiveRestoredDraft(null);
                }}
              />
            );
          }

          return (
            <InstructionRow
              key={inst.id}
              instruction={inst}
              index={instIdx}
              total={instructions.length}
              editable={editable}
              onMoveUp={() => handleMoveInstruction(instIdx, 'up')}
              onMoveDown={() => handleMoveInstruction(instIdx, 'down')}
              onEdit={() => {
                setIsAddingInstruction(false);
                setEditingInstructionId(inst.id);
                setActiveRestoredDraft(null);
              }}
              onDuplicate={() => onDuplicateInstruction?.(inst.id)}
              onDelete={() => onDeleteInstruction(inst.id)}
            />
          );
        })}

        {/* Add New Instruction Inline Form */}
        {isAddingInstruction && (
          <AddEditInstructionForm
            initialData={activeRestoredDraft}
            chemicals={chemicals}
            colors={colors}
            units={units}
            onUnitCreated={onUnitCreated}
            onNavigateToCreate={(route, key, draft) =>
              onNavigateToCreate?.(route, key, {
                opId: operation.id,
                instId: null,
                draft,
              })
            }
            onSave={async (data) => {
              await onAddInstruction(data);
              setIsAddingInstruction(false);
              setActiveRestoredDraft(null);
            }}
            onCancel={() => {
              setIsAddingInstruction(false);
              setActiveRestoredDraft(null);
            }}
          />
        )}
      </div>

      {/* Add Instruction Button */}
      {editable && !isAddingInstruction && (
        <div className="mt-3 pt-2">
          <button
            type="button"
            onClick={() => {
              setEditingInstructionId(null);
              setIsAddingInstruction(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50 rounded-lg transition-colors border border-dashed border-blue-300"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Action / Dosing / Wash</span>
          </button>
        </div>
      )}
    </div>
  );
};
