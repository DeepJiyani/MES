/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/AuthContext';

export default function PayrollDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const { user } = useAuth();

  const [payroll, setPayroll] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchPayroll = async () => {
    try {
      const res = await api.get(`/payroll/${id}`);
      setPayroll(res.data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load payroll details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayroll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const updateStatus = async (newStatus: string) => {
    if (!confirm(`Are you sure you want to mark this payroll as ${newStatus}?`)) return;
    setActionLoading(true);
    setError('');
    
    try {
      await api.patch(`/payroll/${id}/status`, { status: newStatus });
      alert(`Status updated to ${newStatus}`);
      fetchPayroll();
    } catch (err: any) {
      setError(err.response?.data?.message || `Failed to update status to ${newStatus}`);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <div className="p-8 text-slate-500 text-center">Loading payroll...</div>;
  if (!payroll) return <div className="p-8 text-red-500 text-center">{error}</div>;

  const isDraft = payroll.status === 'DRAFT';
  const isFinal = payroll.status === 'FINAL';
  const isPaid = payroll.status === 'PAID';

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-slate-900">Payroll Details</h1>
        <Link href="/payroll" className="text-blue-600 hover:underline font-medium">Back to Payroll</Link>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded">
          {error}
        </div>
      )}

      <div className="bg-white p-6 rounded shadow border border-slate-200">
        <div className="flex justify-between items-start border-b border-slate-100 pb-4 mb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-800">{payroll.employee?.full_name}</h2>
            <div className="text-sm font-mono text-slate-500">{payroll.employee?.employee_code}</div>
          </div>
          <div className="text-right">
            <div className="text-sm text-slate-500 uppercase tracking-wider font-semibold">Month</div>
            <div className="text-lg font-bold text-blue-700">
              {payroll.payroll_month ? new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(new Date(payroll.payroll_month)) : '-'}
            </div>
            <div className="mt-2">
              <span className={`px-3 py-1 text-xs rounded-full font-bold uppercase
                ${isPaid ? 'bg-green-100 text-green-800' : 
                  isFinal ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-800'}`}>
                {payroll.status}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 mb-8">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase">Base Salary</label>
            <div className="text-lg font-medium text-slate-800">
              ₹{Number(payroll.base_salary).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase">Working Days</label>
            <div className="text-lg font-medium text-slate-800">{payroll.working_days}</div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase">Attended Days</label>
            <div className="text-lg font-medium text-slate-800">{payroll.attended_days}</div>
          </div>
        </div>

        <div className="bg-slate-50 p-4 rounded border border-slate-200">
          <div className="space-y-3">
            <div className="flex justify-between items-center text-slate-700">
              <span className="font-medium">Gross Salary (Prorated)</span>
              <span className="font-semibold">₹{Number(payroll.gross_salary).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
            </div>
            <div className="flex justify-between items-center text-red-600">
              <span className="font-medium">Deductions</span>
              <span className="font-semibold">- ₹{Number(payroll.deductions).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
            </div>
            <div className="border-t border-slate-300 pt-3 flex justify-between items-center text-green-700 text-xl">
              <span className="font-bold">Net Salary</span>
              <span className="font-bold">₹{Number(payroll.net_salary).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-8 border-t border-slate-100 pt-6 flex gap-4">
          {isDraft && (
            <button
              onClick={() => updateStatus('FINAL')}
              disabled={actionLoading}
              className="px-6 py-2 bg-blue-600 text-white font-medium rounded hover:bg-blue-700 disabled:opacity-50 transition"
            >
              Approve & Mark as FINAL
            </button>
          )}

          {isFinal && user?.role === 'MILL_MASTER' && (
            <button
              onClick={() => updateStatus('PAID')}
              disabled={actionLoading}
              className="px-6 py-2 bg-green-600 text-white font-medium rounded hover:bg-green-700 disabled:opacity-50 transition"
            >
              Disburse & Mark as PAID
            </button>
          )}

          {isFinal && user?.role !== 'MILL_MASTER' && (
            <div className="text-sm text-slate-500 italic flex items-center">
              Only the Mill Master can disburse payments and mark as PAID.
            </div>
          )}

          {isPaid && (
            <div className="text-sm text-green-700 font-semibold bg-green-50 px-4 py-2 rounded flex items-center border border-green-200">
              This payroll has been fully processed and paid.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
