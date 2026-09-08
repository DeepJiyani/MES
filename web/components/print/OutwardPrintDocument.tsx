/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React from 'react';
import { PrintHeader } from './PrintHeader';
import { PrintFooter } from './PrintFooter';

export interface OutwardPrintDocumentProps {
  lot: any;
  transaction?: any; // single outward transaction if printing one row
  transactions?: any[]; // list of outward transactions if printing history
  summary?: any; // outward summary
}

export function OutwardPrintDocument({
  lot,
  transaction,
  transactions,
  summary,
}: OutwardPrintDocumentProps) {
  if (!lot) return null;

  const isSingleTransaction = Boolean(transaction);

  const lotIdentifier = lot.lot_number || lot.lot_id || 'LOT';

  const customerName =
    lot.customer_name ||
    (lot.customer?.company_name ? `${lot.customer.company_name} (${lot.customer.customer_code || ''})` : '—');

  const weaverName =
    lot.weaver_name ||
    (lot.weaver?.weaver_name ? `${lot.weaver.weaver_name} (${lot.weaver.weaver_code || ''})` : '—');

  const qualityName =
    lot.quality_name ||
    (lot.quality?.quality_name ? `${lot.quality.quality_name} (${lot.quality.quality_code || ''})` : '—');

  const formatDate = (dateVal: string | Date | null | undefined) => {
    if (!dateVal) return '—';
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(dateVal));
  };

  const formatDateTime = (dateVal: string | Date | null | undefined) => {
    if (!dateVal) return '—';
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(dateVal));
  };

  return (
    <div className="flex flex-col justify-between min-h-[inherit]">
      <div>
        {/* Header */}
        <PrintHeader
          documentTitle={isSingleTransaction ? 'OUTWARD DELIVERY NOTE' : 'OUTWARD TRANSACTION REPORT'}
          documentNumber={
            isSingleTransaction
              ? (transaction.challan_number ? `CHALLAN-${transaction.challan_number}` : `LOT-${lotIdentifier}`)
              : `LOT-${lotIdentifier}`
          }
          status={summary?.outward_status || lot.outward_status || 'OUTWARDED'}
          statusBadgeClass="bg-purple-100 text-purple-900 border-purple-300"
          subtitle={`Lot-Level Finished Fabric Delivery — Reference Lot: ${lotIdentifier}`}
        />

        {/* Lot & Customer Context Card */}
        <div className="mb-3 p-2.5 border border-slate-300 rounded bg-slate-50/50 print-avoid-break">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Customer</span>
              <span className="font-bold text-slate-900 truncate block">{customerName}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Weaver</span>
              <span className="font-bold text-slate-900 truncate block">{weaverName}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Fabric Quality</span>
              <span className="font-bold text-slate-900 truncate block">{qualityName}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Lot Number</span>
              <span className="font-mono font-bold text-slate-900 truncate block">{lotIdentifier}</span>
            </div>
          </div>
        </div>

        {/* SINGLE OUTWARD TRANSACTION VOUCHER */}
        {isSingleTransaction && (
          <div className="space-y-3 mb-4">
            <div className="p-3 border-2 border-slate-800 rounded bg-white print-avoid-break space-y-3">
              <div className="border-b border-slate-200 pb-1.5 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Transaction Dispatch Details
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  Recorded: {formatDateTime(transaction.created_at)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div>
                  <span className="text-slate-500 uppercase font-semibold text-[9px] block">Outward Date</span>
                  <span className="font-bold text-slate-900 text-sm">
                    {formatDate(transaction.outward_date)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase font-semibold text-[9px] block">Delivery Challan #</span>
                  <span className="font-mono font-bold text-indigo-900 text-sm">
                    {transaction.challan_number || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase font-semibold text-[9px] block">Outward Takas</span>
                  <span className="font-mono font-bold text-slate-900 text-sm">
                    {transaction.outward_takas} Takas
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase font-semibold text-[9px] block">Outward Meters</span>
                  <span className="font-mono font-bold text-slate-900 text-sm">
                    {parseFloat(transaction.outward_meters).toFixed(3)} m
                  </span>
                </div>
              </div>

              {/* Lot Balances (Remaining after transaction) */}
              {summary && (
                <div className="pt-3 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 p-3 rounded font-mono">
                  <div>
                    <span className="text-slate-500 uppercase font-sans text-[10px] block">Total Received</span>
                    <span className="font-bold text-slate-800">
                      {summary.received_takas} takas / {summary.received_meters} m
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 uppercase font-sans text-[10px] block">Total Outwarded</span>
                    <span className="font-bold text-purple-900">
                      {summary.outward_takas} takas / {summary.outward_meters} m
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 uppercase font-sans text-[10px] block">Remaining Balance</span>
                    <span className="font-bold text-emerald-800">
                      {summary.remaining_takas} takas / {summary.remaining_meters} m
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 uppercase font-sans text-[10px] block">Lot Outward Status</span>
                    <span className="font-bold text-slate-800 font-sans">
                      {summary.outward_status}
                    </span>
                  </div>
                </div>
              )}

              {/* Remarks */}
              {transaction.remarks && (
                <div className="pt-2 text-xs">
                  <span className="font-bold text-slate-700 uppercase text-[10px] block">Remarks / Notes:</span>
                  <p className="italic text-slate-600 mt-0.5">{transaction.remarks}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* FULL LOT OUTWARD TRANSACTIONS HISTORY TABLE */}
        {!isSingleTransaction && (
          <div className="space-y-4 mb-6">
            {summary && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded border border-slate-300 text-xs font-mono mb-4 print-avoid-break">
                <div>
                  <span className="text-slate-500 uppercase font-sans text-[10px] block">Received Lot Total</span>
                  <span className="font-bold text-slate-800">
                    {summary.received_takas} takas / {summary.received_meters} m
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase font-sans text-[10px] block">Total Outwarded</span>
                  <span className="font-bold text-indigo-900">
                    {summary.outward_takas} takas / {summary.outward_meters} m
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase font-sans text-[10px] block">Remaining Balance</span>
                  <span className="font-bold text-emerald-800">
                    {summary.remaining_takas} takas / {summary.remaining_meters} m
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase font-sans text-[10px] block">Outward Status</span>
                  <span className="font-bold font-sans text-slate-800">
                    {summary.outward_status}
                  </span>
                </div>
              </div>
            )}

            <div className="border border-slate-300 rounded overflow-hidden print-avoid-break">
              <div className="bg-slate-100 border-b border-slate-300 px-3 py-2 flex items-center justify-between">
                <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">
                  Outward Transaction History ({(transactions || []).length} Records)
                </h3>
                <span className="text-[10px] font-mono text-slate-500">Lot Level Records</span>
              </div>

              {(!transactions || transactions.length === 0) ? (
                <div className="p-4 text-center text-xs text-slate-400 italic">
                  No outward transactions recorded for this lot yet.
                </div>
              ) : (
                <table className="min-w-full text-xs divide-y divide-slate-200">
                  <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase font-semibold">
                    <tr>
                      <th className="px-2.5 py-1.5 text-left w-8 font-mono">#</th>
                      <th className="px-2.5 py-1.5 text-left">Outward Date</th>
                      <th className="px-2.5 py-1.5 text-right">Takas</th>
                      <th className="px-2.5 py-1.5 text-right">Meters</th>
                      <th className="px-2.5 py-1.5 text-left">Challan #</th>
                      <th className="px-2.5 py-1.5 text-left">Remarks</th>
                      <th className="px-2.5 py-1.5 text-left">Recorded At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white font-mono">
                    {transactions.map((tx: any, idx: number) => (
                      <tr key={tx.id || idx}>
                        <td className="px-2.5 py-1.5 text-slate-400">{idx + 1}</td>
                        <td className="px-2.5 py-1.5 font-bold text-slate-900">
                          {formatDate(tx.outward_date)}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-bold text-indigo-950">
                          {tx.outward_takas}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-bold text-indigo-950">
                          {parseFloat(tx.outward_meters).toFixed(3)} m
                        </td>
                        <td className="px-2.5 py-1.5 text-slate-700">
                          {tx.challan_number || '—'}
                        </td>
                        <td className="px-2.5 py-1.5 text-slate-600 font-sans italic text-[11px]">
                          {tx.remarks || '—'}
                        </td>
                        <td className="px-2.5 py-1.5 text-slate-400 text-[10px]">
                          {formatDateTime(tx.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Signatures and Footer */}
      <PrintFooter
        signatories={['Gate Clerk / Dispatched By', 'Security Verification', 'Receiver / Customer Signatory']}
      />
    </div>
  );
}
