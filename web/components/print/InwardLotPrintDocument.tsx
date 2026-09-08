/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React from 'react';
import { PrintHeader } from './PrintHeader';
import { PrintFooter } from './PrintFooter';

export interface InwardLotPrintDocumentProps {
  lot: any;
  childLots?: any[];
  outwardSummary?: any;
}

export function InwardLotPrintDocument({
  lot,
  childLots: propChildLots,
  outwardSummary,
}: InwardLotPrintDocumentProps) {
  if (!lot) return null;

  const isParent = Boolean(lot.is_parent || (lot.children && lot.children.length > 0));
  const childLots = propChildLots || (lot.children && lot.children.length > 0 ? lot.children : [lot]);

  const formattedInwardDate = lot.inward_date
    ? new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date(lot.inward_date))
    : 'Not Recorded';

  const streamType =
    lot.inward_type === 'MATERIAL_TRANSFER' ? 'Material Transfer' : 'Sample Fabric';

  const statusBadgeClass =
    lot.status === 'AVAILABLE' || lot.status === 'ACTIVE'
      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
      : 'bg-slate-100 text-slate-800 border-slate-300';

  const receivedTakas =
    lot.received_takas !== null && lot.received_takas !== undefined
      ? `${lot.received_takas} Takas`
      : lot.total_rolls_received
      ? `${lot.total_rolls_received} Takas`
      : '—';

  const receivedKg = lot.received_kg
    ? `${parseFloat(lot.received_kg).toLocaleString(undefined, { minimumFractionDigits: 3 })} kg`
    : '—';

  const totalReceivedMeters = lot.total_received_meters
    ? `${parseFloat(lot.total_received_meters).toLocaleString(undefined, { minimumFractionDigits: 3 })} m`
    : '—';

  const remainingMeters = lot.remaining_meters
    ? `${parseFloat(lot.remaining_meters).toLocaleString(undefined, { minimumFractionDigits: 3 })} m`
    : lot.remaining_unassigned_meters
    ? `${parseFloat(lot.remaining_unassigned_meters).toLocaleString(undefined, { minimumFractionDigits: 3 })} m`
    : totalReceivedMeters;

  return (
    <div className="flex flex-col justify-between min-h-[inherit]">
      <div>
        {/* Header */}
        <PrintHeader
          documentTitle="FABRIC INWARD LOT CARD"
          documentNumber={lot.lot_number || lot.lot_id || 'LOT'}
          status={lot.status}
          statusBadgeClass={statusBadgeClass}
          subtitle={`Raw Grey Fabric Inward Record — Stream: ${streamType}`}
        />

        {/* Primary Inward Identification & Parties */}
        <div className="mb-3 p-2.5 border border-slate-300 rounded bg-slate-50/50 print-avoid-break">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Customer</span>
              <span className="font-bold text-slate-900 truncate block">
                {lot.customer_name || 'N/A'}
                {lot.customer_code ? ` (${lot.customer_code})` : ''}
              </span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Weaver</span>
              <span className="font-bold text-slate-900 truncate block">
                {lot.weaver_name || 'Not Assigned'}
                {lot.weaver_code ? ` (${lot.weaver_code})` : ''}
              </span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Challan Number</span>
              <span className="font-mono font-bold text-slate-900">
                {lot.challan_number || 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Inward Date</span>
              <span className="font-semibold text-slate-800">{formattedInwardDate}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs pt-2 mt-2 border-t border-slate-200">
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Received Weight</span>
              <span className="font-mono font-bold text-slate-900">{receivedKg}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Received Takas</span>
              <span className="font-mono font-bold text-slate-900">{receivedTakas}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Received Length</span>
              <span className="font-mono font-bold text-slate-900">{totalReceivedMeters}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Remaining Balance</span>
              <span className="font-mono font-bold text-emerald-800">{remainingMeters}</span>
            </div>
          </div>

          {lot.outward_status && (
            <div className="mt-2 pt-1.5 border-t border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-500 uppercase font-semibold text-[9px]">
                Outward Status
              </span>
              <span className="font-bold font-mono text-slate-800">
                {lot.outward_status}
              </span>
            </div>
          )}
        </div>

        {/* Quality / Child Lots Breakdown (if parent with multiple qualities or children) */}
        {isParent && childLots.length > 0 && (
          <div className="mb-5 print-avoid-break">
            <div className="border-b border-slate-300 pb-1.5 mb-2 flex items-center justify-between">
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">
                Quality Inventory Breakdown ({childLots.length} Quality Lots)
              </h3>
              <span className="text-[10px] text-slate-500 font-mono">Lot Allocation Details</span>
            </div>

            <table className="min-w-full text-xs border border-slate-300 divide-y divide-slate-200">
              <thead className="bg-slate-100 text-slate-700 text-[10px] uppercase font-semibold">
                <tr>
                  <th className="px-2.5 py-1.5 text-left w-8">#</th>
                  <th className="px-2.5 py-1.5 text-left">Quality Lot Number</th>
                  <th className="px-2.5 py-1.5 text-left">Fabric Quality</th>
                  <th className="px-2.5 py-1.5 text-right">Received Takas</th>
                  <th className="px-2.5 py-1.5 text-right">Received Meters</th>
                  <th className="px-2.5 py-1.5 text-right">Remaining Meters</th>
                  <th className="px-2.5 py-1.5 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white font-mono">
                {childLots.map((child: any, idx: number) => {
                  const cTakas = child.received_takas ?? child.total_rolls_received ?? '—';
                  const cMeters = child.total_received_meters
                    ? `${parseFloat(child.total_received_meters).toFixed(3)} m`
                    : '—';
                  const cRem = child.remaining_meters
                    ? `${parseFloat(child.remaining_meters).toFixed(3)} m`
                    : cMeters;
                  return (
                    <tr key={child.id || idx}>
                      <td className="px-2.5 py-1.5 text-slate-400">{idx + 1}</td>
                      <td className="px-2.5 py-1.5 font-bold text-slate-900">
                        {child.lot_number || child.lot_id}
                      </td>
                      <td className="px-2.5 py-1.5 font-sans font-medium text-slate-800">
                        {child.quality_name || lot.quality_name || 'Assigned Quality'}
                        {child.quality_code ? ` (${child.quality_code})` : ''}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-bold text-slate-800">{cTakas}</td>
                      <td className="px-2.5 py-1.5 text-right font-bold text-slate-800">{cMeters}</td>
                      <td className="px-2.5 py-1.5 text-right font-bold text-emerald-800">{cRem}</td>
                      <td className="px-2.5 py-1.5 text-slate-700 font-sans text-[11px]">
                        {child.status || 'AVAILABLE'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Outward Summary (where applicable) */}
        {outwardSummary && (
          <div className="mb-5 p-3.5 bg-slate-50 border border-slate-300 rounded text-xs print-avoid-break">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-800 mb-2">
              Outward Dispatch Summary
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div>
                <span className="text-slate-500 uppercase text-[10px] block font-sans">Received</span>
                <span className="font-bold text-slate-800">
                  {outwardSummary.received_takas} takas / {outwardSummary.received_meters} m
                </span>
              </div>
              <div>
                <span className="text-slate-500 uppercase text-[10px] block font-sans">Outwarded</span>
                <span className="font-bold text-indigo-900">
                  {outwardSummary.outward_takas} takas / {outwardSummary.outward_meters} m
                </span>
              </div>
              <div>
                <span className="text-slate-500 uppercase text-[10px] block font-sans">Remaining Balance</span>
                <span className="font-bold text-emerald-800">
                  {outwardSummary.remaining_takas} takas / {outwardSummary.remaining_meters} m
                </span>
              </div>
              <div>
                <span className="text-slate-500 uppercase text-[10px] block font-sans">Outward Status</span>
                <span className="font-bold text-slate-800 font-sans">
                  {outwardSummary.outward_status}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Remarks Section */}
        {lot.remarks && (
          <div className="mb-5 p-3 bg-white border border-slate-300 rounded text-xs text-slate-700 print-avoid-break">
            <strong className="block text-slate-800 uppercase text-[10px] font-bold mb-1">
              Lot Remarks:
            </strong>
            <p className="italic">{lot.remarks}</p>
          </div>
        )}
      </div>

      {/* Signatures and Footer */}
      <PrintFooter
        signatories={['Gate Clerk / Received By', 'Warehouse In-Charge', 'Mill Master Signatory']}
      />
    </div>
  );
}
