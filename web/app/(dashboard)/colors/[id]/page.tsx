/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';
import { X } from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';

const DEFAULT_UNITS = ['KG', 'kg', 'g', 'L', 'mL', '%', 'ml/Kg', 'ml/ml', 'g/L', 'ppm', '°C'];
const COLOR_GROUPS = ['Disperse', 'Nylon', 'Viscose', 'Acrylic'];

export default function EditColorPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [formData, setFormData] = useState<any>({ unit: 'KG' });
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
      api.get(`/colors/${id}`)
        .then((res: any) => {
          const data = res.data;
          setFormData({
            color_name: data.color_name || '',
            color_code: data.color_code || '',
            color_group: data.color_group || '',
            unit: data.unit || 'KG',
          });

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const payload = {
        color_name: formData.color_name?.trim(),
        color_code: formData.color_code?.trim() || undefined,
        color_group: formData.color_group?.trim() || undefined,
        unit: formData.unit?.trim() || 'KG',
      };
      
      await api.put(`/colors/${id}`, payload);
      router.push('/colors');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setError(err.response.data?.message || 'Conflict: Color code or record constraint failed.');
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed. Please check inputs.'));
      } else {
        setError(err.response?.data?.message || 'Failed to update color record.');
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
        <h1 className="text-2xl font-bold text-slate-900">Edit Color</h1>
        <Link href="/colors" className="text-blue-600 hover:underline font-medium">Back to Colors</Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">
          <p className="font-semibold text-red-800">Error updating record:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-4 sm:p-6 rounded-xl shadow-xs border border-slate-200 space-y-4">
        {/* 1. Color Name */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Color Name *</label>
          <input
            type="text"
            name="color_name"
            value={formData.color_name || ''}
            onChange={handleChange}
            placeholder="e.g. Navy Blue, Jet Black, Scarlet Red"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>

        {/* 2. Color Code */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Color Code</label>
          <input
            type="text"
            name="color_code"
            value={formData.color_code || ''}
            onChange={handleChange}
            placeholder="e.g. CLR-001, RED-101 or enter code"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono"
          />
        </div>

        {/* 3. Color Group (Single-Select Dropdown) */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Color Group</label>
          <select
            name="color_group"
            value={formData.color_group || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="">-- Select Color Group --</option>
            {COLOR_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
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
            href="/colors"
            className="px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 shadow-2xs text-center w-full transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-xs w-full disabled:opacity-50 transition cursor-pointer"
          >
            {submitting ? 'Saving Changes...' : 'Update Color'}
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
                  placeholder="e.g. KG, g, ml/Kg, %, °C"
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
                  placeholder="e.g. Kilograms unit of measure"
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
