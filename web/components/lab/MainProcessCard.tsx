/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React, { useState } from 'react';
import { OperationCard } from './OperationCard';
import { AddOperationModal } from './AddOperationModal';
import {
  ChevronUp,
  ChevronDown,
  Trash2,
  Plus,
  ChevronRight,
  GitBranch,
  Copy,
} from 'lucide-react';

interface MainProcessCardProps {
  process: any;
  index: number;
  total: number;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
  onDuplicate?: () => void;
  onAddOperation: (data: any) => Promise<void>;
  onUpdateOperation: (opId: string, data: any) => Promise<void>;
  onDeleteOperation: (opId: string) => Promise<void>;
  onDuplicateOperation?: (opId: string) => Promise<void>;
  onReorderOperations: (operationIds: string[]) => Promise<void>;
  onAddInstruction: (opId: string, data: any) => Promise<void>;
  onUpdateInstruction: (opId: string, instId: string, data: any) => Promise<void>;
  onDeleteInstruction: (opId: string, instId: string) => Promise<void>;
  onDuplicateInstruction?: (opId: string, instId: string) => Promise<void>;
  onReorderInstructions: (opId: string, instructionIds: string[]) => Promise<void>;
  chemicals: any[];
  colors: any[];
  units?: string[];
  onUnitCreated?: (unit: string) => void;
  editable?: boolean;
  onNavigateToCreate?: (route: string, targetKey: string, draft: any) => void;
  restoredState?: { opId?: string; instId?: string | null; draft?: any } | null;
  onClearRestored?: () => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

export const MainProcessCard: React.FC<MainProcessCardProps> = ({
  process,
  index,
  total,
  onMoveUp,
  onMoveDown,
  onDelete,
  onDuplicate,
  onAddOperation,
  onUpdateOperation,
  onDeleteOperation,
  onDuplicateOperation,
  onReorderOperations,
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
  isExpanded: isExpandedProp,
  onToggleExpand,
}) => {
  const [internalExpanded, setInternalExpanded] = useState<boolean>(true);
  const isExpanded = isExpandedProp !== undefined ? isExpandedProp : internalExpanded;
  const toggleExpand = onToggleExpand || (() => setInternalExpanded(!internalExpanded));
  const [isAddOpModalOpen, setIsAddOpModalOpen] = useState<boolean>(false);

  const operations = process.operations || [];

  const handleMoveOperation = async (opIdx: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? opIdx - 1 : opIdx + 1;
    if (targetIdx < 0 || targetIdx >= operations.length) return;

    const reordered = [...operations];
    const [moved] = reordered.splice(opIdx, 1);
    reordered.splice(targetIdx, 0, moved);

    await onReorderOperations(reordered.map((o) => o.id));
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden transition-all">
      {/* Main Process Card Header */}
      <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-gradient-to-r from-slate-50 via-white to-slate-50 border-b border-slate-200">
        <div
          onClick={toggleExpand}
          className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer select-none"
        >
          <button
            type="button"
            className="p-1 -ml-1 text-slate-400 hover:text-slate-600 transition-transform"
          >
            <ChevronRight
              className={`w-4 h-4 transition-transform duration-200 ${
                isExpanded ? 'rotate-90 text-blue-600' : ''
              }`}
            />
          </button>

          {/* Process Sequence */}
          <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-blue-600 text-white font-bold text-xs font-mono shrink-0 shadow-xs">
            {index + 1}
          </span>

          {/* Process Name & Details */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-base text-slate-900 truncate">
                {process.process_name}
              </h3>
              {process.process_code && (
                <span className="px-2 py-0.5 rounded text-xs font-mono font-medium bg-slate-100 text-slate-600">
                  {process.process_code}
                </span>
              )}
              {process.required_machine_class && (
                <span className="px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {process.required_machine_class}
                </span>
              )}
            </div>
            {process.notes && (
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {process.notes}
              </p>
            )}
          </div>

          <span className="text-xs text-slate-400 shrink-0 font-medium mr-2">
            {operations.length} {operations.length === 1 ? 'operation' : 'operations'}
          </span>
        </div>

        {/* Reorder and Delete Controls */}
        {editable && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={index === 0}
              onClick={onMoveUp}
              title="Move Main Process Up"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-colors"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={index === total - 1}
              onClick={onMoveDown}
              title="Move Main Process Down"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-colors"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onDuplicate}
              title="Duplicate Main Process"
              className="p-1.5 rounded-lg text-slate-400 hover:text-purple-600 hover:bg-slate-100 transition-colors"
            >
              <Copy className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              title="Delete Main Process"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Main Process Body (Operations List) */}
      {isExpanded && (
        <div className="p-5 space-y-4">
          {operations.length === 0 ? (
            <div className="py-8 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              <GitBranch className="w-8 h-8 mx-auto text-slate-300 mb-2" />
              <h4 className="text-sm font-semibold text-slate-700">
                No Operations in {process.process_name}
              </h4>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Add ordered operations like Chemical Preparation, Wash cycles, or Main Scouring to structure this stage.
              </p>
              {editable && (
                <button
                  type="button"
                  onClick={() => setIsAddOpModalOpen(true)}
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add First Operation</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {operations.map((op: any, opIdx: number) => (
                <OperationCard
                  key={op.id}
                  operation={op}
                  index={opIdx}
                  total={operations.length}
                  editable={editable}
                  chemicals={chemicals}
                  colors={colors}
                  units={units}
                  onUnitCreated={onUnitCreated}
                  onNavigateToCreate={onNavigateToCreate}
                  restoredState={restoredState}
                  onClearRestored={onClearRestored}
                  onMoveUp={() => handleMoveOperation(opIdx, 'up')}
                  onMoveDown={() => handleMoveOperation(opIdx, 'down')}
                  onDuplicate={
                    onDuplicateOperation
                      ? () => onDuplicateOperation(op.id)
                      : undefined
                  }
                  onDelete={() => onDeleteOperation(op.id)}
                  onUpdate={(data) => onUpdateOperation(op.id, data)}
                  onAddInstruction={(data) => onAddInstruction(op.id, data)}
                  onUpdateInstruction={(instId, data) =>
                    onUpdateInstruction(op.id, instId, data)
                  }
                  onDuplicateInstruction={
                    onDuplicateInstruction
                      ? (instId) => onDuplicateInstruction(op.id, instId)
                      : undefined
                  }
                  onDeleteInstruction={(instId) =>
                    onDeleteInstruction(op.id, instId)
                  }
                  onReorderInstructions={(instructionIds) =>
                    onReorderInstructions(op.id, instructionIds)
                  }
                />
              ))}

              {editable && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddOpModalOpen(true)}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-blue-600 hover:bg-slate-100 rounded-xl transition-colors border border-slate-300"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Operation to {process.process_name}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Add Operation Modal */}
      <AddOperationModal
        isOpen={isAddOpModalOpen}
        onClose={() => setIsAddOpModalOpen(false)}
        onSave={async (data) => {
          await onAddOperation(data);
          setIsAddOpModalOpen(false);
        }}
        existingOperations={operations}
        mainProcessName={process.process_name}
      />
    </div>
  );
};
