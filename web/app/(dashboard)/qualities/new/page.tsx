/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';
import { X } from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';

const DEFAULT_FABRIC_TYPES = [
  'Polyester',
  'Cotton',
  'Viscose',
  'Nylon',
  'Silk',
  'Blend',
  'Acrylic',
];

function NewQualityContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get('returnUrl');
  const targetKey = searchParams.get('targetKey');

  const [formData, setFormData] = useState<any>({});
  const [fabricTypes, setFabricTypes] = useState<string[]>(DEFAULT_FABRIC_TYPES);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Add New Fabric Type Modal State
  const [showAddFabricTypeModal, setShowAddFabricTypeModal] = useState(false);
  const [newFabricTypeName, setNewFabricTypeName] = useState('');
  const [newFabricTypeDesc, setNewFabricTypeDesc] = useState('');
  const [newFabricTypeError, setNewFabricTypeError] = useState('');
  const [savingFabricType, setSavingFabricType] = useState(false);

  const loadFabricTypes = useCallback(async () => {
    try {
      const res = await api.get('/qualities/fabric-types');
      if (Array.isArray(res.data) && res.data.length > 0) {
        const names = res.data.map((item: any) => item.type_name || item.name || item).filter(Boolean);
        setFabricTypes(Array.from(new Set([...DEFAULT_FABRIC_TYPES, ...names])));
      }
    } catch {
      // Keep default fabric types if endpoint fails
    }
  }, []);

  useEffect(() => {
    loadFabricTypes();
  }, [loadFabricTypes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const payload = { ...formData };
      const res = await api.post('/qualities', payload);
      
      if (returnUrl) {
        const delim = returnUrl.includes('?') ? '&' : '?';
        router.push(
          `${returnUrl}${delim}created_entity_id=${res.data.id}&target_key=${encodeURIComponent(targetKey || '')}`
        );
      } else {
        router.push('/qualities');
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

  // Fabric Type Modal Handlers
  const handleSaveNewFabricType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFabricTypeName.trim()) {
      setNewFabricTypeError('Fabric type name cannot be empty.');
      return;
    }
    setSavingFabricType(true);
    setNewFabricTypeError('');

    try {
      const res = await api.post('/qualities/fabric-types', {
        type_name: newFabricTypeName.trim(),
        description: newFabricTypeDesc.trim() || undefined,
      });
      const createdName = res.data?.type_name || newFabricTypeName.trim();
      setFabricTypes((prev) => Array.from(new Set([...prev, createdName])));
      setFormData((prev: any) => ({ ...prev, fiber_type: createdName }));
      setShowAddFabricTypeModal(false);
      setNewFabricTypeName('');
      setNewFabricTypeDesc('');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setNewFabricTypeError(err.response.data?.message || `Fabric type "${newFabricTypeName.trim()}" already exists.`);
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setNewFabricTypeError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed.'));
      } else {
        setNewFabricTypeError(err.response?.data?.message || 'Failed to save fabric type.');
      }
    } finally {
      setSavingFabricType(false);
    }
  };

  const handleCancelNewFabricType = () => {
    setShowAddFabricTypeModal(false);
    setNewFabricTypeName('');
    setNewFabricTypeDesc('');
    setNewFabricTypeError('');
  };

  const cancelHref = returnUrl || '/qualities';

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">New Quality</h1>
        <Link href={cancelHref} className="text-blue-600 hover:underline font-medium">
          {returnUrl ? '← Return to Form' : 'Back to Qualities'}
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
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">quality name *</label>
          <input
            type="text"
            name="quality_name"
            value={formData.quality_name || ''}
            onChange={handleChange}
            placeholder="e.g. Premium Cotton Cambric 60s"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>

        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700 capitalize">fabric type</label>
            <AddNewButton
              onAddNew={() => {
                setNewFabricTypeError('');
                setNewFabricTypeName('');
                setNewFabricTypeDesc('');
                setShowAddFabricTypeModal(true);
              }}
              allowedRoles={['MILL_MASTER', 'PRODUCTION_PLANNER', 'GATE_CLERK']}
              label="+ Add New Fabric Type"
            />
          </div>
          <select
            name="fiber_type"
            value={formData.fiber_type || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="">-- Select fabric type --</option>
            {fabricTypes.map((ft) => (
              <option key={ft} value={ft}>
                {ft}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">construction</label>
          <input
            type="text"
            name="construction"
            value={formData.construction || ''}
            onChange={handleChange}
            placeholder="e.g. 92x88 / 40x40"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">width</label>
          <input
            type="number"
            name="width"
            value={formData.width || ''}
            onChange={handleChange}
            placeholder="e.g. 58"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">weight gsm</label>
          <input
            type="number"
            name="weight_gsm"
            value={formData.weight_gsm || ''}
            onChange={handleChange}
            placeholder="e.g. 180"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">description</label>
          <input
            type="text"
            name="description"
            value={formData.description || ''}
            onChange={handleChange}
            placeholder="e.g. Suitable for reactive and disperse dyeing"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        <div className="pt-4 flex gap-4">
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-xs w-full disabled:opacity-50 transition"
          >
            {submitting ? 'Saving...' : 'Save Quality'}
          </button>
          <Link
            href={cancelHref}
            className="px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 shadow-2xs text-center w-full transition"
          >
            Cancel
          </Link>
        </div>
      </form>

      {/* Modal: Add New Fabric Type */}
      {showAddFabricTypeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <h2 className="text-lg font-bold text-slate-900">New Fabric Type</h2>
              <button
                type="button"
                onClick={handleCancelNewFabricType}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {newFabricTypeError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
                {newFabricTypeError}
              </div>
            )}

            <form onSubmit={handleSaveNewFabricType} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Fabric Type Name *
                </label>
                <input
                  type="text"
                  value={newFabricTypeName}
                  onChange={(e) => setNewFabricTypeName(e.target.value)}
                  placeholder="e.g. Special Technical Fabric, Modal, Rayon, Linen"
                  autoFocus
                  required
                  maxLength={64}
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={newFabricTypeDesc}
                  onChange={(e) => setNewFabricTypeDesc(e.target.value)}
                  placeholder="e.g. High tensile strength synthetic fiber"
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCancelNewFabricType}
                  className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 text-xs sm:text-sm transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingFabricType || !newFabricTypeName.trim()}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs sm:text-sm shadow-xs transition disabled:opacity-50"
                >
                  {savingFabricType ? 'Saving...' : 'Save Fabric Type'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function NewQualityPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading form...</div>}>
      <NewQualityContent />
    </Suspense>
  );
}
