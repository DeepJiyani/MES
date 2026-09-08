/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React, { useState } from 'react';
import { INSTRUCTION_TYPES } from '@/lib/instruction-types';
import { InstructionTypeParams } from './InstructionTypeParams';
import { Check, X, AlertCircle } from 'lucide-react';
import { api } from '@/lib/api';

const DEFAULT_CHECK_TYPES = [
  { value: 'shade', label: 'Shade Match' },
  { value: 'fastness', label: 'Wash / Rub Fastness' },
  { value: 'feel_handle', label: 'Hand Feel / Texture' },
  { value: 'whiteness', label: 'Whiteness Index' },
  { value: 'absorbency', label: 'Absorbency / Wetting' },
  { value: 'other', label: 'Other Inspection' },
];

interface AddEditInstructionFormProps {
  initialData?: any;
  defaultType?: string;
  onSave: (data: {
    instruction_type: string;
    params: Record<string, any>;
    chemical_id?: string;
    chemical_name?: string;
    color_id?: string;
    color_name?: string;
    notes?: string;
  }) => Promise<void>;
  onCancel: () => void;
  chemicals: any[];
  colors: any[];
  units?: string[];
  onUnitCreated?: (newUnit: string) => void;
  onNavigateToCreate?: (route: string, targetKey: string, draft: any) => void;
}

const getDefaultParams = (type: string, existingParams?: Record<string, any> | null): Record<string, any> => {
  const base = existingParams && typeof existingParams === 'object' ? { ...existingParams } : {};
  if (type === 'ADD_CHEMICAL') {
    return { ...base, unit: base.unit || 'g/L' };
  }
  if (type === 'ADD_COLOR_DYE') {
    return { ...base, unit: base.unit || '%' };
  }
  if (type === 'TEMPERATURE_RAMP') {
    return { ...base, rate_unit: base.rate_unit || '°C/min', time_unit: base.time_unit || 'min' };
  }
  if (type === 'HOLD' || type === 'RUN' || type === 'COLD_WASH' || type === 'HOT_WASH') {
    return { ...base, time_unit: base.time_unit || 'min' };
  }
  if (type === 'FILL') {
    return { ...base, unit: base.unit || 'L' };
  }
  if (type === 'TEMPERATURE') {
    return { ...base, unit: base.unit || '°C', time_unit: base.time_unit || 'min' };
  }
  if (type === 'SAMPLE_CHECK') {
    return { ...base, check_type: base.check_type || 'shade' };
  }
  return base;
};

export const AddEditInstructionForm: React.FC<AddEditInstructionFormProps> = ({
  initialData,
  defaultType,
  onSave,
  onCancel,
  chemicals,
  colors,
  units,
  onUnitCreated,
  onNavigateToCreate,
}) => {
  const initialType = initialData?.instruction_type || defaultType || 'ADD_CHEMICAL';
  const [instructionType, setInstructionType] = useState<string>(initialType);
  const [params, setParams] = useState<Record<string, any>>(() =>
    getDefaultParams(initialType, initialData?.params),
  );
  const [chemicalId, setChemicalId] = useState<string>(
    initialData?.chemical_id || '',
  );
  const [selectedChemicalOption, setSelectedChemicalOption] = useState<any>(null);
  const [colorId, setColorId] = useState<string>(initialData?.color_id || '');
  const [selectedColorOption, setSelectedColorOption] = useState<any>(null);
  const [notes, setNotes] = useState<string>(initialData?.notes || '');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Sync initialData changes (e.g. after return from Add New Chemical/Color)
  React.useEffect(() => {
    if (initialData) {
      const type = initialData.instruction_type || defaultType || 'ADD_CHEMICAL';
      if (initialData.instruction_type) setInstructionType(initialData.instruction_type);
      setParams(getDefaultParams(type, initialData.params));
      if (initialData.chemical_id !== undefined) setChemicalId(initialData.chemical_id || '');
      if (initialData.color_id !== undefined) setColorId(initialData.color_id || '');
      if (initialData.notes !== undefined) setNotes(initialData.notes || '');
    }
  }, [initialData, defaultType]);

  // Check types state (persisted locally across session)
  const [checkTypes, setCheckTypes] = useState<Array<{ value: string; label: string }>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mes_custom_check_types');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            return [...DEFAULT_CHECK_TYPES, ...parsed];
          }
        }
      } catch {}
    }
    return DEFAULT_CHECK_TYPES;
  });
  const [showAddCheckTypeModal, setShowAddCheckTypeModal] = useState(false);
  const [newCheckTypeName, setNewCheckTypeName] = useState('');
  const [newCheckTypeError, setNewCheckTypeError] = useState('');

  // Add New Unit inline modal state
  const [showAddUnitModal, setShowAddUnitModal] = useState<boolean>(false);
  const [newUnitName, setNewUnitName] = useState<string>('');
  const [newUnitDesc, setNewUnitDesc] = useState<string>('');
  const [newUnitError, setNewUnitError] = useState<string>('');
  const [savingUnit, setSavingUnit] = useState<boolean>(false);

  const activeMeta = INSTRUCTION_TYPES[instructionType] || {
    label: instructionType,
    description: '',
    category: 'Custom',
  };

  const handleTypeChange = (newType: string) => {
    setInstructionType(newType);
    setError(null);
    setParams(getDefaultParams(newType));
  };

  const handleSaveNewUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitName.trim()) {
      setNewUnitError('Unit name cannot be empty.');
      return;
    }
    setSavingUnit(true);
    setNewUnitError('');

    try {
      const res = await api.post('/chemicals/units', {
        unit_name: newUnitName.trim(),
        description: newUnitDesc.trim() || undefined,
      });
      const createdUnitName = res.data?.unit_name || newUnitName.trim();
      onUnitCreated?.(createdUnitName);
      setParams((prev) => ({ ...prev, unit: createdUnitName }));
      setShowAddUnitModal(false);
      setNewUnitName('');
      setNewUnitDesc('');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setNewUnitError(err.response.data?.message || `Unit "${newUnitName.trim()}" already exists.`);
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setNewUnitError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed.'));
      } else {
        setNewUnitError(err.response?.data?.message || 'Failed to save unit.');
      }
    } finally {
      setSavingUnit(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const finalParams = getDefaultParams(instructionType, params);

    // Basic frontend validation
    if (activeMeta.requiresChemical && !chemicalId) {
      setError('Please select a chemical from the list.');
      return;
    }
    if (activeMeta.requiresColor && !colorId) {
      setError('Please select a color/dye from the list.');
      return;
    }

    if (instructionType === 'ADD_CHEMICAL' || instructionType === 'ADD_COLOR_DYE') {
      if (finalParams.dosage === undefined || finalParams.dosage === null || String(finalParams.dosage).trim() === '') {
        setError('Dosage is required.');
        return;
      }
      if (!finalParams.unit || !String(finalParams.unit).trim()) {
        setError('Unit is required.');
        return;
      }
    }

    if (instructionType === 'TEMPERATURE_RAMP') {
      if (!finalParams.end_temp || !finalParams.rise_rate) {
        setError('Target temp and rise rate are required.');
        return;
      }
      if (!finalParams.rate_unit) {
        setError('Rate unit is required.');
        return;
      }
    }

    if (instructionType === 'HOLD' || instructionType === 'RUN') {
      if (!finalParams.duration) {
        setError('Duration is required.');
        return;
      }
      if (!finalParams.time_unit) {
        setError('Time unit is required.');
        return;
      }
    }

    if (instructionType === 'TEMPERATURE' && !finalParams.value) {
      setError('Target temperature is required.');
      return;
    }

    if (instructionType === 'HOT_WASH') {
      // Both temperature and duration are optional.
      if (finalParams.duration && !finalParams.time_unit) {
        finalParams.time_unit = 'min';
      }
    }

    if (instructionType === 'PH_CHECK') {
      if (finalParams.min_ph === undefined || finalParams.min_ph === null || String(finalParams.min_ph).trim() === '') {
        setError('Min pH is required.');
        return;
      }
      if (finalParams.max_ph !== undefined && finalParams.max_ph !== null && String(finalParams.max_ph).trim() !== '') {
        if (Number(finalParams.max_ph) < Number(finalParams.min_ph)) {
          setError('Max pH cannot be less than Min pH.');
          return;
        }
      }
      delete finalParams.tolerance;
      delete finalParams.target_ph;
    }

    if (instructionType === 'CUSTOM' && (!finalParams.description || !String(finalParams.description).trim())) {
      setError('Custom description is required.');
      return;
    }

    // Clean up empty optional fields and time_unit without duration
    if ((instructionType === 'TEMPERATURE' || instructionType === 'TEMPERATURE_RAMP' || instructionType === 'HOT_WASH') && !finalParams.duration) {
      delete finalParams.duration;
      delete finalParams.time_unit;
    }

    Object.keys(finalParams).forEach((k) => {
      if (finalParams[k] === '' || finalParams[k] === null || finalParams[k] === undefined) {
        delete finalParams[k];
      }
    });

    setIsSubmitting(true);
    try {
      await onSave({
        instruction_type: instructionType,
        params: finalParams,
        chemical_id: activeMeta.requiresChemical ? (chemicalId || undefined) : undefined,
        chemical_name: selectedChemicalOption?.label || initialData?.chemical_name,
        color_id: activeMeta.requiresColor ? (colorId || undefined) : undefined,
        color_name: selectedColorOption?.label || initialData?.color_name,
        notes: (notes || '').trim() || undefined,
      });
    } catch (err: any) {
      setError(
        err?.response?.data?.message || err?.message || 'Failed to save instruction',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Group instruction types by category for the selector
  const categories = Array.from(
    new Set(Object.values(INSTRUCTION_TYPES).map((t) => t.category)),
  );


  const handleAddNewChemical = () => {
    const currentDraft = {
      instruction_type: instructionType,
      params: getDefaultParams(instructionType, params),
      chemical_id: chemicalId,
      color_id: colorId,
      notes,
    };
    if (onNavigateToCreate) {
      onNavigateToCreate('/chemicals/new', 'draft.chemical_id', currentDraft);
    } else {
      window.location.href = `/chemicals/new?returnUrl=${encodeURIComponent(window.location.pathname + window.location.search)}&targetKey=draft.chemical_id`;
    }
  };

  const handleAddNewColor = () => {
    const currentDraft = {
      instruction_type: instructionType,
      params: getDefaultParams(instructionType, params),
      chemical_id: chemicalId,
      color_id: colorId,
      notes,
    };
    if (onNavigateToCreate) {
      onNavigateToCreate('/colors/new', 'draft.color_id', currentDraft);
    } else {
      window.location.href = `/colors/new?returnUrl=${encodeURIComponent(window.location.pathname + window.location.search)}&targetKey=draft.color_id`;
    }
  };

  const handleSaveCheckType = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCheckTypeName.trim()) {
      setNewCheckTypeError('Check type name is required.');
      return;
    }
    const val = newCheckTypeName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const newEntry = { value: val, label: newCheckTypeName.trim() };
    setCheckTypes((prev) => {
      const exists = prev.some((c) => c.value === val);
      const updated = exists ? prev : [...prev, newEntry];
      try {
        const customOnly = updated.filter((c) => !DEFAULT_CHECK_TYPES.some((d) => d.value === c.value));
        localStorage.setItem('mes_custom_check_types', JSON.stringify(customOnly));
      } catch {}
      return updated;
    });
    setParams((prev) => ({ ...prev, check_type: val }));
    setShowAddCheckTypeModal(false);
    setNewCheckTypeName('');
    setNewCheckTypeError('');
  };

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-blue-200 bg-blue-50/30 p-4 space-y-3 transition-all"
      >
        <div className="flex items-center justify-between pb-2 border-b border-blue-100">
          <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
            {initialData ? 'Edit Action Instruction' : 'Add Action Instruction'}
          </span>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Instruction Type Selector */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Instruction Action Type <span className="text-rose-500">*</span>
          </label>
          <select
            value={instructionType}
            onChange={(e) => handleTypeChange(e.target.value)}
            className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
          >
            {categories.map((cat) => (
              <optgroup key={cat} label={cat}>
                {Object.values(INSTRUCTION_TYPES)
                  .filter((t) => t.category === cat)
                  .map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          {activeMeta.description && (
            <p className="text-[11px] text-slate-500 mt-1">
              {activeMeta.description}
            </p>
          )}
        </div>

        {/* Dynamic Parameters */}
        <InstructionTypeParams
          instructionType={instructionType}
          params={params}
          onChangeParams={setParams}
          chemicalId={chemicalId}
          onChangeChemicalId={(id, opt) => {
            setChemicalId(id);
            if (opt) setSelectedChemicalOption(opt);
          }}
          colorId={colorId}
          onChangeColorId={(id, opt) => {
            setColorId(id);
            if (opt) setSelectedColorOption(opt);
          }}
          initialChemicalLabel={
            initialData?.chemical_name
              ? `${initialData.chemical_name} (${initialData.chemical_code || ''})`
              : undefined
          }
          initialColorLabel={
            initialData?.color_name
              ? `${initialData.color_name} (${initialData.color_code || ''})`
              : undefined
          }
          chemicals={chemicals}
          colors={colors}
          units={units}
          checkTypes={checkTypes}
          onAddNewChemical={handleAddNewChemical}
          onAddNewColor={handleAddNewColor}
          onAddNewUnit={() => {
            setNewUnitError('');
            setNewUnitName('');
            setNewUnitDesc('');
            setShowAddUnitModal(true);
          }}
          onAddNewCheckType={() => {
            setNewCheckTypeError('');
            setNewCheckTypeName('');
            setShowAddCheckTypeModal(true);
          }}
        />

        {/* Notes / Special Instructions */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Notes / Execution Directives (Optional)
          </label>
          <input
            type="text"
            placeholder="e.g. Add gradually over 5 minutes; check bath exhaustion"
            value={notes || ''}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full text-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
        </div>

        {/* Form Buttons */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50 transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isSubmitting ? 'Saving...' : initialData ? 'Update Action' : 'Add Action'}</span>
          </button>
        </div>
      </form>

      {/* Modal: Add New Unit */}
      {showAddUnitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <h2 className="text-lg font-bold text-slate-900">New Unit</h2>
              <button
                type="button"
                onClick={() => setShowAddUnitModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {newUnitError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
                {newUnitError}
              </div>
            )}

            <form onSubmit={handleSaveNewUnit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Unit Name / Symbol *
                </label>
                <input
                  type="text"
                  value={newUnitName}
                  onChange={(e) => setNewUnitName(e.target.value)}
                  placeholder="e.g. g/L, ml/Kg, ml/100L, ppm, °C"
                  autoFocus
                  required
                  maxLength={32}
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={newUnitDesc}
                  onChange={(e) => setNewUnitDesc(e.target.value)}
                  placeholder="e.g. Grams per Liter concentration"
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddUnitModal(false)}
                  className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 text-xs sm:text-sm transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingUnit || !newUnitName.trim()}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs sm:text-sm shadow-xs transition disabled:opacity-50"
                >
                  {savingUnit ? 'Saving...' : 'Save Unit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal: Add New Check Type */}
      {showAddCheckTypeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <h2 className="text-lg font-bold text-slate-900">New Check Type</h2>
              <button
                type="button"
                onClick={() => setShowAddCheckTypeModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {newCheckTypeError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
                {newCheckTypeError}
              </div>
            )}

            <form onSubmit={handleSaveCheckType} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Check Type Name *
                </label>
                <input
                  type="text"
                  value={newCheckTypeName}
                  onChange={(e) => {
                    setNewCheckTypeName(e.target.value);
                    setNewCheckTypeError('');
                  }}
                  placeholder="e.g. Color Fastness to Light, Tear Strength, pH Bleed"
                  autoFocus
                  required
                  maxLength={64}
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddCheckTypeModal(false)}
                  className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 text-xs sm:text-sm transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newCheckTypeName.trim()}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs sm:text-sm shadow-xs transition disabled:opacity-50"
                >
                  Save Check Type
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
