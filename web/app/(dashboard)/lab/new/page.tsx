/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function NewLabTrialPage() {
  const router = useRouter();

  const [customerId, setCustomerId] = useState('');
  const [weaverId, setWeaverId] = useState('');
  const [qualityId, setQualityId] = useState('');
  const [colorId, setColorId] = useState('');
  const [targetColor, setTargetColor] = useState('');
  const [colorDensityPercent, setColorDensityPercent] = useState('');

  const [customers, setCustomers] = useState<any[]>([]);
  const [weavers, setWeavers] = useState<any[]>([]);
  const [qualities, setQualities] = useState<any[]>([]);
  const [colors, setColors] = useState<any[]>([]);

  const [loadingMasters, setLoadingMasters] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api.get('/customers'),
      api.get('/weavers'),
      api.get('/qualities'),
      api.get('/colors'),
    ])
      .then(([cRes, wRes, qRes, colRes]: any) => {
        setCustomers(cRes.data.filter((i: any) => i.is_active !== false));
        setWeavers(wRes.data.filter((i: any) => i.is_active !== false));
        setQualities(qRes.data.filter((i: any) => i.is_active !== false));
        setColors(colRes.data.filter((i: any) => i.is_active !== false));
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load master options');
      })
      .finally(() => setLoadingMasters(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !weaverId || !qualityId || !colorId || !targetColor || !colorDensityPercent) {
      setError('Please fill in all required fields');
      return;
    }

    const density = parseFloat(colorDensityPercent);
    if (isNaN(density) || density < 0 || density > 100) {
      setError('Color density percent must be between 0 and 100');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const res = await api.post('/lab-trials', {
        customer_id: customerId,
        weaver_id: weaverId,
        quality_id: qualityId,
        color_id: colorId,
        target_color: targetColor.trim(),
        color_density_percent: colorDensityPercent,
      });

      router.push(`/lab/${res.data.id}`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create lab trial');
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">New Lab Process Trial</h1>
          <p className="text-sm text-slate-500 mt-1">
            System will automatically generate a unique <span className="font-mono font-semibold text-purple-700">Lab Process ID</span> sequence.
          </p>
        </div>
        <Link href="/lab" className="text-sm text-slate-600 hover:text-slate-900 font-medium">
          ← Back to Lab Trials
        </Link>
      </div>

      {error && <div className="mb-6 p-4 bg-red-50 text-red-700 rounded border border-red-200">{error}</div>}

      {loadingMasters ? (
        <div className="p-8 text-center text-slate-500">Loading master options...</div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Customer Account *</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900"
              >
                <option value="">Select Customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company_name} ({c.customer_code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Weaver Mill *</label>
              <select
                value={weaverId}
                onChange={(e) => setWeaverId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900"
              >
                <option value="">Select Weaver</option>
                {weavers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.weaver_name} ({w.weaver_code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Fabric Quality *</label>
              <select
                value={qualityId}
                onChange={(e) => setQualityId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900"
              >
                <option value="">Select Quality</option>
                {qualities.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.quality_name} ({q.quality_code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Target Color Master *</label>
              <select
                value={colorId}
                onChange={(e) => setColorId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900"
              >
                <option value="">Select Color</option>
                {colors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.color_name} ({c.color_code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Target Shade / Color Description *</label>
              <input
                type="text"
                placeholder="e.g. Deep Navy Blue (Batch 2)"
                value={targetColor}
                onChange={(e) => setTargetColor(e.target.value)}
                required
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Color Density (%) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                placeholder="e.g. 3.50"
                value={colorDensityPercent}
                onChange={(e) => setColorDensityPercent(e.target.value)}
                required
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <Link href="/lab" className="px-4 py-2 border border-slate-300 text-slate-700 rounded hover:bg-slate-50 transition text-sm font-medium">
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium text-sm disabled:opacity-50"
            >
              {submitting ? 'Creating Lab Trial...' : 'Create Lab Trial'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
