/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';

function NewQualityContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get('returnUrl');
  const targetKey = searchParams.get('targetKey');

  const [formData, setFormData] = useState<any>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded">
          <p className="font-semibold text-red-800">Error saving record:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded shadow border border-slate-200 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">quality name *</label>
          <input
            type="text"
            name="quality_name"
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">fabric type</label>
          <select
            name="fiber_type"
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
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">width</label>
          <input
            type="number"
            name="width"
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">weight gsm</label>
          <input
            type="number"
            name="weight_gsm"
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">description</label>
          <input
            type="text"
            name="description"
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
            {submitting ? 'Saving...' : 'Save quality'}
          </button>
          <Link
            href={cancelHref}
            className="px-4 py-2 bg-slate-100 text-slate-700 font-medium rounded hover:bg-slate-200 text-center w-full transition border border-slate-300"
          >
            Cancel
          </Link>
        </div>
      </form>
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
