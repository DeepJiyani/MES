/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';

export default function OutwardDetailPage() {
  const params = useParams();
  const id = params.id as string;

  const [bill, setBill] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchBill();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const fetchBill = async () => {
    try {
      const res = await api.get(`/outward/${id}`);
      setBill(res.data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load bill details');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="p-8 text-slate-500 text-center">Loading bill...</div>;
  if (!bill) return <div className="p-8 text-red-500 text-center">{error}</div>;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-slate-900">Outward Bill Details</h1>
        <Link href="/outward" className="text-blue-600 hover:underline font-medium">Back to Dispatch List</Link>
      </div>

      <div className="bg-slate-50 border border-blue-200 text-blue-800 p-4 rounded text-sm font-medium flex items-center">
        <svg className="w-5 h-5 mr-2 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
        This is an immutable committed outward bill. Modifications or partial dispatches are not permitted.
      </div>

      <div className="bg-white p-6 rounded shadow border border-slate-200">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 border-b border-slate-100 pb-6 mb-6">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase">Bill ID</label>
            <div className="text-lg font-mono font-bold text-slate-800">{bill.outward_bill_id}</div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase">Dispatch Date</label>
            <div className="text-lg font-medium text-slate-800">
              {bill.dispatch_date ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(bill.dispatch_date)) : '-'}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase">Billing Unit</label>
            <div className="text-lg font-medium text-slate-800">{bill.billing_unit}</div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase">Configured Margin</label>
            <div className="text-lg font-medium text-slate-800">{bill.configured_margin_percent}%</div>
          </div>
        </div>

        <div className="mb-6">
          <h2 className="text-lg font-bold text-slate-800 mb-3">Dispatched Programs ({bill.items?.length || 0})</h2>
          <div className="overflow-x-auto border border-slate-200 rounded">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-semibold text-slate-700 uppercase">Program ID</th>
                  <th className="px-4 py-2 text-right text-xs font-semibold text-slate-700 uppercase">Qty (Meters)</th>
                  <th className="px-4 py-2 text-right text-xs font-semibold text-slate-700 uppercase">Qty (KG)</th>
                  <th className="px-4 py-2 text-right text-xs font-semibold text-slate-700 uppercase">Rate (₹)</th>
                  <th className="px-4 py-2 text-right text-xs font-semibold text-slate-700 uppercase">Amount (₹)</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {bill.items?.map((item: any) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3 text-sm font-mono text-blue-600">{item.program_id}</td>
                    <td className="px-4 py-3 text-sm text-right text-slate-800">
                      {Number(item.quantity_meters).toLocaleString(undefined, {minimumFractionDigits: 3, maximumFractionDigits: 3})}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-slate-800">
                      {Number(item.quantity_kg).toLocaleString(undefined, {minimumFractionDigits: 3, maximumFractionDigits: 3})}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-slate-800">
                      {Number(item.rate).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                    </td>
                    <td className="px-4 py-3 text-sm text-right font-medium text-slate-900">
                      {Number(item.amount).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-slate-50 p-4 rounded border border-slate-200 ml-auto max-w-sm">
          <div className="space-y-2">
            <div className="flex justify-between items-center text-slate-700">
              <span className="font-medium">Total Job Work Amount</span>
              <span className="font-semibold">₹{Number(bill.total_job_work_amount).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
            </div>
            <div className="flex justify-between items-center text-slate-700">
              <span className="font-medium">Margin Amount</span>
              <span className="font-semibold">₹{Number(bill.calculated_margin_amount).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
            </div>
            <div className="border-t border-slate-300 pt-2 flex justify-between items-center text-slate-900 text-lg">
              <span className="font-bold">Total Dispatched Meters</span>
              <span className="font-bold">{Number(bill.dispatched_meters).toLocaleString(undefined, {minimumFractionDigits: 3, maximumFractionDigits: 3})}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
