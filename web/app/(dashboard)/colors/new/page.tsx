/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';

function normalizeHex(val: string): string {
  if (!val) return '';
  const clean = val.trim().replace(/^#/, '');
  if (/^[0-9A-Fa-f]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  return val.trim();
}

function getPickerColor(val?: string): string {
  if (!val) return '#3B82F6';
  const clean = val.trim().replace(/^#/, '');
  if (/^[0-9A-Fa-f]{6}$/.test(clean)) {
    return `#${clean}`;
  }
  return '#3B82F6';
}

function NewColorContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get('returnUrl');
  const targetKey = searchParams.get('targetKey');

  const [formData, setFormData] = useState<any>({ color_code: '#3B82F6' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const payload = { ...formData };
      if (payload.color_code) {
        payload.color_code = normalizeHex(payload.color_code);
      }
      
      const res = await api.post('/colors', payload);
      if (returnUrl) {
        const delim = returnUrl.includes('?') ? '&' : '?';
        router.push(
          `${returnUrl}${delim}created_entity_id=${res.data.id}&target_key=${encodeURIComponent(targetKey || '')}`
        );
      } else {
        router.push('/colors');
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

  const cancelHref = returnUrl || '/colors';

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">New Color</h1>
        <Link href={cancelHref} className="text-blue-600 hover:underline font-medium">
          {returnUrl ? '← Return to Form' : 'Back to Colors'}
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
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">color name *</label>
          <input
            type="text"
            name="color_name"
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Color Code / Shade (Pick or Enter 6-Digit Hex)
          </label>
          <div className="flex items-center gap-3">
            <div className="relative flex items-center">
              <input
                type="color"
                value={getPickerColor(formData.color_code)}
                onChange={(e) => {
                  setFormData({ ...formData, color_code: e.target.value.toUpperCase() });
                }}
                className="w-12 h-10 p-1 rounded border border-slate-300 cursor-pointer bg-white"
                title="Choose color from palette"
              />
            </div>
            <div className="flex-1">
              <input
                type="text"
                name="color_code"
                value={formData.color_code || ''}
                onChange={(e) => {
                  setFormData({ ...formData, color_code: e.target.value.toUpperCase() });
                }}
                placeholder="#3B82F6 or 3B82F6"
                maxLength={7}
                className="w-full font-mono border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500 uppercase"
              />
            </div>
            <div
              className="w-10 h-10 rounded border border-slate-300 shadow-inner flex-shrink-0"
              style={{ backgroundColor: getPickerColor(formData.color_code) }}
              title="Color Preview"
            />
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Click the color box to pick a color visually, or type a 6-digit hex code manually.
          </p>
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
            {submitting ? 'Saving...' : 'Save color'}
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

export default function NewColorPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading form...</div>}>
      <NewColorContent />
    </Suspense>
  );
}
