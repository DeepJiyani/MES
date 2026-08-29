/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';
import { Thermometer, Flame, RotateCw, Droplets, FlaskConical, Palette, Feather, Sparkles, Layers, Zap, Wind, Plus } from 'lucide-react';
import { PROCESS_PARAMETER_CATALOG, PARAMETER_CATEGORIES, ProcessParameterDefinition } from '@/lib/process-parameters.catalog';

const ICON_OPTIONS = [
  { id: 'flame', label: 'Heating / Singeing', icon: Flame },
  { id: 'thermometer', label: 'Temperature / Curing', icon: Thermometer },
  { id: 'droplets', label: 'Wet Bath / Dyeing', icon: Droplets },
  { id: 'flask', label: 'Chemical Bleach / Scour', icon: FlaskConical },
  { id: 'palette', label: 'Color Formulation', icon: Palette },
  { id: 'rotate', label: 'Rinse / Washing', icon: RotateCw },
  { id: 'feather', label: 'Soft Touch', icon: Feather },
  { id: 'sparkles', label: 'Special Finish', icon: Sparkles },
  { id: 'layers', label: 'Fabric Roll', icon: Layers },
  { id: 'zap', label: 'High Heat / Singeing', icon: Zap },
  { id: 'wind', label: 'Dryer Air', icon: Wind },
];

const DEFAULT_MACHINE_CLASSES = ['JET_DYEING', 'JIGGER', 'STENTER', 'PADDING_MANGLE', 'DRYER', 'CALENDER', 'COMPACTOR', 'SINGEING'];

export default function EditProcessPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [formData, setFormData] = useState<any>({ visual_icon: 'flame', applicable_parameters: [] });
  const [machineClasses, setMachineClasses] = useState<string[]>(DEFAULT_MACHINE_CLASSES);
  const [parametersCatalog, setParametersCatalog] = useState<ProcessParameterDefinition[]>(PROCESS_PARAMETER_CATALOG);
  const [codeValue, setCodeValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Add New Machine Class Modal State
  const [showAddClassModal, setShowAddClassModal] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newClassError, setNewClassError] = useState('');
  const [savingClass, setSavingClass] = useState(false);

  // Add New Parameter Modal State
  const [showAddParamModal, setShowAddParamModal] = useState(false);
  const [newParamName, setNewParamName] = useState('');
  const [newParamUnit, setNewParamUnit] = useState('');
  const [newParamCategory, setNewParamCategory] = useState<string>('MECHANICAL');
  const [newParamDesc, setNewParamDesc] = useState('');
  const [newParamError, setNewParamError] = useState('');
  const [savingParam, setSavingParam] = useState(false);

  useEffect(() => {
    api.get('/machines/classes')
      .then((res: any) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          const names = res.data.map((c: any) => c.class_name || c.name || c).filter(Boolean);
          setMachineClasses(Array.from(new Set([...DEFAULT_MACHINE_CLASSES, ...names])));
        }
      })
      .catch(() => {});

    api.get('/processes/parameter-catalog')
      .then((res: any) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          setParametersCatalog(res.data);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (id) {
      api.get(`/processes/${id}`)
        .then((res: any) => {
          const data = res.data;
          setCodeValue(data.process_code || '');
          setFormData({
            process_name: data.process_name || '',
            required_machine_class: data.required_machine_class || '',
            primary_objective: data.primary_objective || '',
            visual_icon: data.visual_icon || 'flame',
            applicable_parameters: Array.isArray(data.applicable_parameters) ? data.applicable_parameters : [],
          });
        })
        .catch((err: any) => {
          setError(err.response?.data?.message || 'Failed to fetch details');
        })
        .finally(() => setLoading(false));
    }
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      await api.put(`/processes/${id}`, formData);
      router.push('/processes');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setError(err.response.data?.message || 'Conflict: Record modified by another user.');
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed. Please check inputs.'));
      } else {
        setError(err.response?.data?.message || 'Failed to update process.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === 'required_machine_class' && value === '__ADD_NEW__') {
      setNewClassError('');
      setNewClassName('');
      setShowAddClassModal(true);
      return;
    }
    setFormData({ ...formData, [name]: value });
  };

  const handleSaveNewClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) {
      setNewClassError('Machine class name cannot be empty.');
      return;
    }
    setSavingClass(true);
    setNewClassError('');

    try {
      const res = await api.post('/machines/classes', {
        class_name: newClassName.trim(),
      });
      const createdName = res.data?.class_name || newClassName.trim().toUpperCase().replace(/\s+/g, '_');
      setMachineClasses((prev) => Array.from(new Set([...prev, createdName])));
      setFormData((prev: any) => ({ ...prev, required_machine_class: createdName }));
      setShowAddClassModal(false);
      setNewClassName('');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setNewClassError(err.response.data?.message || `Machine class "${newClassName.trim().toUpperCase()}" already exists.`);
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setNewClassError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed.'));
      } else {
        setNewClassError(err.response?.data?.message || 'Failed to save machine class.');
      }
    } finally {
      setSavingClass(false);
    }
  };

  const handleCancelNewClass = () => {
    setShowAddClassModal(false);
    setNewClassName('');
    setNewClassError('');
  };

  const handleToggleParameter = (paramId: string) => {
    const current: string[] = formData.applicable_parameters || [];
    if (current.includes(paramId)) {
      setFormData({ ...formData, applicable_parameters: current.filter((pId) => pId !== paramId) });
    } else {
      setFormData({ ...formData, applicable_parameters: [...current, paramId] });
    }
  };

  const handleSelectAllParameters = () => {
    setFormData({
      ...formData,
      applicable_parameters: parametersCatalog.map((p) => p.id),
    });
  };

  const handleClearAllParameters = () => {
    setFormData({
      ...formData,
      applicable_parameters: [],
    });
  };

  const handleApplyMachineDefaults = () => {
    const mc = formData.required_machine_class;
    if (!mc) return;
    const recommended = parametersCatalog.filter((p) =>
      p.recommendedMachineClasses?.includes(mc)
    ).map((p) => p.id);
    setFormData({
      ...formData,
      applicable_parameters: Array.from(new Set([...(formData.applicable_parameters || []), ...recommended])),
    });
  };

  const handleSaveNewParameter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newParamName.trim()) {
      setNewParamError('Parameter name cannot be empty.');
      return;
    }
    if (!newParamUnit.trim()) {
      setNewParamError('Value unit cannot be empty.');
      return;
    }

    setSavingParam(true);
    setNewParamError('');

    try {
      const res = await api.post('/processes/parameter-catalog', {
        name: newParamName.trim(),
        unit: newParamUnit.trim(),
        category: newParamCategory,
        description: newParamDesc.trim(),
      });

      const createdParam: ProcessParameterDefinition = res.data;
      setParametersCatalog((prev) => {
        const existingIdx = prev.findIndex((p) => p.id === createdParam.id);
        if (existingIdx >= 0) return prev;
        return [...prev, createdParam];
      });

      // Automatically select the newly created parameter
      setFormData((prev: any) => ({
        ...prev,
        applicable_parameters: Array.from(new Set([...(prev.applicable_parameters || []), createdParam.id])),
      }));

      setShowAddParamModal(false);
      setNewParamName('');
      setNewParamUnit('');
      setNewParamDesc('');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setNewParamError(err.response.data?.message || `Parameter "${newParamName.trim()}" already exists.`);
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setNewParamError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed.'));
      } else {
        setNewParamError(err.response?.data?.message || 'Failed to save parameter.');
      }
    } finally {
      setSavingParam(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading process details...</div>;
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Edit Process</h1>
          <p className="text-sm text-slate-500">Update process characteristics and technical parameter associations.</p>
        </div>
        <Link href="/processes" className="text-blue-600 hover:underline font-medium">
          ← Back to Processes
        </Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded">
          <p className="font-semibold text-red-800">Error:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow border border-slate-200 space-y-6">
        {codeValue && (
          <div className="bg-slate-50 p-3 rounded border border-slate-200 flex justify-between items-center">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Process Code</span>
            <span className="font-mono font-bold text-slate-800">{codeValue}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Process Name *</label>
            <input
              type="text"
              name="process_name"
              value={formData.process_name || ''}
              onChange={handleChange}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Required Machine Class *</label>
            <select
              name="required_machine_class"
              value={formData.required_machine_class || ''}
              onChange={handleChange}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
              required
            >
              <option value="">-- Select Required Machine Class --</option>
              {machineClasses.map((mc) => (
                <option key={mc} value={mc}>{mc}</option>
              ))}
              <option value="__ADD_NEW__" className="text-blue-600 font-semibold bg-blue-50">
                + Add New Machine Class
              </option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Primary Objective</label>
          <input
            type="text"
            name="primary_objective"
            value={formData.primary_objective || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">Shop-Floor Visual Icon</label>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
            {ICON_OPTIONS.map((item) => {
              const IconComp = item.icon;
              const isSelected = formData.visual_icon === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFormData({ ...formData, visual_icon: item.id })}
                  className={`flex flex-col items-center justify-center p-3 rounded-lg border-2 text-center transition cursor-pointer ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50 text-blue-900 font-semibold shadow-xs'
                      : 'border-slate-200 hover:border-slate-300 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <IconComp className={`w-6 h-6 mb-1.5 ${isSelected ? 'text-blue-600' : 'text-slate-500'}`} />
                  <span className="text-xs leading-tight">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Technical Process Parameters Catalog */}
        <div className="pt-2 border-t border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Applicable Technical Parameters</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select which shop-floor parameters operators and machines must configure and log for this process.
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 border border-blue-200 whitespace-nowrap">
              {(formData.applicable_parameters || []).length} of {parametersCatalog.length} Selected
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button
              type="button"
              onClick={() => {
                setNewParamName('');
                setNewParamUnit('');
                setNewParamCategory('MECHANICAL');
                setNewParamDesc('');
                setNewParamError('');
                setShowAddParamModal(true);
              }}
              className="text-xs px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded font-semibold transition flex items-center gap-1 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              + Add New Parameter
            </button>
            {formData.required_machine_class && (
              <button
                type="button"
                onClick={handleApplyMachineDefaults}
                className="text-xs px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-300 rounded font-medium hover:bg-blue-100 transition"
              >
                ⚡ Apply {formData.required_machine_class} Presets
              </button>
            )}
            <button
              type="button"
              onClick={handleSelectAllParameters}
              className="text-xs px-2.5 py-1 bg-slate-100 text-slate-700 border border-slate-300 rounded font-medium hover:bg-slate-200 transition"
            >
              Select All
            </button>
            <button
              type="button"
              onClick={handleClearAllParameters}
              className="text-xs px-2.5 py-1 bg-slate-100 text-slate-700 border border-slate-300 rounded font-medium hover:bg-slate-200 transition"
            >
              Clear All
            </button>
          </div>

          <div className="space-y-4 max-h-[420px] overflow-y-auto p-3 border border-slate-200 rounded-lg bg-slate-50">
            {PARAMETER_CATEGORIES.map((category) => {
              const catParams = parametersCatalog.filter((p) => (p.category || 'MECHANICAL') === category.id);
              if (catParams.length === 0) return null;

              return (
                <div key={category.id} className="bg-white p-3 rounded border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-xs font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${category.color}`}>
                      {category.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {catParams.map((param) => {
                      const isChecked = (formData.applicable_parameters || []).includes(param.id);
                      return (
                        <label
                          key={param.id}
                          className={`flex items-start gap-2.5 p-2.5 rounded border cursor-pointer transition ${
                            isChecked
                              ? 'bg-blue-50/70 border-blue-300 ring-1 ring-blue-400'
                              : 'bg-white border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleParameter(param.id)}
                            className="mt-1 h-4 w-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-baseline justify-between gap-1 flex-wrap">
                              <span className="text-xs font-semibold text-slate-900">{param.name}</span>
                              {param.unit && (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                  {param.unit}
                                </span>
                              )}
                            </div>
                            {param.description && (
                              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2 leading-tight">
                                {param.description}
                              </p>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pt-4 flex gap-4">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-blue-600 text-white font-medium rounded hover:bg-blue-700 w-full disabled:opacity-50 transition"
          >
            {submitting ? 'Saving Changes...' : 'Update Process'}
          </button>
          <Link
            href="/processes"
            className="px-4 py-2 bg-slate-100 text-slate-700 font-medium rounded hover:bg-slate-200 text-center w-full transition border border-slate-300"
          >
            Cancel
          </Link>
        </div>
      </form>

      {/* Add New Parameter Modal */}
      {showAddParamModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-slate-900">New Technical Parameter</h2>
              <button
                type="button"
                onClick={() => setShowAddParamModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 rounded transition"
              >
                ✕
              </button>
            </div>

            {newParamError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
                {newParamError}
              </div>
            )}

            <form onSubmit={handleSaveNewParameter} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Parameter Name *
                </label>
                <input
                  type="text"
                  value={newParamName}
                  onChange={(e) => setNewParamName(e.target.value)}
                  placeholder="e.g. Liquor Ratio, Machine Speed, Pressure"
                  autoFocus
                  required
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Value Unit *
                </label>
                <input
                  type="text"
                  value={newParamUnit}
                  onChange={(e) => setNewParamUnit(e.target.value)}
                  placeholder="e.g. g/ml, rpm, bar, pH, min, %, °C"
                  required
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Descriptive unit displayed beside values in Lab Trials and Process steps.
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Category
                </label>
                <select
                  value={newParamCategory}
                  onChange={(e) => setNewParamCategory(e.target.value)}
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                >
                  {PARAMETER_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={newParamDesc}
                  onChange={(e) => setNewParamDesc(e.target.value)}
                  placeholder="e.g. Target liquor ratio in g of fabric per ml of dye bath"
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddParamModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg border border-slate-300 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingParam || !newParamName.trim() || !newParamUnit.trim()}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-xs transition disabled:opacity-50"
                >
                  {savingParam ? 'Saving...' : 'Save Parameter'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Machine Class Modal */}
      {showAddClassModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-slate-900">New Machine Class</h2>
              <button
                type="button"
                onClick={handleCancelNewClass}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 rounded transition"
              >
                ✕
              </button>
            </div>

            {newClassError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
                {newClassError}
              </div>
            )}

            <form onSubmit={handleSaveNewClass} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Machine Class Name *
                </label>
                <input
                  type="text"
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  placeholder="e.g. ROTARY_DYEING"
                  autoFocus
                  required
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Saved directly to master data and automatically selected.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCancelNewClass}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-lg border border-slate-300 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingClass || !newClassName.trim()}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg shadow-xs transition disabled:opacity-50"
                >
                  {savingClass ? 'Saving...' : 'Save Machine Class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
