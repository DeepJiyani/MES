/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, useCallback } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { CheckCircle2, AlertCircle, Layers, Package, ChevronDown, ChevronUp } from 'lucide-react';

interface InwardDetailViewProps {
  id: string;
  expectedType: 'MATERIAL' | 'SAMPLE';
}

export function InwardDetailView({ id, expectedType }: InwardDetailViewProps) {
  const [lot, setLot] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedChildren, setExpandedChildren] = useState<Record<string, boolean>>({});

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
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Breadcrumb & Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span className={`px-2.5 py-1 rounded font-mono font-bold text-sm ${isSampleContext ? 'bg-amber-100 text-amber-900 border border-amber-200' : 'bg-blue-100 text-blue-900 border border-blue-200'}`}>
              {isSampleContext ? 'INWARD SAMPLE' : 'INWARD LOT'}
            </span>
            <h1 className="text-2xl font-bold text-slate-900 font-mono">
              {isSampleContext ? (lot.sample_id || lot.lot_id) : lot.lot_id}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
              {lot.status}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Customer: <strong className="text-slate-800">{lot.customer_name || 'N/A'}</strong> | Weaver: <strong className="text-slate-800">{lot.weaver_name || 'Not Assigned'}</strong>
          </p>
        </div>
        <Link href={backHref} className="text-sm text-slate-600 hover:text-slate-900 font-medium px-3 py-1.5 rounded border border-slate-200 hover:bg-slate-50 transition">
          {backLabel}
        </Link>
      </div>

      {/* Main Stock Arrival Summary Banner */}
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-6">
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
            <span className="text-xs uppercase font-semibold text-slate-400 block">Total Takas (Rolls)</span>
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
      </div>

      {/* Quality Inventory Lots Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Quality Inventory Lots ({childLots.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Physical whole rolls and meter balance tracking per Quality Lot.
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
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={() => toggleChildExpansion(child.id)}
                      className="p-1 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-200 transition cursor-pointer"
                      title={isExpanded ? 'Collapse section' : 'Expand section'}
                    >
                      {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                    </button>

                    <div>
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
                      </div>
                    </div>
                  </div>

                  {/* Whole Roll Status Badge */}
                  <div className="flex items-center gap-2">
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
                          <span>{totalRolls} Total Rolls ({availableRolls} Available)</span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3.5 h-3.5 text-slate-500" />
                          <span>{totalRolls} Total Rolls (Fully Allocated)</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {/* Expanded Details: Whole Physical Rolls & Meters Balance Summary */}
                {isExpanded && (
                  <div className="p-6 bg-white">
                    <div className="border border-slate-200 rounded-xl p-5 bg-slate-50/50 space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                        <div className="flex items-center gap-2">
                          <Package className="w-5 h-5 text-blue-600" />
                          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                            Physical Rolls &amp; Meter Balance
                          </h3>
                        </div>
                        <span className="text-xs text-slate-500">
                          {child.quality_name || 'Fabric Quality'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {/* Total Rolls Received */}
                        <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-2xs">
                          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
                            Total Rolls Received
                          </span>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-3xl font-bold font-mono text-slate-900">
                              {totalRolls}
                            </span>
                            <span className="text-xs text-slate-500 font-medium">Rolls (Takas)</span>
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
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
