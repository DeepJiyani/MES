/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function NewInwardLotPage() {
  const router = useRouter();

  const [inwardType, setInwardType] = useState<'MATERIAL_TRANSFER' | 'SAMPLE'>('MATERIAL_TRANSFER');
  const [customerId, setCustomerId] = useState('');
  const [weaverId, setWeaverId] = useState('');
  const [qualityId, setQualityId] = useState('');
  const [voucherNumber, setVoucherNumber] = useState('');
  const [totalReceivedMeters, setTotalReceivedMeters] = useState('');

  const [customers, setCustomers] = useState<any[]>([]);
  const [weavers, setWeavers] = useState<any[]>([]);
  const [qualities, setQualities] = useState<any[]>([]);

  const [loadingMasters, setLoadingMasters] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api.get('/customers'),
      api.get('/weavers'),
      api.get('/qualities'),
    ])
      .then(([cRes, wRes, qRes]: any) => {
        setCustomers(cRes.data.filter((i: any) => i.is_active !== false));
        setWeavers(wRes.data.filter((i: any) => i.is_active !== false));
        setQualities(qRes.data.filter((i: any) => i.is_active !== false));
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load master data');
      })
      .finally(() => setLoadingMasters(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !weaverId || !qualityId || !totalReceivedMeters) {
      setError('Please fill in all required fields');
      return;
    }
    if (inwardType === 'MATERIAL_TRANSFER' && !voucherNumber.trim()) {
      setError('Voucher number is required for Material Transfer');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const res = await api.post('/inward-lots', {
        inward_type: inwardType,
        customer_id: customerId,
        weaver_id: weaverId,
        quality_id: qualityId,
        voucher_number: inwardType === 'MATERIAL_TRANSFER' ? voucherNumber.trim() : undefined,
        total_received_meters: totalReceivedMeters,
      });

      router.push(`/inward/${res.data.id}`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create inward lot');
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">New Inward Lot</h1>
          <p className="text-sm text-slate-500 mt-1">
            System will automatically generate unique <span className="font-mono font-semibold text-blue-700">Lot ID</span> and <span className="font-mono font-semibold text-amber-700">Sample ID</span> sequences upon creation.
          </p>
        </div>
        <Link href="/inward" className="text-sm text-slate-600 hover:text-slate-900 font-medium">
          ← Back to Inward Lots
        </Link>
      </div>

      {error && <div className="mb-6 p-4 bg-red-50 text-red-700 rounded border border-red-200">{error}</div>}

      {loadingMasters ? (
        <div className="p-8 text-center text-slate-500">Loading form options...</div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-6">
          {/* Entry Type Selection */}
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-2">Inward Stream Type *</label>
            <div className="grid grid-cols-2 gap-4">
              <label className={`flex items-center justify-center p-4 rounded-lg border-2 cursor-pointer transition ${inwardType === 'MATERIAL_TRANSFER' ? 'border-blue-600 bg-blue-50 text-blue-900 font-semibold' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
                <input
                  type="radio"
                  name="inwardType"
                  value="MATERIAL_TRANSFER"
                  checked={inwardType === 'MATERIAL_TRANSFER'}
                  onChange={() => setInwardType('MATERIAL_TRANSFER')}
                  className="mr-3"
                />
                Material Transfer (Production)
              </label>

              <label className={`flex items-center justify-center p-4 rounded-lg border-2 cursor-pointer transition ${inwardType === 'SAMPLE' ? 'border-amber-600 bg-amber-50 text-amber-900 font-semibold' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
                <input
                  type="radio"
                  name="inwardType"
                  value="SAMPLE"
                  checked={inwardType === 'SAMPLE'}
                  onChange={() => setInwardType('SAMPLE')}
                  className="mr-3"
                />
                Sample Fabric
              </label>
            </div>
          </div>

          {/* Master Relationships */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Customer *</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500"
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
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500"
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
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Select Quality</option>
                {qualities.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.quality_name} ({q.quality_code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Conditional Voucher Number & Meters */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {inwardType === 'MATERIAL_TRANSFER' ? (
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">Voucher Number *</label>
                <input
                  type="text"
                  placeholder="Enter customer challan/voucher no."
                  value={voucherNumber}
                  onChange={(e) => setVoucherNumber(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            ) : (
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">Optional Voucher Ref</label>
                <input
                  type="text"
                  placeholder="Optional sample reference no."
                  value={voucherNumber}
                  onChange={(e) => setVoucherNumber(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Total Received Meters *</label>
              <input
                type="number"
                step="0.001"
                placeholder="e.g. 5000.000"
                value={totalReceivedMeters}
                onChange={(e) => setTotalReceivedMeters(e.target.value)}
                required
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <Link href="/inward" className="px-4 py-2 border border-slate-300 text-slate-700 rounded hover:bg-slate-50 transition text-sm font-medium">
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium text-sm disabled:opacity-50"
            >
              {submitting ? 'Creating Inward Lot...' : 'Create Inward Lot'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
