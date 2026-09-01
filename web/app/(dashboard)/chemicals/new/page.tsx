/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';
import { X } from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';

const DEFAULT_UNITS = ['%', 'ml/Kg', 'ml/ml', 'g/L', 'KG', 'kg', 'L', 'mL', 'ppm', 'g', '°C'];

function NewChemicalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get('returnUrl');
  const targetKey = searchParams.get('targetKey');

  const [formData, setFormData] = useState<any>({});
  const [units, setUnits] = useState<string[]>(DEFAULT_UNITS);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (formData.color_code && formData.color_code.trim()) {
      const hexRegex = /^#[0-9A-Fa-f]{6}$/;
      if (!hexRegex.test(formData.color_code.trim())) {
        setError('Color code must be a valid 6-digit hexadecimal color code starting with "#" (e.g. #E53935).');
        return;
      }
    }

    setSubmitting(true);

    try {
      const payload = {
        ...formData,
        color_code: formData.color_code?.trim() || undefined,
        color_tag: formData.color_tag?.trim() || undefined,
      };
      const res = await api.post('/chemicals', payload);
      
      if (returnUrl) {
        const delim = returnUrl.includes('?') ? '&' : '?';
        router.push(
          `${returnUrl}${delim}created_entity_id=${res.data.id}&target_key=${encodeURIComponent(targetKey || '')}`
        );
      } else {
        router.push('/chemicals');
      }
    } catch (err: any) {
      if (err.response?.status === 409) {
        setError(err.response.data?.message || 'Conflict: Record constraint failed.');
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed. Please check inputs.'));
      } else {
        setError(err.response?.data?.message || 'Failed to save record.');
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

  const cancelHref = returnUrl || '/chemicals';

  const currentColorHex = formData.color_code && /^#[0-9A-Fa-f]{6}$/.test(formData.color_code)
    ? formData.color_code
    : '#E53935';

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">New Chemical</h1>
        <Link href={cancelHref} className="text-blue-600 hover:underline font-medium">
          {returnUrl ? '← Return to Form' : 'Back to Chemicals'}
        </Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">
          <p className="font-semibold text-red-800">Error saving record:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl shadow-xs border border-slate-200 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">chemical name *</label>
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

        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700 capitalize">unit *</label>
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
            value={formData.unit || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            required
          >
            <option value="">-- Select unit --</option>
            {units.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">color tag</label>
          <input
            type="text"
            name="color_tag"
            value={formData.color_tag || ''}
            onChange={handleChange}
            placeholder="e.g. Red, Blue, Yellow, Neutral"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">color code</label>
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={currentColorHex}
              onChange={(e) => setFormData({ ...formData, color_code: e.target.value.toUpperCase() })}
              className="w-10 h-10 p-0.5 border border-slate-300 rounded cursor-pointer bg-white"
              title="Click to select color visually"
            />
            <input
              type="text"
              name="color_code"
              value={formData.color_code || ''}
              onChange={handleChange}
              placeholder="#E53935"
              maxLength={7}
              className="w-36 border border-slate-300 text-slate-900 bg-white rounded-lg p-2 font-mono uppercase focus:ring-blue-500 focus:border-blue-500 text-sm"
            />
            {formData.color_code && (
              <button
                type="button"
                onClick={() => setFormData({ ...formData, color_code: '' })}
                className="text-xs text-slate-500 hover:text-red-600 underline"
              >
                Clear
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">Pick a color visually or enter a 6-digit hex code (e.g. #E53935).</p>
        </div>

        <div className="pt-4 flex gap-4">
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-xs w-full disabled:opacity-50 transition"
          >
            {submitting ? 'Saving...' : 'Save Chemical'}
          </button>
          <Link
            href={cancelHref}
            className="px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 shadow-2xs text-center w-full transition"
          >
            Cancel
          </Link>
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

export default function NewChemicalPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading form...</div>}>
      <NewChemicalContent />
    </Suspense>
  );
}
