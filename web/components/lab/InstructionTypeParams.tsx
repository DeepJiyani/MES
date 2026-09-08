/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React, { useCallback } from 'react';
import {
  COMMON_UNITS,
  TIME_UNITS,
  TEMP_UNITS,
  RAMP_RATE_UNITS,
  VOLUME_UNITS,
} from '@/lib/instruction-types';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { Autocomplete, AutocompleteOption } from '@/components/ui/Autocomplete';
import { api } from '@/lib/api';

interface InstructionTypeParamsProps {
  instructionType: string;
  params: Record<string, any>;
  onChangeParams: (params: Record<string, any>) => void;
  chemicalId?: string;
  onChangeChemicalId?: (id: string, option?: AutocompleteOption | null) => void;
  colorId?: string;
  onChangeColorId?: (id: string, option?: AutocompleteOption | null) => void;
  chemicals?: any[];
  colors?: any[];
  initialChemicalLabel?: string;
  initialColorLabel?: string;
  units?: string[];
  disabled?: boolean;
  onAddNewChemical?: () => void;
  onAddNewColor?: () => void;
  onAddNewUnit?: () => void;
  checkTypes?: Array<{ value: string; label: string }>;
  onAddNewCheckType?: () => void;
}

export const InstructionTypeParams: React.FC<InstructionTypeParamsProps> = ({
  instructionType,
  params,
  onChangeParams,
  chemicalId,
  onChangeChemicalId,
  colorId,
  onChangeColorId,
  chemicals = [],
  colors = [],
  initialChemicalLabel,
  initialColorLabel,
  units = COMMON_UNITS,
  disabled = false,
  onAddNewChemical,
  onAddNewColor,
  onAddNewUnit,
  checkTypes,
  onAddNewCheckType,
}) => {
  const setField = (key: string, value: any) => {
    onChangeParams({
      ...params,
      [key]: value,
    });
  };

  const fetchChemicals = useCallback(async (query: string): Promise<AutocompleteOption[]> => {
    try {
      const q = (query || '').trim();
      const res = await api.get(`/chemicals?search=${encodeURIComponent(q)}&pageSize=20&status=ACTIVE`);
      const data = res.data?.data || res.data || [];
      return data.map((c: any) => ({
        id: c.id,
        label: c.chemical_name,
        subLabel: `(${c.chemical_code})${c.chemical_group ? ' • ' + c.chemical_group : ''}`,
      }));
    } catch (err) {
      console.error('Failed to search chemicals:', err);
      return [];
    }
  }, []);

  const resolveChemical = useCallback(async (id: string): Promise<AutocompleteOption | null> => {
    try {
      const res = await api.get(`/chemicals/${id}`);
      const c = res.data;
      if (c) {
        return {
          id: c.id,
          label: c.chemical_name,
          subLabel: `(${c.chemical_code})${c.chemical_group ? ' • ' + c.chemical_group : ''}`,
        };
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  const fetchColors = useCallback(async (query: string): Promise<AutocompleteOption[]> => {
    try {
      const q = (query || '').trim();
      const res = await api.get(`/colors?search=${encodeURIComponent(q)}&pageSize=20&status=ACTIVE`);
      const data = res.data?.data || res.data || [];
      return data.map((c: any) => ({
        id: c.id,
        label: c.color_name,
        subLabel: `(${c.color_code})${c.color_group ? ' • ' + c.color_group : ''}`,
      }));
    } catch (err) {
      console.error('Failed to search colors:', err);
      return [];
    }
  }, []);

  const resolveColor = useCallback(async (id: string): Promise<AutocompleteOption | null> => {
    try {
      const res = await api.get(`/colors/${id}`);
      const c = res.data;
      if (c) {
        return {
          id: c.id,
          label: c.color_name,
          subLabel: `(${c.color_code})${c.color_group ? ' • ' + c.color_group : ''}`,
        };
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  React.useEffect(() => {
    if (instructionType === 'ADD_CHEMICAL' && !params.unit) {
      setField('unit', 'g/L');
    } else if (instructionType === 'ADD_COLOR_DYE' && !params.unit) {
      setField('unit', '%');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instructionType, params.unit]);

  const combinedDosingUnits = Array.from(
    new Set(['g/L', '%', ...(units || []).map((u) => (u === 'g/l' ? 'g/L' : u)), ...COMMON_UNITS]),
  );
  const combinedVolumeUnits = Array.from(new Set([...VOLUME_UNITS, ...(units || [])]));

  switch (instructionType) {
    case 'ADD_CHEMICAL':
      return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-1">
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Chemical <span className="text-rose-500">*</span>
              </label>
              {onAddNewChemical && (
                <AddNewButton
                  onAddNew={onAddNewChemical}
                  allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT', 'STORE_KEEPER']}
                  label="+ Add New Chemical"
                />
              )}
            </div>
            <Autocomplete
              disabled={disabled}
              value={chemicalId || ''}
              initialLabel={initialChemicalLabel}
              resolveOption={resolveChemical}
              fetchOptions={fetchChemicals}
              staticOptions={chemicals.map((c) => ({
                id: c.id,
                label: c.chemical_name,
                subLabel: `(${c.chemical_code})${c.chemical_group ? ' • ' + c.chemical_group : ''}`,
              }))}
              onChange={(val, opt) => onChangeChemicalId?.(val, opt)}
              placeholder="Search or select chemical..."
              size="md"
            />
          </div>
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Dosage <span className="text-rose-500">*</span>
              </label>
            </div>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 2.5"
              value={params.dosage ?? ''}
              onChange={(e) => setField('dosage', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Unit <span className="text-rose-500">*</span>
              </label>
              {onAddNewUnit && (
                <AddNewButton
                  onAddNew={onAddNewUnit}
                  allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER']}
                  label="+ Add New Unit"
                />
              )}
            </div>
            <select
              disabled={disabled}
              value={params.unit || 'g/L'}
              onChange={(e) => setField('unit', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            >
              {combinedDosingUnits.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>
      );

    case 'ADD_COLOR_DYE':
      return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-1">
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Color / Dye <span className="text-rose-500">*</span>
              </label>
              {onAddNewColor && (
                <AddNewButton
                  onAddNew={onAddNewColor}
                  allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT']}
                  label="+ Add New Color"
                />
              )}
            </div>
            <Autocomplete
              disabled={disabled}
              value={colorId || ''}
              initialLabel={initialColorLabel}
              resolveOption={resolveColor}
              fetchOptions={fetchColors}
              staticOptions={colors.map((c) => ({
                id: c.id,
                label: c.color_name,
                subLabel: `(${c.color_code})${c.color_group ? ' • ' + c.color_group : ''}`,
              }))}
              onChange={(val, opt) => onChangeColorId?.(val, opt)}
              placeholder="Search or select color/dye..."
              size="md"
            />
          </div>
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Dosage <span className="text-rose-500">*</span>
              </label>
            </div>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 1.8"
              value={params.dosage ?? ''}
              onChange={(e) => setField('dosage', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Unit <span className="text-rose-500">*</span>
              </label>
              {onAddNewUnit && (
                <AddNewButton
                  onAddNew={onAddNewUnit}
                  allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER']}
                  label="+ Add New Unit"
                />
              )}
            </div>
            <select
              disabled={disabled}
              value={params.unit || '%'}
              onChange={(e) => setField('unit', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            >
              {combinedDosingUnits.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>
      );

    case 'TEMPERATURE_RAMP':
      return (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Start Temp (°C)
            </label>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 40 (optional)"
              value={params.start_temp ?? ''}
              onChange={(e) => setField('start_temp', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Target Temp (°C) <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 95"
              value={params.end_temp ?? ''}
              onChange={(e) => setField('end_temp', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Rise Rate <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 1.5"
              value={params.rise_rate ?? ''}
              onChange={(e) => setField('rise_rate', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Rate Unit <span className="text-rose-500">*</span>
            </label>
            <select
              disabled={disabled}
              value={params.rate_unit || '°C/min'}
              onChange={(e) => setField('rate_unit', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {RAMP_RATE_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Duration
            </label>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 30 (optional)"
              value={params.duration ?? ''}
              onChange={(e) => setField('duration', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Time Unit
            </label>
            <select
              disabled={disabled}
              value={params.time_unit || 'min'}
              onChange={(e) => setField('time_unit', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {TIME_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>
      );

    case 'HOLD':
      return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Duration <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 30"
              value={params.duration ?? ''}
              onChange={(e) => setField('duration', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Time Unit <span className="text-rose-500">*</span>
            </label>
            <select
              disabled={disabled}
              value={params.time_unit || 'min'}
              onChange={(e) => setField('time_unit', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {TIME_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Hold Temp (°C) (Optional)
            </label>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 95"
              value={params.temperature ?? ''}
              onChange={(e) => setField('temperature', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
        </div>
      );

    case 'TEMPERATURE':
      return (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Target Temperature <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 60"
              value={params.value ?? ''}
              onChange={(e) => setField('value', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Unit <span className="text-rose-500">*</span>
            </label>
            <select
              disabled={disabled}
              value={params.unit || '°C'}
              onChange={(e) => setField('unit', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            >
              {TEMP_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Duration
            </label>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 20 (optional)"
              value={params.duration ?? ''}
              onChange={(e) => setField('duration', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Time Unit
            </label>
            <select
              disabled={disabled}
              value={params.time_unit || 'min'}
              onChange={(e) => setField('time_unit', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {TIME_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>
      );

    case 'RUN':
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Run Duration <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 15"
              value={params.duration ?? ''}
              onChange={(e) => setField('duration', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Time Unit <span className="text-rose-500">*</span>
            </label>
            <select
              disabled={disabled}
              value={params.time_unit || 'min'}
              onChange={(e) => setField('time_unit', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {TIME_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>
      );

    case 'FILL':
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Volume (Optional)
            </label>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 500"
              value={params.volume ?? ''}
              onChange={(e) => setField('volume', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Volume Unit
              </label>
              {onAddNewUnit && (
                <AddNewButton
                  onAddNew={onAddNewUnit}
                  allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER']}
                  label="+ Add New Unit"
                />
              )}
            </div>
            <select
              disabled={disabled}
              value={params.unit || 'L'}
              onChange={(e) => setField('unit', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {combinedVolumeUnits.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>
      );

    case 'DRAIN':
      return (
        <div className="p-3 bg-slate-50 rounded-lg text-xs text-slate-600 border border-slate-200">
          Drain liquor completely. Any special instructions (e.g. hot drain, drop bath) should be added in the <span className="font-semibold text-slate-800">Notes</span> field below.
        </div>
      );

    case 'COLD_WASH':
      return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Duration
            </label>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 10"
              value={params.duration ?? ''}
              onChange={(e) => setField('duration', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Time Unit <span className="text-rose-500">*</span>
            </label>
            <select
              disabled={disabled}
              value={params.time_unit || 'min'}
              onChange={(e) => setField('time_unit', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {TIME_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Number of Cycles
            </label>
            <input
              type="number"
              disabled={disabled}
              placeholder="e.g. 1"
              value={params.cycles ?? ''}
              onChange={(e) => setField('cycles', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
        </div>
      );

    case 'HOT_WASH':
      return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Wash Temp (°C)
            </label>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 80 (optional)"
              value={params.temperature ?? ''}
              onChange={(e) => setField('temperature', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Duration
            </label>
            <input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="e.g. 15 (optional)"
              value={params.duration ?? ''}
              onChange={(e) => setField('duration', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Time Unit
            </label>
            <select
              disabled={disabled}
              value={params.time_unit || 'min'}
              onChange={(e) => setField('time_unit', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {TIME_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>
      );

    case 'PH_CHECK':
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Min pH <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              step="0.1"
              disabled={disabled}
              placeholder="e.g. 4.5"
              value={params.min_ph ?? ''}
              onChange={(e) => setField('min_ph', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Max pH
            </label>
            <input
              type="number"
              step="0.1"
              disabled={disabled}
              placeholder="e.g. 5.0 (optional)"
              value={params.max_ph ?? ''}
              onChange={(e) => setField('max_ph', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
        </div>
      );

    case 'SAMPLE_CHECK': {
      const activeCheckTypes = checkTypes || [
        { value: 'shade', label: 'Shade Match' },
        { value: 'fastness', label: 'Wash / Rub Fastness' },
        { value: 'feel_handle', label: 'Hand Feel / Texture' },
        { value: 'whiteness', label: 'Whiteness Index' },
        { value: 'absorbency', label: 'Absorbency / Wetting' },
        { value: 'other', label: 'Other Inspection' },
      ];

      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Check Type <span className="text-rose-500">*</span>
              </label>
              {onAddNewCheckType && (
                <AddNewButton
                  onAddNew={onAddNewCheckType}
                  label="+ Add New Check Type"
                />
              )}
            </div>
            <Autocomplete
              disabled={disabled}
              value={params.check_type || 'shade'}
              onChange={(val) => setField('check_type', val)}
              staticOptions={activeCheckTypes.map((ct) => ({
                id: ct.value,
                label: ct.label,
              }))}
              placeholder="Search or select check type..."
              size="md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Evaluation Criteria / Notes
            </label>
            <input
              type="text"
              disabled={disabled}
              placeholder="e.g. Match master reference swatch standard"
              value={params.notes ?? ''}
              onChange={(e) => setField('notes', e.target.value)}
              className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>
      );
    }

    case 'CUSTOM':
      return (
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Custom Action Description <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={2}
            disabled={disabled}
            placeholder="Describe action, machine setting, or manual operation..."
            value={params.description ?? ''}
            onChange={(e) => setField('description', e.target.value)}
            className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none"
          />
        </div>
      );

    default:
      return null;
  }
};
