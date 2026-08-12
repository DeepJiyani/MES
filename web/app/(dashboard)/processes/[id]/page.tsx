/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';
import { Thermometer, Flame, RotateCw, Droplets, FlaskConical, Palette, Feather, Sparkles, Layers, Zap, Wind } from 'lucide-react';

const ICON_OPTIONS = [
  { id: 'thermometer', label: 'Thermometer', icon: Thermometer },
  { id: 'flame', label: 'Fire', icon: Flame },
  { id: 'rotate-cw', label: 'Rotating Drum', icon: RotateCw },
  { id: 'droplets', label: 'Water', icon: Droplets },
  { id: 'flask-conical', label: 'Chemical Flask', icon: FlaskConical },
  { id: 'palette', label: 'Color Palette', icon: Palette },
  { id: 'feather', label: 'Soft Touch', icon: Feather },
  { id: 'sparkles', label: 'Special Finish', icon: Sparkles },
  { id: 'layers', label: 'Fabric Roll', icon: Layers },
  { id: 'zap', label: 'High Heat / Singeing', icon: Zap },
  { id: 'wind', label: 'Dryer Air', icon: Wind },
];

const MACHINE_CLASSES = ['JET_DYEING', 'JIGGER', 'STENTER', 'PADDING_MANGLE', 'DRYER', 'CALENDER', 'COMPACTOR', 'SINGEING'];

export default function EditProcessPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [formData, setFormData] = useState<any>({ visual_icon: 'flame' });
  const [codeValue, setCodeValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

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
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading process details...</div>;
  }

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Edit Process</h1>
        <Link href="/processes" className="text-blue-600 hover:underline font-medium">Back to Processes</Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded">
          <p className="font-semibold text-red-800">Error updating process:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded shadow border border-slate-200 space-y-5">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Process Code (Read-Only)</label>
          <input
            type="text"
            value={codeValue}
            disabled
            readOnly
            className="w-full border border-slate-300 bg-slate-100 text-slate-600 rounded p-2 cursor-not-allowed font-mono"
          />
        </div>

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
            {MACHINE_CLASSES.map((mc) => (
              <option key={mc} value={mc}>{mc}</option>
            ))}
          </select>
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
          <label className="block text-sm font-medium text-slate-700 mb-2">Shop-Floor Visual Icon (For Low-Literacy Operators)</label>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
            {ICON_OPTIONS.map((item) => {
              const IconComp = item.icon;
              const isSelected = formData.visual_icon === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFormData({ ...formData, visual_icon: item.id })}
                  className={`flex flex-col items-center p-3 rounded-lg border text-xs font-medium transition cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50 border-blue-600 text-blue-700 ring-2 ring-blue-500 shadow-sm'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <IconComp className={`w-6 h-6 mb-1.5 ${isSelected ? 'text-blue-600' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                </button>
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
    </div>
  );
}
