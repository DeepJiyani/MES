/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React from 'react';
import { INSTRUCTION_TYPES } from '@/lib/instruction-types';
import {
  ChevronUp,
  ChevronDown,
  Edit2,
  Trash2,
  Copy,
  FlaskConical,
  Palette,
  Flame,
  Clock,
  Waves,
  CheckCircle2,
  FileText,
} from 'lucide-react';

interface InstructionRowProps {
  instruction: any;
  index: number;
  total: number;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onDuplicate?: () => void;
  editable?: boolean;
}

export const InstructionRow: React.FC<InstructionRowProps> = ({
  instruction,
  index,
  total,
  onMoveUp,
  onMoveDown,
  onEdit,
  onDelete,
  onDuplicate,
  editable = true,
}) => {
  const meta = INSTRUCTION_TYPES[instruction.instruction_type] || {
    label: instruction.instruction_type,
    badgeColor: 'bg-slate-100 text-slate-800 border-slate-200',
    category: 'Custom',
  };

  const params = instruction.params || {};

  const getIcon = () => {
    switch (instruction.instruction_type) {
      case 'ADD_CHEMICAL':
        return <FlaskConical className="w-3.5 h-3.5" />;
      case 'ADD_COLOR_DYE':
        return <Palette className="w-3.5 h-3.5" />;
      case 'TEMPERATURE':
      case 'TEMPERATURE_RAMP':
      case 'HOT_WASH':
        return <Flame className="w-3.5 h-3.5" />;
      case 'HOLD':
      case 'RUN':
        return <Clock className="w-3.5 h-3.5" />;
      case 'FILL':
      case 'DRAIN':
      case 'COLD_WASH':
        return <Waves className="w-3.5 h-3.5" />;
      case 'PH_CHECK':
      case 'SAMPLE_CHECK':
        return <CheckCircle2 className="w-3.5 h-3.5" />;
      default:
        return <FileText className="w-3.5 h-3.5" />;
    }
  };

  const renderSummary = () => {
    switch (instruction.instruction_type) {
      case 'ADD_CHEMICAL':
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-slate-900">
              {instruction.chemical_name || 'Chemical'}
            </span>
            {instruction.chemical_code && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
                {instruction.chemical_code}
              </span>
            )}
            <span className="text-blue-600 font-medium">
              — {params.dosage} {params.unit}
            </span>
          </div>
        );

      case 'ADD_COLOR_DYE':
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-slate-900">
              {instruction.color_name || 'Color'}
            </span>
            {instruction.color_code && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-fuchsia-50 text-fuchsia-700 font-mono">
                {instruction.color_code}
              </span>
            )}
            {instruction.color_group && (
              <span className="text-xs text-slate-400">
                ({instruction.color_group})
              </span>
            )}
            <span className="text-fuchsia-600 font-medium">
              — {params.dosage} {params.unit}
            </span>
          </div>
        );

      case 'TEMPERATURE_RAMP':
        return (
          <span className="text-slate-800">
            Ramp{' '}
            {params.start_temp ? (
              <>
                <span className="font-semibold">{params.start_temp}°C</span> →{' '}
              </>
            ) : (
              'to '
            )}
            <span className="font-semibold">{params.end_temp}°C</span> @{' '}
            <span className="font-medium text-amber-600">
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
            <span className="font-semibold">
              {params.duration} {params.time_unit || 'min'}
            </span>
            {params.temperature ? (
              <span>
                {' '}
                at <span className="font-medium">{params.temperature}°C</span>
              </span>
            ) : null}
          </span>
        );

      case 'TEMPERATURE':
        return (
          <span className="text-slate-800">
            Set temperature to{' '}
            <span className="font-semibold text-rose-600">
              {params.value} {params.unit || '°C'}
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
            <span className="font-semibold text-emerald-600">
              {params.duration} {params.time_unit || 'min'}
            </span>
          </span>
        );

      case 'FILL':
        return (
          <span className="text-slate-800">
            Fill bath liquor
            {params.volume ? (
              <span className="font-semibold text-cyan-600">
                {' '}
                — {params.volume} {params.unit || 'L'}
              </span>
            ) : (
              ' to liquor level'
            )}
          </span>
        );

      case 'DRAIN':
        return (
          <span className="text-slate-700 font-medium">
            Drain liquor bath
          </span>
        );

      case 'COLD_WASH':
        return (
          <span className="text-slate-800">
            Cold water rinse
            {params.duration && (
              <span>
                {' '}
                for <span className="font-semibold">{params.duration} {params.time_unit || 'min'}</span>
              </span>
            )}
            {params.cycles && (
              <span className="text-slate-500"> ({params.cycles} cycles)</span>
            )}
          </span>
        );

      case 'HOT_WASH':
        return (
          <span className="text-slate-800">
            Hot water wash
            {params.temperature && (
              <span> @ <span className="font-semibold">{params.temperature}°C</span></span>
            )}
            {params.duration && (
              <span> for <span className="font-semibold">{params.duration} {params.time_unit || 'min'}</span></span>
            )}
          </span>
        );

      case 'PH_CHECK':
        return (
          <span className="text-slate-800">
            Verify pH:{' '}
            <span className="font-semibold text-purple-600">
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
            {params.description || 'Custom instruction'}
          </span>
        );

      default:
        return (
          <span className="text-slate-700">
            {JSON.stringify(params)}
          </span>
        );
    }
  };

  return (
    <div className="group flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-slate-200 bg-white hover:border-slate-300 transition-colors shadow-xs">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {/* Step sequence indicator */}
        <span className="text-xs font-mono font-medium text-slate-400 w-5 shrink-0 text-center">
          {index + 1}.
        </span>

        {/* Type Badge */}
        <span
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border shrink-0 ${meta.badgeColor}`}
        >
          {getIcon()}
          <span>{meta.label}</span>
        </span>

        {/* Dynamic Summary */}
        <div className="text-xs min-w-0 truncate flex-1">
          {renderSummary()}
          {instruction.notes && (
            <p className="text-[11px] text-slate-400 truncate mt-0.5 italic">
              Note: {instruction.notes}
            </p>
          )}
        </div>
      </div>

      {/* Actions */}
      {editable && (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={index === 0}
            onClick={onMoveUp}
            title="Move Up"
            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={onMoveDown}
            title="Move Down"
            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onEdit}
            title="Edit Instruction"
            className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            title="Duplicate Action"
            className="p-1 rounded text-slate-400 hover:text-purple-600 hover:bg-purple-50 transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="Delete Instruction"
            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
