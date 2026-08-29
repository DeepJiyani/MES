/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";
import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';

export default function EditChemicalPage() {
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
      api.get(`/chemicals/${id}`)
        .then((res: any) => {
          const data = res.data;
          setCodeValue(data['chemical_code'] || '');
          
          
          const initialForm: any = {};
          initialForm['chemical_name'] = data['chemical_name'] || '';
          initialForm['unit'] = data['unit'] || '';
          initialForm['color_tag'] = data['color_tag'] || '';
          initialForm['color_code'] = data['color_code'] || '';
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
      
      await api.put(`/chemicals/${id}`, payload);
      router.push('/chemicals');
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

  const currentColorHex = formData.color_code && /^#[0-9A-Fa-f]{6}$/.test(formData.color_code)
    ? formData.color_code
    : '#E53935';

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Edit chemical</h1>
        <Link href="/chemicals" className="text-blue-600 hover:underline font-medium">Back to Chemicals</Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded">
          <p className="font-semibold text-red-800">Error updating record:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded shadow border border-slate-200 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">chemical code (Read-Only)</label>
          <input
            type="text"
            value={codeValue}
            disabled
            readOnly
            className="w-full border border-slate-300 bg-slate-100 text-slate-600 rounded p-2 cursor-not-allowed font-mono"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">chemical name *</label>
          <input
            type="text"
            name="chemical_name"
            value={formData['chemical_name'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">unit *</label>
          <select
            name="unit"
            value={formData['unit'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          >
            <option value="">-- Select unit --</option>
            <option value="kg">kg</option>
            <option value="g">g</option>
            <option value="L">L</option>
            <option value="mL">mL</option>
            <option value="ppm">ppm</option>
            <option value="%">%</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">color tag</label>
          <input
            type="text"
            name="color_tag"
            value={formData['color_tag'] || ''}
            onChange={handleChange}
            placeholder="e.g. Red, Blue, Yellow, Neutral"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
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
              value={formData['color_code'] || ''}
              onChange={handleChange}
              placeholder="#E53935"
              maxLength={7}
              className="w-36 border border-slate-300 text-slate-900 bg-white rounded p-2 font-mono uppercase focus:ring-blue-500 focus:border-blue-500 text-sm"
            />
            {formData['color_code'] && (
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
            className="px-4 py-2 bg-blue-600 text-white font-medium rounded hover:bg-blue-700 w-full disabled:opacity-50 transition"
          >
            {submitting ? 'Saving Changes...' : 'Update chemical'}
          </button>
          <Link
            href="/chemicals"
            className="px-4 py-2 bg-slate-100 text-slate-700 font-medium rounded hover:bg-slate-200 text-center w-full transition border border-slate-300"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
