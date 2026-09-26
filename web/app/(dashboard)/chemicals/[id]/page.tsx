/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';
import { X } from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';

const DEFAULT_UNITS = ['KG', 'kg', 'g', 'L', 'mL', '%', 'ml/Kg', 'ml/ml', 'g/L', 'ppm', '°C'];
const CHEMICAL_GROUPS = ['Dyeing', 'Finishing', 'Weight Reduction', 'Scouring'];

export default function EditChemicalPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [formData, setFormData] = useState<any>({ unit: 'KG' });
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [isGroupDropdownOpen, setIsGroupDropdownOpen] = useState(false);
  const [units, setUnits] = useState<string[]>(DEFAULT_UNITS);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Add New Unit Modal State
  const [showAddUnitModal, setShowAddUnitModal] = useState(false);
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitDesc, setNewUnitDesc] = useState('');
  const [newUnitError, setNewUnitError] = useState('');
  const [savingUnit, setSavingUnit] = useState(false);

  const loadUnits = useCallback(async () => {
    try {
      const res = await api.get('/chemicals/units');
      if (Array.isArray(res.data) && res.data.length > 0) {
        const names = res.data.map((u: any) => u.unit_name || u.name || u).filter(Boolean);
        setUnits(Array.from(new Set([...DEFAULT_UNITS, ...names])));
      }
    } catch {
      // Keep default units if endpoint fails
    }
  }, []);

  useEffect(() => {
    loadUnits();
  }, [loadUnits]);

  useEffect(() => {
    if (id) {
      api.get(`/chemicals/${id}`)
        .then((res: any) => {
          const data = res.data;
          setFormData({
            chemical_code: data.chemical_code || '',
            chemical_name: data.chemical_name || '',
            unit: data.unit || 'KG',
          });

          if (data.chemical_group) {
            const parsed = data.chemical_group
              .split(',')
              .map((s: string) => s.trim())
              .filter(Boolean);
            setSelectedGroups(parsed);
          } else {
            setSelectedGroups([]);
          }

          if (data.unit) {
            setUnits((prev) => Array.from(new Set([...prev, data.unit])));
          }
        })
        .catch((err: any) => {
          setError(err.response?.data?.message || 'Failed to fetch details');
        })
        .finally(() => setLoading(false));
    }
  }, [id]);

  const toggleGroup = (group: string) => {
    setSelectedGroups((prev) =>
      prev.includes(group) ? prev.filter((g) => g !== group) : [...prev, group]
    );
  };

  const removeGroup = (group: string) => {
    setSelectedGroups((prev) => prev.filter((g) => g !== group));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const payload = {
        chemical_code: formData.chemical_code?.trim() || undefined,
        chemical_name: formData.chemical_name?.trim(),
        chemical_group: selectedGroups.length > 0 ? selectedGroups.join(', ') : undefined,
        unit: formData.unit?.trim() || 'KG',
      };
      
      await api.put(`/chemicals/${id}`, payload);
      router.push('/chemicals');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setError(err.response.data?.message || 'Conflict: Chemical code or constraint failed.');
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed. Please check inputs.'));
      } else {
        setError(err.response?.data?.message || 'Failed to update record.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // Unit Modal Handlers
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
      const createdName = res.data?.unit_name || newUnitName.trim();
      setUnits((prev) => Array.from(new Set([...prev, createdName])));
      setFormData((prev: any) => ({ ...prev, unit: createdName }));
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

  const handleCancelNewUnit = () => {
    setShowAddUnitModal(false);
    setNewUnitName('');
    setNewUnitDesc('');
    setNewUnitError('');
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading details...</div>;
  }

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Edit Chemical</h1>
        <Link href="/chemicals" className="text-blue-600 hover:underline font-medium">Back to Chemicals</Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">
          <p className="font-semibold text-red-800">Error updating record:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-4 sm:p-6 rounded-xl shadow-xs border border-slate-200 space-y-4">
        {/* 1. Chemical Code */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Chemical Code</label>
          <input
            type="text"
            name="chemical_code"
            value={formData.chemical_code || ''}
            onChange={handleChange}
            placeholder="e.g. CHM-001 or enter code"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono"
          />
        </div>

        {/* 2. Chemical Name */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Chemical Name *</label>
          <input
            type="text"
            name="chemical_name"
            value={formData.chemical_name || ''}
            onChange={handleChange}
            placeholder="e.g. Reactive Red 195, Sodium Hydrosulphite"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>

        {/* 3. Chemical Group (Multi-Select) */}
        <div className="relative">
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Chemical Group (Multi-Select)
          </label>
          <div
            onClick={() => setIsGroupDropdownOpen((prev) => !prev)}
            className="min-h-[42px] w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2 text-sm focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 cursor-pointer flex items-center justify-between gap-2"
          >
            <div className="flex flex-wrap gap-1.5 flex-1">
              {selectedGroups.length === 0 ? (
                <span className="text-slate-400 text-sm">-- Select Chemical Group(s) --</span>
              ) : (
                selectedGroups.map((g) => (
                  <span
                    key={g}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-800 text-xs font-medium rounded border border-blue-200"
                  >
                    {g}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeGroup(g);
                      }}
                      className="text-blue-500 hover:text-blue-800 rounded p-0.5 hover:bg-blue-100"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))
              )}
            </div>
            <span className="text-slate-400 text-xs shrink-0 select-none">
              {isGroupDropdownOpen ? '▲' : '▼'}
            </span>
          </div>

          {isGroupDropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setIsGroupDropdownOpen(false)}
              />
              <div className="absolute left-0 right-0 top-full mt-1 z-20 bg-white rounded-lg border border-slate-200 shadow-lg py-1">
                {CHEMICAL_GROUPS.map((g) => {
                  const isSelected = selectedGroups.includes(g);
                  return (
                    <div
                      key={g}
                      onClick={() => toggleGroup(g)}
                      className={`flex items-center gap-2.5 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50 select-none transition ${
                        isSelected ? 'bg-blue-50/60 font-semibold text-blue-900' : 'text-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                      />
                      <span>{g}</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* 4. Unit */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700">Unit</label>
            <AddNewButton
              onAddNew={() => {
                setNewUnitError('');
                setNewUnitName('');
                setNewUnitDesc('');
                setShowAddUnitModal(true);
              }}
              allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'GATE_CLERK']}
              label="+ Add New Unit"
            />
          </div>
          <select
            name="unit"
            value={formData.unit || 'KG'}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            {units.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        <div className="pt-4 flex flex-col-reverse sm:flex-row gap-3 sm:gap-4">
          <Link
            href="/chemicals"
            className="px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 shadow-2xs text-center w-full transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-xs w-full disabled:opacity-50 transition cursor-pointer"
          >
            {submitting ? 'Saving Changes...' : 'Update Chemical'}
          </button>
        </div>
      </form>

      {/* Modal: Add New Unit */}
      {showAddUnitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <h2 className="text-lg font-bold text-slate-900">New Unit</h2>
              <button
                type="button"
                onClick={handleCancelNewUnit}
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
                  onClick={handleCancelNewUnit}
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
    </div>
  );
}

