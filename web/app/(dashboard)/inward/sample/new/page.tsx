/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, Suspense, useCallback, useMemo } from 'react';
import { api } from '@/lib/api';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Plus, Trash2, FlaskConical } from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { Autocomplete } from '@/components/ui/Autocomplete';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';

interface InwardSampleRow {
  quality_id: string;
  challan_number: string;
  lot_number: string;
  total_received_meters: string;
  received_kg: string;
  received_takas: string;
}

function NewInwardSampleContent() {
  const router = useRouter();

  const [customerId, setCustomerId] = useState('');
  const [weaverId, setWeaverId] = useState('');
  const [remarks, setRemarks] = useState('');

  const [sampleRows, setSampleRows] = useState<InwardSampleRow[]>([
    {
      quality_id: '',
      challan_number: '',
      lot_number: '',
      total_received_meters: '',
      received_kg: '',
      received_takas: '',
    },
  ]);

  const [customers, setCustomers] = useState<any[]>([]);
  const [weavers, setWeavers] = useState<any[]>([]);
  const [qualities, setQualities] = useState<any[]>([]);

  const [loadingMasters, setLoadingMasters] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleRestore = useCallback((restoredData: any) => {
    if (restoredData.customerId) setCustomerId(restoredData.customerId);
    if (restoredData.weaverId) setWeaverId(restoredData.weaverId);
    if (restoredData.remarks) setRemarks(restoredData.remarks);
    if (restoredData.sampleRows && Array.isArray(restoredData.sampleRows)) setSampleRows(restoredData.sampleRows);
  }, []);

  const { navigateToCreate } = useFormStatePreservation({
    formKey: 'new_inward_sample_form',
    onRestore: handleRestore,
  });

  const loadMasters = () => {
    setLoadingMasters(true);
    Promise.all([
      api.get('/customers?all=true').catch(() => ({ data: [] })),
      api.get('/weavers?all=true').catch(() => ({ data: [] })),
      api.get('/qualities?all=true').catch(() => ({ data: [] })),
    ])
      .then(([cRes, wRes, qRes]) => {
        const getList = (r: any) => (Array.isArray(r?.data) ? r.data : (r?.data?.data || []));
        setCustomers(getList(cRes).filter((c: any) => c.is_active !== false));
        setWeavers(getList(wRes).filter((w: any) => w.is_active !== false));
        setQualities(getList(qRes).filter((q: any) => q.is_active !== false));
      })
      .catch(() => setError('Failed to load master options'))
      .finally(() => setLoadingMasters(false));
  };

  useEffect(() => {
    loadMasters();
  }, []);

  // Dynamic Fabric Quality Filtering:
  // - If Customer is selected: show GLOBAL qualities + CUSTOMER_SPECIFIC qualities belonging to the selected Customer.
  // - If no Customer is selected: show only GLOBAL qualities.
  // - Never show another customer's CUSTOMER_SPECIFIC qualities.
  const filteredQualities = useMemo(() => {
    if (!customerId) {
      return qualities.filter((q: any) => (q.customer_scope || 'GLOBAL') === 'GLOBAL');
    }
    return qualities.filter((q: any) => {
      if (q.customer_scope === 'CUSTOMER_SPECIFIC') {
        const assignedIds = Array.isArray(q.customer_ids) ? q.customer_ids : [];
        return assignedIds.includes(customerId);
      }
      return true; // GLOBAL
    });
  }, [qualities, customerId]);

  // Clear selected quality if it is no longer valid for the selected customer
  useEffect(() => {
    setSampleRows((prevRows) =>
      prevRows.map((row) => {
        if (row.quality_id && !filteredQualities.some((q: any) => q.id === row.quality_id)) {
          return { ...row, quality_id: '' };
        }
        return row;
      })
    );
  }, [filteredQualities]);

  const getCurrentFormData = () => ({
    customerId,
    weaverId,
    remarks,
    sampleRows,
  });

  const handleAddRow = () => {
    setSampleRows([
      ...sampleRows,
      {
        quality_id: '',
        challan_number: '',
        lot_number: '',
        total_received_meters: '',
        received_kg: '',
        received_takas: '',
      },
    ]);
  };

  const handleRemoveRow = (index: number) => {
    if (sampleRows.length <= 1) return;
    setSampleRows(sampleRows.filter((_, i) => i !== index));
  };

  const handleRowChange = (index: number, field: keyof InwardSampleRow, value: string) => {
    const updated = [...sampleRows];
    updated[index] = { ...updated[index], [field]: value };
    setSampleRows(updated);
  };

  const isFormValid =
    Boolean(customerId) &&
    sampleRows.length > 0 &&
    sampleRows.every((r) => {
      const isQualityValid = Boolean(r.quality_id);
      const kg = parseFloat(r.received_kg);
      const isKgValid = !isNaN(kg) && kg > 0;
      const isTakasValid =
        r.received_takas === '' ||
        r.received_takas === null ||
        r.received_takas === undefined ||
        (!isNaN(Number(r.received_takas)) && Number.isInteger(Number(r.received_takas)));
      const meters = r.total_received_meters ? parseFloat(r.total_received_meters) : null;
      const isMetersValid = meters === null || (!isNaN(meters) && meters > 0);
      return isQualityValid && isKgValid && isTakasValid && isMetersValid;
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      setError('Please select Customer');
      return;
    }

    if (sampleRows.length === 0) {
      setError('At least one quality sample row is required');
      return;
    }

    for (let i = 0; i < sampleRows.length; i++) {
      const row = sampleRows[i];
      if (!row.quality_id) {
        setError(`Sample Item #${i + 1}: Fabric Quality is required`);
        return;
      }
      const kg = parseFloat(row.received_kg);
      if (isNaN(kg) || kg <= 0) {
        setError(`Sample Item #${i + 1}: Received KGs is required and must be greater than 0`);
        return;
      }
      if (row.received_takas !== '' && row.received_takas !== null && row.received_takas !== undefined) {
        const takasNum = Number(row.received_takas);
        if (isNaN(takasNum) || !Number.isInteger(takasNum)) {
          setError(`Sample Item #${i + 1}: Received Takas must be an integer`);
          return;
        }
      }
      if (row.total_received_meters) {
        const meters = parseFloat(row.total_received_meters);
        if (isNaN(meters) || meters <= 0) {
          setError(`Sample Item #${i + 1}: If Received Meters is provided, it must be greater than 0`);
          return;
        }
      }
    }

    setSubmitting(true);
    setError('');

    try {
      const payload = {
        inward_type: 'SAMPLE',
        customer_id: customerId,
        weaver_id: weaverId || undefined,
        remarks: remarks.trim() || undefined,
        lots: sampleRows.map((r) => ({
          quality_id: r.quality_id,
          challan_number: r.challan_number.trim() || undefined,
          lot_number: r.lot_number.trim() || undefined,
          total_received_meters: r.total_received_meters.trim() || undefined,
          received_kg: r.received_kg.trim(),
          received_takas: (r.received_takas !== '' && r.received_takas !== null && r.received_takas !== undefined) ? Number(r.received_takas) : undefined,
        })),
      };

      const res = await api.post('/inward-lots/bulk', payload);
      const parentId = res.data?.id || (Array.isArray(res.data) ? res.data[0]?.id : null);

      if (parentId) {
        router.push(`/inward/${parentId}`);
      } else {
        router.push('/inward/sample');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create inward sample receipt');
      setSubmitting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">New Inward Sample</h1>
          <p className="text-sm text-slate-500 mt-1">
            Register sample fabric arrival from Customer & Weaver for testing and lab trials.
          </p>
        </div>
        <Link href="/inward/sample" className="text-sm text-slate-600 hover:text-slate-900 font-medium">
          ← Back to Inward Sample
        </Link>
      </div>

      {error && <div className="mb-6 p-4 bg-red-50 text-red-700 rounded border border-red-200">{error}</div>}

      {loadingMasters ? (
        <div className="p-8 text-center text-slate-500">Loading form options...</div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Top Section: Common Header Details */}
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6 space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-5 h-5 text-amber-600" />
                <h2 className="text-base font-bold text-slate-900">1. Sample Receipt Information</h2>
              </div>
              <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                Sample Inward
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-sm font-semibold text-slate-800">Customer *</label>
                  <AddNewButton
                    onAddNew={() => navigateToCreate('/customers/new', 'customerId', getCurrentFormData())}
                    allowedRoles={['MILL_MASTER', 'GATE_CLERK']}
                  />
                </div>
                <Autocomplete
                  value={customerId}
                  onChange={(val) => setCustomerId(val || '')}
                  placeholder="-- Select Customer --"
                  allValue=""
                  staticOptions={customers.map((c) => ({
                    id: c.id,
                    label: c.company_name,
                    subLabel: `(${c.customer_code})`,
                  }))}
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-sm font-semibold text-slate-800">Weaver (Optional)</label>
                  <AddNewButton
                    onAddNew={() => navigateToCreate('/weavers/new', 'weaverId', getCurrentFormData())}
                    allowedRoles={['MILL_MASTER', 'GATE_CLERK']}
                  />
                </div>
                <Autocomplete
                  value={weaverId}
                  onChange={(val) => setWeaverId(val || '')}
                  placeholder="-- No Weaver (Optional) --"
                  allValue=""
                  staticOptions={weavers.map((w) => ({
                    id: w.id,
                    label: w.weaver_name,
                    subLabel: `(${w.weaver_code})`,
                  }))}
                />
              </div>

              {/* Remarks (Optional) */}
              <div className="md:col-span-2">
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  Remarks
                </label>
                <textarea
                  rows={3}
                  placeholder="Enter any relevant notes, production/processing details, or testing instructions..."
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900 focus:ring-amber-500 focus:border-amber-500"
                />
              </div>
            </div>
          </div>

          {/* Bottom Section: Quality & Lot Allocation Breakdown */}
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6 space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-base font-bold text-slate-900">2. Quality & Sample Allocation Breakdown</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Specify fabric quality, challan, lot tag, received weight, and takas.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddRow}
                className="px-3 py-1.5 bg-amber-50 text-amber-700 hover:bg-amber-100 rounded-lg text-xs font-semibold flex items-center gap-1 transition border border-amber-200"
              >
                <Plus className="w-4 h-4" /> Add Quality Row
              </button>
            </div>

            <div className="overflow-x-auto min-h-[260px] pb-12">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    <th className="py-2.5 px-3 min-w-[220px]">
                      <div className="flex items-center justify-between">
                        <span>1. Quality *</span>
                        <AddNewButton
                          onAddNew={() => navigateToCreate('/qualities/new', 'sampleRows.0.quality_id', getCurrentFormData())}
                          allowedRoles={['MILL_MASTER', 'GATE_CLERK']}
                        />
                      </div>
                    </th>
                    <th className="py-2.5 px-3 min-w-[140px]">2. Challan Number</th>
                    <th className="py-2.5 px-3 min-w-[140px]">3. Lot Number</th>
                    <th className="py-2.5 px-3 min-w-[140px]">4. Received Meters</th>
                    <th className="py-2.5 px-3 min-w-[140px]">5. Received KGs *</th>
                    <th className="py-2.5 px-3 min-w-[130px]">6. Received Takas</th>
                    <th className="py-2.5 px-3 text-center w-12">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sampleRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/50">
                      {/* 1. Quality */}
                      <td className="py-2 px-3">
                        <Autocomplete
                          value={row.quality_id}
                          onChange={(val) => handleRowChange(idx, 'quality_id', val || '')}
                          placeholder="-- Select Quality --"
                          allValue=""
                          size="sm"
                          staticOptions={filteredQualities.map((q) => ({
                            id: q.id,
                            label: q.quality_name,
                            subLabel: `(${q.quality_code})${q.customer_scope === 'CUSTOMER_SPECIFIC' ? ' [Customer Specific]' : ''}`,
                          }))}
                        />
                      </td>

                      {/* 2. Challan Number */}
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          placeholder="e.g. CH-2026-001"
                          value={row.challan_number}
                          onChange={(e) => handleRowChange(idx, 'challan_number', e.target.value)}
                          className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 font-mono focus:ring-amber-500 focus:border-amber-500"
                        />
                      </td>

                      {/* 3. Lot Number */}
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          placeholder="e.g. LOT-40S-A"
                          value={row.lot_number}
                          onChange={(e) => handleRowChange(idx, 'lot_number', e.target.value)}
                          className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 font-mono focus:ring-amber-500 focus:border-amber-500"
                        />
                      </td>

                      {/* 4. Received Meters (Optional) */}
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          step="0.001"
                          min="0.001"
                          placeholder="Optional (m)"
                          value={row.total_received_meters}
                          onChange={(e) => handleRowChange(idx, 'total_received_meters', e.target.value)}
                          className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 font-mono focus:ring-amber-500 focus:border-amber-500"
                        />
                      </td>

                      {/* 5. Received KGs (Mandatory) */}
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          step="0.001"
                          min="0.001"
                          placeholder="e.g. 50.000"
                          value={row.received_kg}
                          onChange={(e) => handleRowChange(idx, 'received_kg', e.target.value)}
                          required
                          className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 font-mono font-semibold focus:ring-amber-500 focus:border-amber-500"
                        />
                      </td>

                      {/* 6. Received Takas (Optional) */}
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          step="1"
                          placeholder="e.g. 1"
                          value={row.received_takas}
                          onChange={(e) => handleRowChange(idx, 'received_takas', e.target.value)}
                          className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 font-mono font-semibold focus:ring-amber-500 focus:border-amber-500"
                        />
                      </td>

                      {/* Action */}
                      <td className="py-2 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(idx)}
                          disabled={sampleRows.length <= 1}
                          className="text-slate-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed transition p-1"
                          title="Remove Row"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
            <Link
              href="/inward/sample"
              className="px-5 py-2.5 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition inline-flex items-center justify-center w-full sm:w-auto text-center"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting || !isFormValid}
              className="px-6 py-2.5 bg-amber-600 text-white rounded-lg text-sm font-semibold hover:bg-amber-700 transition disabled:opacity-50 disabled:cursor-not-allowed shadow-sm inline-flex items-center justify-center w-full sm:w-auto text-center cursor-pointer"
            >
              {submitting ? 'Creating Inward Sample...' : 'Save Inward Sample'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function NewInwardSamplePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading form...</div>}>
      <NewInwardSampleContent />
    </Suspense>
  );
}
