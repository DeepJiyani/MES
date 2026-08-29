/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";
import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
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

export default function EditMachinePage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [formData, setFormData] = useState<any>({});
  const [machineClasses, setMachineClasses] = useState<string[]>(DEFAULT_MACHINE_CLASSES);
  const [codeValue, setCodeValue] = useState('');
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/machines/classes')
      .then((res: any) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          const names = res.data.map((c: any) => c.class_name || c.name || c).filter(Boolean);
          setMachineClasses(Array.from(new Set([...DEFAULT_MACHINE_CLASSES, ...names])));
        }
      })
      .catch(() => {});

    if (id) {
      api.get(`/machines/${id}`)
        .then((res: any) => {
          const data = res.data;
          setCodeValue(data['workstation_id'] || '');
          setVersion(data.version);
          
          const initialForm: any = {};
          initialForm['machine_name'] = data['machine_name'] || '';
          initialForm['machine_class'] = data['machine_class'] || '';
          initialForm['min_capacity_kg'] = data['min_capacity_kg'] || '';
          initialForm['max_capacity_kg'] = data['max_capacity_kg'] || '';
          initialForm['kanban_column_order'] = data['kanban_column_order'] || '';
          initialForm['status'] = data['status'] || '';
          setFormData(initialForm);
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
      const payload = { ...formData };
      if (payload.kanban_column_order) payload.kanban_column_order = Number(payload.kanban_column_order); if (version !== undefined) payload.version = version;
      
      await api.put(`/machines/${id}`, payload);
      router.push('/machines');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setError(err.response.data?.message || 'Conflict / Optimistic Locking error: Record modified by another user.');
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

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading details...</div>;
  }

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Edit machine</h1>
        <Link href="/machines" className="text-blue-600 hover:underline font-medium">Back to Machines</Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded">
          <p className="font-semibold text-red-800">Error updating record:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded shadow border border-slate-200 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">workstation id (Read-Only)</label>
          <input
            type="text"
            value={codeValue}
            disabled
            readOnly
            className="w-full border border-slate-300 bg-slate-100 text-slate-600 rounded p-2 cursor-not-allowed font-mono"
          />
        </div>

        
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">machine name *</label>
          <input
            type="text"
            name="machine_name"
            value={formData['machine_name'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">machine class *</label>
          <select
            name="machine_class"
            value={formData['machine_class'] || ''}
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
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">min capacity kg *</label>
          <input
            type="number"
            name="min_capacity_kg"
            value={formData['min_capacity_kg'] || ''}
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
            value={formData['max_capacity_kg'] || ''}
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
            value={formData['kanban_column_order'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">status *</label>
          <select
            name="status"
            value={formData['status'] || ''}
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
            className="px-4 py-2 bg-blue-600 text-white font-medium rounded hover:bg-blue-700 w-full disabled:opacity-50 transition"
          >
            {submitting ? 'Saving Changes...' : 'Update machine'}
          </button>
          <Link
            href="/machines"
            className="px-4 py-2 bg-slate-100 text-slate-700 font-medium rounded hover:bg-slate-200 text-center w-full transition border border-slate-300"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
