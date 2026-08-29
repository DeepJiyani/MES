/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";
import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';

export default function EditQualityPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [formData, setFormData] = useState<any>({});
  const [codeValue, setCodeValue] = useState('');
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (id) {
      api.get(`/qualities/${id}`)
        .then((res: any) => {
          const data = res.data;
          setCodeValue(data['quality_code'] || '');
          
          
          const initialForm: any = {};
          initialForm['quality_name'] = data['quality_name'] || '';
          initialForm['fiber_type'] = data['fiber_type'] || '';
          initialForm['construction'] = data['construction'] || '';
          initialForm['width'] = data['width'] || '';
          initialForm['weight_gsm'] = data['weight_gsm'] || '';
          initialForm['description'] = data['description'] || '';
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
      
      
      await api.put(`/qualities/${id}`, payload);
      router.push('/qualities');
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
        <h1 className="text-2xl font-bold text-slate-900">Edit quality</h1>
        <Link href="/qualities" className="text-blue-600 hover:underline font-medium">Back to Qualities</Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded">
          <p className="font-semibold text-red-800">Error updating record:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded shadow border border-slate-200 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">quality code (Read-Only)</label>
          <input
            type="text"
            value={codeValue}
            disabled
            readOnly
            className="w-full border border-slate-300 bg-slate-100 text-slate-600 rounded p-2 cursor-not-allowed font-mono"
          />
        </div>

        
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">quality name *</label>
          <input
            type="text"
            name="quality_name"
            value={formData['quality_name'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">fabric type</label>
          <select
            name="fiber_type"
            value={formData['fiber_type'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            
          >
            <option value="">-- Select fabric type --</option>
            <option value="Polyester">Polyester</option>
            <option value="Cotton">Cotton</option>
            <option value="Viscose">Viscose</option>
            <option value="Nylon">Nylon</option>
            <option value="Silk">Silk</option>
            <option value="Blend">Blend</option>
            <option value="Acrylic">Acrylic</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">construction</label>
          <input
            type="text"
            name="construction"
            value={formData['construction'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">width</label>
          <input
            type="number"
            name="width"
            value={formData['width'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">weight gsm</label>
          <input
            type="number"
            name="weight_gsm"
            value={formData['weight_gsm'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">description</label>
          <input
            type="text"
            name="description"
            value={formData['description'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            
          />
        </div>

        <div className="pt-4 flex gap-4">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-blue-600 text-white font-medium rounded hover:bg-blue-700 w-full disabled:opacity-50 transition"
          >
            {submitting ? 'Saving Changes...' : 'Update quality'}
          </button>
          <Link
            href="/qualities"
            className="px-4 py-2 bg-slate-100 text-slate-700 font-medium rounded hover:bg-slate-200 text-center w-full transition border border-slate-300"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
