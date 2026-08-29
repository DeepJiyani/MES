/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, Suspense, useCallback } from 'react';
import { api } from '@/lib/api';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Plus, Trash2, Layers, AlertCircle, CheckCircle2, PackageCheck } from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';

interface InwardLotRow {
  quality_id: string;
  voucher_number: string;
  total_received_meters: string;
  reference_number: string;
}

function NewInwardLotContent() {
  const router = useRouter();

  const [inwardType, setInwardType] = useState<'MATERIAL_TRANSFER' | 'SAMPLE'>('MATERIAL_TRANSFER');
  const [customerId, setCustomerId] = useState('');
  const [weaverId, setWeaverId] = useState('');
  const [parentTotalReceivedMeters, setParentTotalReceivedMeters] = useState('');

  const [lotRows, setLotRows] = useState<InwardLotRow[]>([
    { quality_id: '', voucher_number: '', total_received_meters: '', reference_number: '' },
  ]);

  const [customers, setCustomers] = useState<any[]>([]);
  const [weavers, setWeavers] = useState<any[]>([]);
  const [qualities, setQualities] = useState<any[]>([]);

  const [loadingMasters, setLoadingMasters] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleRestore = useCallback((restoredData: any) => {
    if (restoredData.inwardType) setInwardType(restoredData.inwardType);
    if (restoredData.customerId) setCustomerId(restoredData.customerId);
    if (restoredData.weaverId) setWeaverId(restoredData.weaverId);
    if (restoredData.parentTotalReceivedMeters !== undefined) setParentTotalReceivedMeters(restoredData.parentTotalReceivedMeters);
    if (restoredData.lotRows && Array.isArray(restoredData.lotRows)) setLotRows(restoredData.lotRows);
  }, []);

  const { navigateToCreate } = useFormStatePreservation({
    formKey: 'new_inward_lot_form',
    onRestore: handleRestore,
  });

  const loadMasters = () => {
    setLoadingMasters(true);
    Promise.all([
      api.get('/customers').catch(() => ({ data: [] })),
      api.get('/weavers').catch(() => ({ data: [] })),
      api.get('/qualities').catch(() => ({ data: [] })),
    ])
      .then(([cRes, wRes, qRes]) => {
        setCustomers((cRes.data || []).filter((c: any) => c.is_active !== false));
        setWeavers((wRes.data || []).filter((w: any) => w.is_active !== false));
        setQualities((qRes.data || []).filter((q: any) => q.is_active !== false));
      })
      .catch(() => setError('Failed to load master options'))
      .finally(() => setLoadingMasters(false));
  };

  useEffect(() => {
    loadMasters();
  }, []);

  const getCurrentFormData = () => ({
    inwardType,
    customerId,
    weaverId,
    parentTotalReceivedMeters,
    lotRows,
  });

  const handleAddRow = () => {
    setLotRows([
      ...lotRows,
      { quality_id: '', voucher_number: '', total_received_meters: '', reference_number: '' },
    ]);
  };

  const handleRemoveRow = (index: number) => {
    if (lotRows.length <= 1) return;
    setLotRows(lotRows.filter((_, i) => i !== index));
  };

  const handleRowChange = (index: number, field: keyof InwardLotRow, value: string) => {
    const updated = [...lotRows];
    updated[index] = { ...updated[index], [field]: value };
    setLotRows(updated);
  };

  // Calculations
  const mainTotalNum = parseFloat(parentTotalReceivedMeters) || 0;
  const childTotalNum = lotRows.reduce((acc, row) => {
    const val = parseFloat(row.total_received_meters);
    return acc + (isNaN(val) ? 0 : val);
  }, 0);
  const differenceNum = mainTotalNum - childTotalNum;
  const isExactMatch = Math.abs(differenceNum) < 0.0001 && mainTotalNum > 0 && childTotalNum > 0;

  const isFormValid =
    Boolean(customerId) &&
    Boolean(weaverId) &&
    mainTotalNum > 0 &&
    isExactMatch &&
    lotRows.length > 0 &&
    lotRows.every((r) => {
      const m = parseFloat(r.total_received_meters);
      const isQualityValid = Boolean(r.quality_id);
      const isMetersValid = !isNaN(m) && m > 0;
      const isVoucherValid = inwardType === 'MATERIAL_TRANSFER' ? Boolean(r.voucher_number?.trim()) : true;
      return isQualityValid && isMetersValid && isVoucherValid;
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !weaverId) {
      setError('Please select Customer and Weaver Mill');
      return;
    }

    if (isNaN(mainTotalNum) || mainTotalNum <= 0) {
      setError('Please enter a valid positive Main Total Received Meters');
      return;
    }

    if (lotRows.length === 0) {
      setError('At least one child quality lot row is required');
      return;
    }

    for (let i = 0; i < lotRows.length; i++) {
      const row = lotRows[i];
      if (!row.quality_id) {
        setError(`Quality Lot #${i + 1}: Fabric Quality is required`);
        return;
      }
      if (inwardType === 'MATERIAL_TRANSFER' && !row.voucher_number.trim()) {
        setError(`Quality Lot #${i + 1}: Voucher Number is required for Material Transfer`);
        return;
      }
      const meters = parseFloat(row.total_received_meters);
      if (isNaN(meters) || meters <= 0) {
        setError(`Quality Lot #${i + 1}: Received meters must be greater than 0`);
        return;
      }
    }

    if (Math.abs(differenceNum) > 0.0001) {
      setError(
        `Sum of child quality received meters (${childTotalNum.toFixed(3)} m) must exactly equal Main Total received meters (${mainTotalNum.toFixed(3)} m)`
      );
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const payload = {
        inward_type: inwardType,
        customer_id: customerId,
        weaver_id: weaverId,
        total_received_meters: parentTotalReceivedMeters,
        lots: lotRows.map((r) => ({
          quality_id: r.quality_id,
          voucher_number: r.voucher_number.trim() || undefined,
          total_received_meters: r.total_received_meters,
          reference_number: r.reference_number.trim() || undefined,
        })),
      };

      const res = await api.post('/inward-lots/bulk', payload);
      const parentId = res.data?.id || (Array.isArray(res.data) ? res.data[0]?.id : null);

      if (parentId) {
        router.push(`/inward/${parentId}`);
      } else {
        router.push('/inward');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create inward stock receipt');
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">New Main Inward / Stock Receipt</h1>
          <p className="text-sm text-slate-500 mt-1">
            Register physical stock arrival from Customer & Weaver, divided into child quality lots in a single atomic transaction.
          </p>
        </div>
        <Link href="/inward" className="text-sm text-slate-600 hover:text-slate-900 font-medium">
          ← Back to Stock Receipts
        </Link>
      </div>

      {error && <div className="mb-6 p-4 bg-red-50 text-red-700 rounded border border-red-200">{error}</div>}

      {loadingMasters ? (
        <div className="p-8 text-center text-slate-500">Loading form options...</div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Top Section: Common Header Details */}
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-6">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
              <PackageCheck className="w-5 h-5 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">1. Main Receipt Information</h2>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-2">Inward Stream Type *</label>
              <div className="grid grid-cols-2 gap-4">
                <label
                  className={`flex items-center justify-center p-3.5 rounded-lg border-2 cursor-pointer transition ${
                    inwardType === 'MATERIAL_TRANSFER'
                      ? 'border-blue-600 bg-blue-50 text-blue-900 font-semibold'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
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

                <label
                  className={`flex items-center justify-center p-3.5 rounded-lg border-2 cursor-pointer transition ${
                    inwardType === 'SAMPLE'
                      ? 'border-amber-600 bg-amber-50 text-amber-900 font-semibold'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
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

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-sm font-semibold text-slate-800">Customer *</label>
                  <AddNewButton
                    onAddNew={() => navigateToCreate('/customers/new', 'customerId', getCurrentFormData())}
                    allowedRoles={['MILL_MASTER', 'GATE_CLERK', 'DISPATCH_BILLING']}
                  />
                </div>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">-- Select Customer --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company_name} ({c.customer_code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-sm font-semibold text-slate-800">Weaver Mill *</label>
                  <AddNewButton
                    onAddNew={() => navigateToCreate('/weavers/new', 'weaverId', getCurrentFormData())}
                    allowedRoles={['MILL_MASTER', 'GATE_CLERK']}
                  />
                </div>
                <select
                  value={weaverId}
                  onChange={(e) => setWeaverId(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">-- Select Weaver --</option>
                  {weavers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.weaver_name} ({w.weaver_code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  Total Received Meters *
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.001"
                    placeholder="e.g. 2000.000"
                    value={parentTotalReceivedMeters}
                    onChange={(e) => setParentTotalReceivedMeters(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500 font-bold"
                  />
                  <span className="absolute right-3 top-2 text-xs font-semibold text-slate-400">meters</span>
                </div>
              </div>
            </div>
          </div>

          {/* Child Quality Lots Section */}
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-blue-600" />
                <h2 className="text-base font-bold text-slate-900">2. Quality & Lot Allocation Breakdown ({lotRows.length})</h2>
              </div>
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-300 rounded text-xs font-semibold hover:bg-blue-100 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                + Add Quality / Lot
              </button>
            </div>

            <div className="space-y-4">
              {lotRows.map((row, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3 relative group hover:border-slate-300 transition"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600 px-2 py-0.5 rounded bg-slate-200">
                      Child Quality Lot #{idx + 1}
                    </span>
                    {lotRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(idx)}
                        className="text-red-600 hover:text-red-800 p-1 text-xs inline-flex items-center gap-1 hover:bg-red-50 rounded transition cursor-pointer"
                        title="Remove quality row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-xs font-semibold text-slate-700">Fabric Quality *</label>
                        <AddNewButton
                          onAddNew={() => navigateToCreate('/qualities/new', `lotRows.${idx}.quality_id`, getCurrentFormData())}
                          allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT', 'GATE_CLERK']}
                        />
                      </div>
                      <select
                        value={row.quality_id}
                        onChange={(e) => handleRowChange(idx, 'quality_id', e.target.value)}
                        required
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500"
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
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Voucher Number {inwardType === 'MATERIAL_TRANSFER' ? '*' : '(Optional)'}
                      </label>
                      <input
                        type="text"
                        placeholder={inwardType === 'MATERIAL_TRANSFER' ? 'e.g. VCH-001' : 'e.g. SMP-REF-01'}
                        value={row.voucher_number}
                        onChange={(e) => handleRowChange(idx, 'voucher_number', e.target.value)}
                        required={inwardType === 'MATERIAL_TRANSFER'}
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Received Meters *</label>
                      <input
                        type="number"
                        step="0.001"
                        placeholder="e.g. 600.000"
                        value={row.total_received_meters}
                        onChange={(e) => handleRowChange(idx, 'total_received_meters', e.target.value)}
                        required
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500 font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Reference No. (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. Bale / Lot Mark"
                        value={row.reference_number}
                        onChange={(e) => handleRowChange(idx, 'reference_number', e.target.value)}
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Live Quantity Integrity Bar */}
            <div className="p-4 rounded-lg border bg-slate-50 space-y-2 mt-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
                <div className="bg-white p-3 rounded border border-slate-200">
                  <div className="text-xs text-slate-500 font-medium">Main Total Received</div>
                  <div className="text-base font-bold text-slate-900 font-mono">
                    {mainTotalNum.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m
                  </div>
                </div>
                <div className="bg-white p-3 rounded border border-slate-200">
                  <div className="text-xs text-slate-500 font-medium">Child Lots Total</div>
                  <div className="text-base font-bold text-blue-900 font-mono">
                    {childTotalNum.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m
                  </div>
                </div>
                <div
                  className={`p-3 rounded border ${
                    isExactMatch
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  <div className="text-xs font-medium">Difference</div>
                  <div className="text-base font-bold font-mono">
                    {differenceNum > 0 ? `+${differenceNum.toFixed(3)}` : differenceNum.toFixed(3)} m
                  </div>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-center gap-2 text-xs">
                {isExactMatch ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    Quantities match exactly. Ready to create Parent Stock Receipt and Child Quality Lots.
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-amber-700 font-semibold">
                    <AlertCircle className="w-4 h-4" />
                    {mainTotalNum <= 0
                      ? 'Enter Main Total Received Meters above.'
                      : differenceNum > 0
                      ? `Allocated child lots are less than Main Total by ${differenceNum.toFixed(3)} m.`
                      : `Allocated child lots exceed Main Total by ${Math.abs(differenceNum).toFixed(3)} m.`}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex justify-end gap-3 pt-2">
            <Link
              href="/inward"
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded hover:bg-slate-50 transition text-sm font-medium"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting || !isFormValid}
              className="px-6 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed shadow-sm cursor-pointer"
            >
              {submitting
                ? 'Creating Main Inward & Quality Lots...'
                : `Create Main Inward (${lotRows.length} Quality Lot${lotRows.length > 1 ? 's' : ''})`}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function NewInwardLotPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading inward entry...</div>}>
      <NewInwardLotContent />
    </Suspense>
  );
}
