/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, Suspense, useCallback, useMemo } from 'react';
import { api } from '@/lib/api';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Plus, Trash2, Layers, PackageCheck } from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { Autocomplete } from '@/components/ui/Autocomplete';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';

interface InwardLotRow {
  quality_id: string;
  challan_number: string;
  lot_number: string;
  total_received_meters: string;
  received_kg: string;
  received_takas: string;
}

function NewInwardLotContent() {
  const router = useRouter();

  const [inwardType, setInwardType] = useState<'MATERIAL_TRANSFER' | 'SAMPLE'>('MATERIAL_TRANSFER');
  const [customerId, setCustomerId] = useState('');
  const [weaverId, setWeaverId] = useState('');
  const [commonLotNumber, setCommonLotNumber] = useState('');
  const [remarks, setRemarks] = useState('');

  const [lotRows, setLotRows] = useState<InwardLotRow[]>([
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
    if (restoredData.inwardType) setInwardType(restoredData.inwardType);
    if (restoredData.customerId) setCustomerId(restoredData.customerId);
    if (restoredData.weaverId) setWeaverId(restoredData.weaverId);
    if (restoredData.commonLotNumber) setCommonLotNumber(restoredData.commonLotNumber);
    if (restoredData.remarks) setRemarks(restoredData.remarks);
    if (restoredData.lotRows && Array.isArray(restoredData.lotRows)) setLotRows(restoredData.lotRows);
  }, []);

  const { navigateToCreate } = useFormStatePreservation({
    formKey: 'new_inward_lot_form',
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
    setLotRows((prevRows) =>
      prevRows.map((row) => {
        if (row.quality_id && !filteredQualities.some((q: any) => q.id === row.quality_id)) {
          return { ...row, quality_id: '' };
        }
        return row;
      })
    );
  }, [filteredQualities]);

  const getCurrentFormData = () => ({
    inwardType,
    customerId,
    weaverId,
    commonLotNumber,
    remarks,
    lotRows,
  });

  const handleAddRow = () => {
    setLotRows([
      ...lotRows,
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
    if (lotRows.length <= 1) return;
    setLotRows(lotRows.filter((_, i) => i !== index));
  };

  const handleRowChange = (index: number, field: keyof InwardLotRow, value: string) => {
    const updated = [...lotRows];
    updated[index] = { ...updated[index], [field]: value };
    setLotRows(updated);
  };

  const isFormValid =
    Boolean(customerId) &&
    lotRows.length > 0 &&
    lotRows.every((r) => {
      const isQualityValid = Boolean(r.quality_id);
      const meters = parseFloat(r.total_received_meters);
      const isMetersValid = !isNaN(meters) && meters > 0;
      const isTakasValid =
        r.received_takas === '' ||
        r.received_takas === null ||
        r.received_takas === undefined ||
        (!isNaN(Number(r.received_takas)) && Number.isInteger(Number(r.received_takas)));
      const kg = r.received_kg ? parseFloat(r.received_kg) : null;
      const isKgValid = kg === null || (!isNaN(kg) && kg > 0);
      return isQualityValid && isMetersValid && isTakasValid && isKgValid;
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      setError('Please select Customer');
      return;
    }

    if (lotRows.length === 0) {
      setError('At least one quality lot row is required');
      return;
    }

    for (let i = 0; i < lotRows.length; i++) {
      const row = lotRows[i];
      if (!row.quality_id) {
        setError(`Quality Lot #${i + 1}: Fabric Quality is required`);
        return;
      }
      const meters = parseFloat(row.total_received_meters);
      if (isNaN(meters) || meters <= 0) {
        setError(`Quality Lot #${i + 1}: Received Meters is required and must be greater than 0`);
        return;
      }
      if (row.received_takas !== '' && row.received_takas !== null && row.received_takas !== undefined) {
        const takasNum = Number(row.received_takas);
        if (isNaN(takasNum) || !Number.isInteger(takasNum)) {
          setError(`Quality Lot #${i + 1}: Received Takas must be an integer`);
          return;
        }
      }
      if (row.received_kg) {
        const kg = parseFloat(row.received_kg);
        if (isNaN(kg) || kg <= 0) {
          setError(`Quality Lot #${i + 1}: Received KGs must be greater than 0 if provided`);
          return;
        }
      }
    }

    setSubmitting(true);
    setError('');

    try {
      const payload = {
        inward_type: inwardType,
        customer_id: customerId,
        weaver_id: weaverId || undefined,
        lot_number: commonLotNumber.trim() || undefined,
        remarks: remarks.trim() || undefined,
        lots: lotRows.map((r) => ({
          quality_id: r.quality_id,
          challan_number: r.challan_number.trim() || undefined,
          lot_number: r.lot_number.trim() || (lotRows.length === 1 && commonLotNumber.trim() ? commonLotNumber.trim() : undefined),
          total_received_meters: r.total_received_meters.trim(),
          received_kg: r.received_kg.trim() || undefined,
          received_takas: (r.received_takas !== '' && r.received_takas !== null && r.received_takas !== undefined) ? Number(r.received_takas) : undefined,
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
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">New Inward Lot</h1>
          <p className="text-sm text-slate-500 mt-1">
            Register physical grey fabric stock arrival from Customer & Weaver with physical takas auto-created.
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
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Top Section: Common Header Details */}
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6 space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <PackageCheck className="w-5 h-5 text-blue-600" />
                <h2 className="text-base font-bold text-slate-900">1. Main Receipt Information</h2>
              </div>
              <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                Material Inward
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
                  placeholder="-- Select Weaver (Optional) --"
                  allValue=""
                  staticOptions={weavers.map((w) => ({
                    id: w.id,
                    label: w.weaver_name,
                    subLabel: `(${w.weaver_code})`,
                  }))}
                />
              </div>

              {/* Manual Lot Number (Optional) */}
              <div className="md:col-span-2">
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  Lot Number (Manual / Optional)
                </label>
                <input
                  type="text"
                  placeholder="Enter custom Lot Number (leave blank to auto-generate, e.g. LOT-YYYYMMDD-XXXX)"
                  value={commonLotNumber}
                  onChange={(e) => setCommonLotNumber(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500 font-mono"
                />
                <p className="text-xs text-slate-500 mt-1">
                  If entered, this exact value will be used as the Lot Number. If left blank, a unique Lot Number will be automatically generated.
                </p>
              </div>

              {/* Remarks (Optional) */}
              <div className="md:col-span-2">
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  Remarks
                </label>
                <textarea
                  rows={3}
                  placeholder="Enter any relevant notes, production/processing details, or delivery instructions..."
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Child Quality Lots Section */}
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6 space-y-4">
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
                      Quality Lot #{idx + 1}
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                    {/* 1. Quality * */}
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-xs font-semibold text-slate-700">Quality *</label>
                        <AddNewButton
                          onAddNew={() => navigateToCreate('/qualities/new', `lotRows.${idx}.quality_id`, getCurrentFormData())}
                          allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT', 'GATE_CLERK']}
                        />
                      </div>
                      <Autocomplete
                        value={row.quality_id}
                        onChange={(val) => handleRowChange(idx, 'quality_id', val || '')}
                        placeholder="Select Quality"
                        allValue=""
                        size="sm"
                        staticOptions={filteredQualities.map((q) => ({
                          id: q.id,
                          label: q.quality_name,
                          subLabel: `(${q.quality_code})${q.customer_scope === 'CUSTOMER_SPECIFIC' ? ' [Customer Specific]' : ''}`,
                        }))}
                      />
                    </div>

                    {/* 2. Challan Number */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Challan Number</label>
                      <input
                        type="text"
                        placeholder="e.g. CH-2026-001"
                        value={row.challan_number}
                        onChange={(e) => handleRowChange(idx, 'challan_number', e.target.value)}
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500 font-mono"
                      />
                    </div>

                    {/* 3. Lot Number */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Lot Number</label>
                      <input
                        type="text"
                        placeholder={commonLotNumber ? `Auto (${commonLotNumber})` : 'Auto if blank'}
                        value={row.lot_number}
                        onChange={(e) => handleRowChange(idx, 'lot_number', e.target.value)}
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500 font-mono"
                      />
                    </div>

                    {/* 4. Received Meters * (Mandatory) */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Received Meters *</label>
                      <input
                        type="number"
                        step="0.001"
                        placeholder="e.g. 2000.000"
                        value={row.total_received_meters}
                        onChange={(e) => handleRowChange(idx, 'total_received_meters', e.target.value)}
                        required
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500 font-semibold"
                      />
                    </div>

                    {/* 5. Received KGs (Optional) */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Received KGs</label>
                      <input
                        type="number"
                        step="0.001"
                        placeholder="e.g. 500.000 (Optional)"
                        value={row.received_kg}
                        onChange={(e) => handleRowChange(idx, 'received_kg', e.target.value)}
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>

                    {/* 6. Received Takas */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Received Takas</label>
                      <input
                        type="number"
                        step="1"
                        placeholder="e.g. 10"
                        value={row.received_takas}
                        onChange={(e) => handleRowChange(idx, 'received_takas', e.target.value)}
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 focus:ring-blue-500 focus:border-blue-500 font-bold text-blue-700"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
            <Link
              href="/inward"
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded hover:bg-slate-50 transition text-sm font-medium inline-flex items-center justify-center w-full sm:w-auto text-center"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting || !isFormValid}
              className="px-6 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed shadow-sm cursor-pointer w-full sm:w-auto text-center justify-center inline-flex items-center"
            >
              {submitting
                ? 'Creating Inward Receipt & Takas...'
                : `Create Inward Receipt (${lotRows.length} Quality Lot${lotRows.length > 1 ? 's' : ''})`}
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
