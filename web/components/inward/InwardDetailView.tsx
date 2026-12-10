/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, useCallback } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { CheckCircle2, AlertCircle, Layers, Package, ChevronDown, ChevronUp, Edit3, Check, X, MessageSquare, Truck, Download, Printer } from 'lucide-react';
import { generateOutwardExcelTemplate } from '@/lib/excel-template';
import { PrintDocumentModal, InwardLotPrintDocument, OutwardPrintDocument } from '@/components/print';

interface InwardDetailViewProps {
  id: string;
  expectedType: 'MATERIAL' | 'SAMPLE';
}

export function InwardDetailView({ id, expectedType }: InwardDetailViewProps) {
  const [lot, setLot] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedChildren, setExpandedChildren] = useState<Record<string, boolean>>({});
  const [showLotPrintModal, setShowLotPrintModal] = useState(false);

  // Remarks edit state
  const [isEditingRemarks, setIsEditingRemarks] = useState(false);
  const [remarksValue, setRemarksValue] = useState('');
  const [savingRemarks, setSavingRemarks] = useState(false);
  const [remarksError, setRemarksError] = useState('');

  const isSampleContext = expectedType === 'SAMPLE';
  const backHref = isSampleContext ? '/inward/sample' : '/inward';
  const backLabel = isSampleContext ? '← Back to Inward Sample' : '← Back to Inward Lots';

  const fetchLotData = useCallback(() => {
    if (!id) return;
    setLoading(true);
    api.get(`/inward-lots/${id}`)
      .then((res) => {
        const data = res.data;
        // Validate type matching
        if (isSampleContext && data.inward_type !== 'SAMPLE') {
          setError('Inward Sample record not found or record is not a Sample arrival.');
          setLot(null);
          return;
        }
        if (!isSampleContext && data.inward_type === 'SAMPLE') {
          setError('Inward Material Lot not found or record is an Inward Sample.');
          setLot(null);
          return;
        }

        setLot(data);
        setRemarksValue(data.remarks || '');
        setError('');
      })
      .catch((err) => {
        setError(err.response?.data?.message || (isSampleContext ? 'Failed to load inward sample' : 'Failed to load inward lot'));
      })
      .finally(() => setLoading(false));
  }, [id, isSampleContext]);

  useEffect(() => {
    fetchLotData();
  }, [fetchLotData]);

  const handleStartEditRemarks = () => {
    setRemarksValue(lot?.remarks || '');
    setIsEditingRemarks(true);
    setRemarksError('');
  };

  const handleSaveRemarks = async () => {
    if (!lot?.id) return;
    setSavingRemarks(true);
    setRemarksError('');
    try {
      await api.patch(`/inward-lots/${lot.id}`, { remarks: remarksValue.trim() || undefined });
      setLot((prev: any) => ({ ...prev, remarks: remarksValue.trim() || null }));
      setIsEditingRemarks(false);
    } catch (err: any) {
      setRemarksError(err.response?.data?.message || 'Failed to update remarks');
    } finally {
      setSavingRemarks(false);
    }
  };

  const toggleChildExpansion = (childId: string) => {
    setExpandedChildren((prev) => ({
      ...prev,
      [childId]: prev[childId] === false ? true : false,
    }));
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-500 text-sm">
        Loading {isSampleContext ? 'inward sample' : 'inward lot'} details...
      </div>
    );
  }

  if (error || !lot) {
    return (
      <div className="p-6 max-w-5xl mx-auto space-y-4">
        <div className="p-4 bg-red-50 text-red-700 rounded-lg border border-red-200 text-sm">
          {error || (isSampleContext ? 'Inward sample not found' : 'Inward lot not found')}
        </div>
        <Link href={backHref} className="text-blue-600 hover:underline text-sm font-medium">
          {backLabel}
        </Link>
      </div>
    );
  }

  const isParent = Boolean(lot.is_parent || (lot.children && lot.children.length > 0));
  const childLots: any[] = isParent ? (lot.children || []) : [lot];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4 sm:space-y-6">
      {/* Top Breadcrumb & Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className={`px-2.5 py-1 rounded font-mono font-bold text-sm ${isSampleContext ? 'bg-amber-100 text-amber-900 border border-amber-200' : 'bg-blue-100 text-blue-900 border border-blue-200'}`}>
              {isSampleContext ? 'INWARD SAMPLE' : 'INWARD LOT'}
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 font-mono">
              {isSampleContext ? (lot.sample_id || lot.lot_id) : lot.lot_id}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
              {lot.status}
            </span>
            {lot.outward_status && (
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                lot.outward_status === 'FULLY_OUTWARDED'
                  ? 'bg-purple-100 text-purple-800 border-purple-200'
                  : lot.outward_status === 'PARTIALLY_OUTWARDED'
                  ? 'bg-amber-100 text-amber-800 border-amber-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}>
                Outward: {lot.outward_status}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Customer: <strong className="text-slate-800">{lot.customer_name || 'N/A'}</strong> | Weaver: <strong className="text-slate-800">{lot.weaver_name || 'Not Assigned'}</strong>
          </p>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap sm:shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLotPrintModal(true)}
            className="text-xs font-semibold px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-300 transition inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            title="Print Inward Lot Card"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            <span>Print</span>
          </button>
          {/* Outward Fabric Action: directs safely to eligible child Quality Lot */}
          {isParent && childLots.length > 1 ? (
            <a
              href="#quality-inventory-lots"
              className="text-xs font-semibold px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition inline-flex items-center gap-1.5 shadow-xs"
              title="View child quality lots to outward"
            >
              <Truck className="w-3.5 h-3.5" />
              Outward Fabric (Select Quality Lot ↓)
            </a>
          ) : (
            <Link
              href={`/outward/import?lot=${encodeURIComponent(childLots[0]?.lot_number || childLots[0]?.lot_id || '')}&lotId=${encodeURIComponent(childLots[0]?.id || '')}`}
              className="text-xs font-semibold px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition inline-flex items-center gap-1.5 shadow-xs"
              title={`Record outward transaction for quality lot ${childLots[0]?.lot_id || ''}`}
            >
              <Truck className="w-3.5 h-3.5" />
              Outward Fabric
            </Link>
          )}
          <Link href={backHref} className="text-sm text-slate-600 hover:text-slate-900 font-medium px-3 py-1.5 rounded border border-slate-200 hover:bg-slate-50 transition">
            {backLabel}
          </Link>
        </div>
      </div>

      {/* Main Stock Arrival Summary Banner */}
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 sm:gap-6">
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400 block">Stream Type</span>
            <p className="text-sm font-semibold text-slate-900 mt-1">
              <span className={`px-2 py-0.5 rounded text-xs font-bold ${lot.inward_type === 'MATERIAL_TRANSFER' ? 'bg-purple-100 text-purple-800' : 'bg-amber-100 text-amber-800'}`}>
                {lot.inward_type === 'MATERIAL_TRANSFER' ? 'Material Transfer' : 'Sample Fabric'}
              </span>
            </p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400 block">Challan / Ref</span>
            <p className="text-sm font-mono font-semibold text-slate-900 mt-1">{lot.challan_number || lot.voucher_number || 'N/A'}</p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400 block">Total KGs</span>
            <p className="text-lg font-bold text-slate-900 font-mono mt-1">
              {lot.received_kg ? `${parseFloat(lot.received_kg).toLocaleString(undefined, { minimumFractionDigits: 3 })} kg` : 'N/A'}
            </p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400 block">Total Takas</span>
            <p className="text-lg font-bold text-blue-900 font-mono mt-1">
              {lot.received_takas ? `${lot.received_takas} Takas` : (lot.total_rolls_received ? `${lot.total_rolls_received} Takas` : 'N/A')}
            </p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400 block">Received Meters</span>
            <p className="text-sm font-bold text-slate-700 font-mono mt-1">
              {lot.total_received_meters ? `${parseFloat(lot.total_received_meters).toLocaleString(undefined, { minimumFractionDigits: 3 })} m` : 'Not Specified'}
            </p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400 block">Remaining Meters</span>
            <p className="text-sm font-bold text-emerald-700 font-mono mt-1">
              {lot.remaining_meters ? `${parseFloat(lot.remaining_meters).toLocaleString(undefined, { minimumFractionDigits: 3 })} m` : (lot.total_received_meters ? `${parseFloat(lot.total_received_meters).toLocaleString(undefined, { minimumFractionDigits: 3 })} m` : 'Not Specified')}
            </p>
          </div>
        </div>

        {/* Remarks Section */}
        <div className="pt-4 border-t border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-slate-500" />
              <span className="text-xs uppercase font-semibold text-slate-500 tracking-wider">Remarks</span>
            </div>
            {!isEditingRemarks && (
              <button
                type="button"
                onClick={handleStartEditRemarks}
                className="text-xs text-blue-600 hover:text-blue-800 font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                {lot.remarks ? 'Edit Remarks' : '+ Add Remarks'}
              </button>
            )}
          </div>

          {isEditingRemarks ? (
            <div className="space-y-3">
              {remarksError && (
                <div className="p-2 text-xs bg-red-50 text-red-700 rounded border border-red-200">
                  {remarksError}
                </div>
              )}
              <textarea
                rows={3}
                value={remarksValue}
                onChange={(e) => setRemarksValue(e.target.value)}
                placeholder="Enter any relevant notes, production/processing details, or instructions..."
                className="w-full border border-slate-300 rounded-lg p-3 text-sm text-slate-900 bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingRemarks}
                  onClick={handleSaveRemarks}
                  className="px-3 py-1.5 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <Check className="w-3.5 h-3.5" />
                  {savingRemarks ? 'Saving...' : 'Save Remarks'}
                </button>
                <button
                  type="button"
                  disabled={savingRemarks}
                  onClick={() => setIsEditingRemarks(false)}
                  className="px-3 py-1.5 bg-slate-100 text-slate-700 rounded-md text-xs font-semibold hover:bg-slate-200 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel
                </button>
              </div>
            </div>
          ) : lot.remarks ? (
            <p className="text-sm text-slate-800 whitespace-pre-wrap bg-slate-50 p-3 rounded-lg border border-slate-200 font-sans">
              {lot.remarks}
            </p>
          ) : (
            <p className="text-sm text-slate-400 italic">
              No remarks recorded for this {isSampleContext ? 'sample' : 'lot'}.
            </p>
          )}
        </div>
      </div>

      {/* Quality Inventory Lots Section */}
      <div id="quality-inventory-lots" className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Quality Inventory Lots ({childLots.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Physical takas and meter balance tracking per Quality Lot.
          </span>
        </div>

        {/* Render each Child Quality Lot */}
        <div className="space-y-6">
          {childLots.map((child: any) => {
            const childTotalMeters = child.total_received_meters ? parseFloat(child.total_received_meters) : null;
            const childRemMeters = child.remaining_meters ? parseFloat(child.remaining_meters) : childTotalMeters;
            const totalRolls = child.total_rolls_received ?? child.received_takas ?? (child.pieces?.length || 0);
            const availableRolls = child.available_for_allocation ?? child.available_rolls ?? totalRolls;
            const allocatedRolls = child.allocated_rolls ?? (totalRolls - availableRolls);
            const isExpanded = expandedChildren[child.id] !== false;

            return (
              <div key={child.id} className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
                {/* Child Quality Lot Header Card */}
                <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      onClick={() => toggleChildExpansion(child.id)}
                      className="p-1 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-200 transition cursor-pointer"
                      title={isExpanded ? 'Collapse section' : 'Expand section'}
                    >
                      {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                    </button>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`font-mono text-sm font-bold px-2 py-0.5 rounded border ${isSampleContext ? 'text-amber-800 bg-amber-50 border-amber-200' : 'text-blue-800 bg-blue-50 border-blue-200'}`}>
                          {child.lot_id}
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          {child.quality_name || 'Fabric Quality'}
                        </span>
                        {child.quality_code && (
                          <span className="text-xs font-mono text-slate-500">({child.quality_code})</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                        {child.color_name && (
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium text-[11px]">
                            Color: {child.color_name}
                          </span>
                        )}
                        {child.glm && (
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-mono text-[11px]">
                            GLM: {parseFloat(child.glm).toFixed(2)}
                          </span>
                        )}
                        {child.received_kg && (
                          <span>Weight: <strong className="text-slate-900 font-mono">{parseFloat(child.received_kg).toFixed(3)} kg</strong></span>
                        )}
                        {child.received_takas && (
                          <span>Takas: <strong className="text-blue-900 font-bold">{child.received_takas}</strong></span>
                        )}
                        {childTotalMeters !== null && (
                          <span>Received: <strong className="text-slate-900 font-mono">{childTotalMeters.toFixed(3)} m</strong></span>
                        )}
                        {childRemMeters !== null && (
                          <span>Remaining: <strong className="text-emerald-700 font-mono font-bold">{childRemMeters.toFixed(3)} m</strong></span>
                        )}
                        {child.challan_number && <span className="font-mono text-slate-600">| Challan: {child.challan_number}</span>}
                        {child.lot_number && <span className="font-mono text-slate-600">| Lot: {child.lot_number}</span>}
                        {child.description && <span className="text-slate-500 italic max-w-xs truncate" title={child.description}>| Note: {child.description}</span>}
                        {child.remarks && child.remarks !== lot.remarks && (
                          <span className="text-slate-700 max-w-xs truncate font-medium" title={child.remarks}>| Remarks: {child.remarks}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Whole Roll Status Badge and Outward Action */}
                  <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
                    <Link
                      href={`/outward/import?lot=${encodeURIComponent(child.lot_number || child.lot_id)}&lotId=${encodeURIComponent(child.id || '')}`}
                      className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition shadow-2xs"
                      title={`Record outward transaction for quality lot ${child.lot_id}`}
                    >
                      <Truck className="w-3.5 h-3.5" />
                      Record Outward
                    </Link>
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                        availableRolls > 0
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-slate-100 text-slate-700 border-slate-300'
                      }`}
                    >
                      {availableRolls > 0 ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{totalRolls} Total Takas ({availableRolls} Available)</span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3.5 h-3.5 text-slate-500" />
                          <span>{totalRolls} Total Takas (Fully Allocated)</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {/* Expanded Details: Physical Takas & Meters Balance Summary */}
                {isExpanded && (
                  <div className="p-4 sm:p-6 bg-white">
                    <div className="border border-slate-200 rounded-xl p-3 sm:p-5 bg-slate-50/50 space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                        <div className="flex items-center gap-2">
                          <Package className="w-5 h-5 text-blue-600" />
                          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                            Physical Takas &amp; Meter Balance
                          </h3>
                        </div>
                        <span className="text-xs text-slate-500">
                          {child.quality_name || 'Fabric Quality'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {/* Total Takas Received */}
                        <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-2xs">
                          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
                            Total Takas Received
                          </span>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-3xl font-bold font-mono text-slate-900">
                              {totalRolls}
                            </span>
                            <span className="text-xs text-slate-500 font-medium">Takas</span>
                          </div>
                        </div>

                        {/* Available for Allocation */}
                        <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-2xs">
                          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
                            Available for Allocation
                          </span>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className={`text-3xl font-bold font-mono ${availableRolls > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                              {availableRolls}
                            </span>
                            <span className="text-xs text-slate-500 font-medium">
                              {availableRolls === totalRolls ? 'All available' : `${allocatedRolls} allocated to programs`}
                            </span>
                          </div>
                        </div>

                        {/* Total Received Meters */}
                        <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-2xs">
                          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
                            Total Received Meters
                          </span>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-2xl font-bold font-mono text-slate-900">
                              {childTotalMeters !== null ? `${childTotalMeters.toLocaleString(undefined, { minimumFractionDigits: 1 })}` : 'N/A'}
                            </span>
                            <span className="text-xs text-slate-500 font-medium">meters</span>
                          </div>
                        </div>

                        {/* Remaining Meters */}
                        <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-2xs">
                          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
                            Remaining Meters
                          </span>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className={`text-2xl font-bold font-mono ${childRemMeters && childRemMeters > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                              {childRemMeters !== null ? `${childRemMeters.toLocaleString(undefined, { minimumFractionDigits: 1 })}` : 'N/A'}
                            </span>
                            <span className="text-xs text-slate-500 font-medium">meters available</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Lot Outward Transactions History */}
                    <LotOutwardHistory lotId={child.id} lotIdentifier={child.lot_number || child.lot_id} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Reusable Inward Lot Print Modal */}
      <PrintDocumentModal
        isOpen={showLotPrintModal}
        onClose={() => setShowLotPrintModal(false)}
        title="Inward Lot Print Preview"
        documentNumber={lot.lot_number || lot.lot_id}
      >
        <InwardLotPrintDocument
          lot={lot}
          childLots={childLots}
        />
      </PrintDocumentModal>
    </div>
  );
}

function LotOutwardHistory({ lotId, lotIdentifier }: { lotId: string; lotIdentifier?: string }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showOutwardPrintModal, setShowOutwardPrintModal] = useState(false);
  const [selectedTx, setSelectedTx] = useState<any | null>(null);

  useEffect(() => {
    if (!lotId) return;
    setLoading(true);
    api.get(`/outward/lot-transactions/${lotId}`)
      .then((res) => {
        setData(res.data);
        setError('');
      })
      .catch((err) => {
        setError(err.response?.data?.message || 'Failed to load outward history');
      })
      .finally(() => setLoading(false));
  }, [lotId]);

  if (loading) {
    return <div className="mt-4 p-4 text-xs text-slate-400 border border-slate-200 rounded-xl bg-slate-50/50">Loading outward transactions...</div>;
  }

  if (error) {
    return <div className="mt-4 p-3 text-xs text-red-600 bg-red-50 rounded-xl border border-red-200">{error}</div>;
  }

  const transactions = data?.transactions || [];
  const summary = data?.summary;

  return (
    <div className="mt-4 border border-slate-200 rounded-xl p-5 bg-white space-y-4 shadow-2xs">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <Truck className="w-5 h-5 text-indigo-600" />
          <h4 className="text-sm font-bold uppercase tracking-wider text-slate-900">
            Outward Transactions History ({transactions.length})
          </h4>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {summary && (
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
              summary.outward_status === 'FULLY_OUTWARDED'
                ? 'bg-purple-100 text-purple-800 border-purple-200'
                : summary.outward_status === 'PARTIALLY_OUTWARDED'
                ? 'bg-amber-100 text-amber-800 border-amber-200'
                : 'bg-emerald-100 text-emerald-800 border-emerald-200'
            }`}>
              {summary.outward_status}
            </span>
          )}
          {lotIdentifier && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedTx(null);
                  setShowOutwardPrintModal(true);
                }}
                className="px-2.5 py-1 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-300 transition inline-flex items-center gap-1 cursor-pointer"
                title="Print Outward Transactions Summary"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={() => generateOutwardExcelTemplate(lotIdentifier)}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-300 transition inline-flex items-center gap-1 cursor-pointer"
                title="Download Excel outward template pre-filled with this lot"
              >
                <Download className="w-3.5 h-3.5" />
                Template
              </button>
              <Link
                href={`/outward/import?lot=${encodeURIComponent(lotIdentifier)}&lotId=${encodeURIComponent(lotId)}`}
                className="px-2.5 py-1 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition inline-flex items-center gap-1 shadow-2xs"
                title="Record outward transactions for this lot"
              >
                <Truck className="w-3.5 h-3.5" />
                Record Outward
              </Link>
            </div>
          )}
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
          <div>
            <span className="text-slate-500 uppercase font-semibold block text-[10px]">Received Takas / Meters</span>
            <span className="font-bold font-mono text-slate-800">{summary.received_takas} takas / {summary.received_meters} m</span>
          </div>
          <div>
            <span className="text-slate-500 uppercase font-semibold block text-[10px]">Outwarded Takas</span>
            <span className="font-bold font-mono text-indigo-700">{summary.outward_takas} takas</span>
          </div>
          <div>
            <span className="text-slate-500 uppercase font-semibold block text-[10px]">Outwarded Meters</span>
            <span className="font-bold font-mono text-indigo-700">{summary.outward_meters} m</span>
          </div>
          <div>
            <span className="text-slate-500 uppercase font-semibold block text-[10px]">Remaining Balance</span>
            <span className="font-bold font-mono text-emerald-700">{summary.remaining_takas} takas / {summary.remaining_meters} m</span>
          </div>
        </div>
      )}

      {transactions.length === 0 ? (
        <p className="text-xs text-slate-400 italic py-2">
          No outward transactions recorded for this lot yet.
        </p>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="px-3 py-2 text-left">#</th>
                <th className="px-3 py-2 text-left">Outward Date</th>
                <th className="px-3 py-2 text-right">Takas</th>
                <th className="px-3 py-2 text-right">Meters</th>
                <th className="px-3 py-2 text-left">Challan</th>
                <th className="px-3 py-2 text-left">Remarks</th>
                <th className="px-3 py-2 text-left">Recorded At</th>
                <th className="px-3 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {transactions.map((tx: any, idx: number) => (
                <tr key={tx.id} className="hover:bg-slate-50 text-slate-800">
                  <td className="px-3 py-2 font-mono text-slate-400">{idx + 1}</td>
                  <td className="px-3 py-2 font-mono font-medium">
                    {tx.outward_date ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(tx.outward_date)) : '-'}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-bold text-indigo-900">{tx.outward_takas}</td>
                  <td className="px-3 py-2 text-right font-mono font-bold text-indigo-900">{parseFloat(tx.outward_meters).toFixed(3)} m</td>
                  <td className="px-3 py-2 font-mono text-slate-600">{tx.challan_number || '—'}</td>
                  <td className="px-3 py-2 text-slate-600 max-w-xs truncate" title={tx.remarks}>{tx.remarks || '—'}</td>
                  <td className="px-3 py-2 text-slate-400 font-mono text-[11px]">
                    {new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(tx.created_at))}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTx(tx);
                        setShowOutwardPrintModal(true);
                      }}
                      className="px-2 py-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded border border-indigo-200 inline-flex items-center gap-1 cursor-pointer transition shadow-2xs"
                      title="Print Outward Delivery Note for this transaction"
                    >
                      <Printer className="w-3 h-3" />
                      <span>Print</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Reusable Outward Print Modal */}
      <PrintDocumentModal
        isOpen={showOutwardPrintModal}
        onClose={() => setShowOutwardPrintModal(false)}
        title={selectedTx ? 'Outward Delivery Note Print Preview' : 'Outward Transactions History Print Preview'}
        documentNumber={
          selectedTx
            ? (selectedTx.challan_number ? `CHALLAN-${selectedTx.challan_number}` : `LOT-${lotIdentifier}`)
            : `LOT-${lotIdentifier}`
        }
      >
        <OutwardPrintDocument
          lot={data?.lot || { lot_id: lotIdentifier, lot_number: lotIdentifier }}
          transaction={selectedTx}
          transactions={transactions}
          summary={summary}
        />
      </PrintDocumentModal>
    </div>
  );
}

