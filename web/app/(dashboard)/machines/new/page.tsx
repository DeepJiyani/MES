/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';

const DEFAULT_MACHINE_CLASSES = [
  'JET_DYEING',
  'JIGGER',
  'STENTER',
  'PADDING_MANGLE',
  'DRYER',
  'CALENDER',
  'COMPACTOR',
  'SINGEING',
];

function NewMachineContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get('returnUrl');
  const targetKey = searchParams.get('targetKey');

  const [formData, setFormData] = useState<any>({});
  const [machineClasses, setMachineClasses] = useState<string[]>(DEFAULT_MACHINE_CLASSES);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Add New Machine Class Modal State
  const [showAddClassModal, setShowAddClassModal] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newClassError, setNewClassError] = useState('');
  const [savingClass, setSavingClass] = useState(false);

  const loadMachineClasses = useCallback(async () => {
    try {
      const res = await api.get('/machines/classes');
      if (Array.isArray(res.data) && res.data.length > 0) {
        const names = res.data.map((c: any) => c.class_name || c.name || c).filter(Boolean);
        const combined = Array.from(new Set([...DEFAULT_MACHINE_CLASSES, ...names]));
        setMachineClasses(combined);
      }
    } catch {
      // Keep default classes if endpoint fails
    }
  }, []);

  useEffect(() => {
    loadMachineClasses();
  }, [loadMachineClasses]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const payload = { ...formData };
      if (payload.kanban_column_order) payload.kanban_column_order = Number(payload.kanban_column_order);
      
      const res = await api.post('/machines', payload);
      if (returnUrl) {
        const delim = returnUrl.includes('?') ? '&' : '?';
        router.push(
          `${returnUrl}${delim}created_entity_id=${res.data.id}&target_key=${encodeURIComponent(targetKey || '')}`
        );
      } else {
        router.push('/machines');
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
    const { name, value } = e.target;
    if (name === 'machine_class' && value === '__ADD_NEW__') {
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
      setFormData((prev: any) => ({ ...prev, machine_class: createdName }));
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

  const cancelHref = returnUrl || '/machines';

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">New Machine</h1>
        <Link href={cancelHref} className="text-blue-600 hover:underline font-medium">
          {returnUrl ? '← Return to Form' : 'Back to Machines'}
        </Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded">
          <p className="font-semibold text-red-800">Error saving record:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded shadow border border-slate-200 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">machine name *</label>
          <input
            type="text"
            name="machine_name"
            value={formData.machine_name || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">machine class *</label>
          <select
            name="machine_class"
            value={formData.machine_class || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          >
            <option value="">-- Select machine class --</option>
            {machineClasses.map((mc) => (
              <option key={mc} value={mc}>
                {mc}
              </option>
            ))}
            <option value="__ADD_NEW__" className="text-blue-600 font-semibold bg-blue-50">
              + Add New Machine Class
            </option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">min capacity kg *</label>
          <input
            type="number"
            name="min_capacity_kg"
            value={formData.min_capacity_kg || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">max capacity kg *</label>
          <input
            type="number"
            name="max_capacity_kg"
            value={formData.max_capacity_kg || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">kanban column order *</label>
          <input
            type="number"
            name="kanban_column_order"
            value={formData.kanban_column_order || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">status *</label>
          <select
            name="status"
            value={formData.status || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          >
            <option value="">-- Select status --</option>
            <option value="IDLE">IDLE</option>
            <option value="RUNNING">RUNNING</option>
            <option value="MAINTENANCE">MAINTENANCE</option>
            <option value="INACTIVE">INACTIVE</option>
          </select>
        </div>

        <div className="pt-4 flex gap-4">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-blue-600 text-white font-medium rounded hover:bg-blue-700 w-full disabled:opacity-50 transition shadow-xs"
          >
            {submitting ? 'Saving...' : 'Save machine'}
          </button>
          <Link
            href={cancelHref}
            className="px-4 py-2 bg-slate-100 text-slate-700 font-medium rounded hover:bg-slate-200 text-center w-full transition border border-slate-300"
          >
            Cancel
          </Link>
        </div>
      </form>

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
                  placeholder="e.g. FINISHING_SPECIAL"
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

export default function NewMachinePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading form...</div>}>
      <NewMachineContent />
    </Suspense>
  );
}
