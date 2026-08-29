/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';

export default function NewPayrollPage() {
  const router = useRouter();
  
  const currentMonthStr = new Date().toISOString().substring(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthStr);
  const [deductionsMapStr, setDeductionsMapStr] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    let deductionsMap = {};
    if (deductionsMapStr.trim()) {
      try {
        deductionsMap = JSON.parse(deductionsMapStr);
      } catch {
        setError('Deductions JSON is invalid.');
        setSubmitting(false);
        return;
      }
    }

    try {
      const payload = { 
        payroll_month: `${selectedMonth}-01`,
        deductions_map: Object.keys(deductionsMap).length > 0 ? deductionsMap : undefined
      };
      
      const res = await api.post('/payroll/calculate-all', payload);
      alert(`Successfully generated ${res.data.length} payroll records (DRAFT)`);
      router.push('/payroll');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setError(err.response.data?.message || 'Conflict: Payroll might already exist for some employees.');
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed. Please check inputs.'));
      } else {
        setError(err.response?.data?.message || 'Failed to generate payroll.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Generate Bulk Payroll</h1>
        <Link href="/payroll" className="text-blue-600 hover:underline font-medium">Back to Payroll</Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded">
          <p className="font-semibold text-red-800">Error:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded shadow border border-slate-200 space-y-4">
        
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Payroll Month *</label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
          <p className="text-xs text-slate-500 mt-1">This will calculate DRAFT payrolls for all active employees for this month.</p>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Custom Deductions (Optional JSON)</label>
          <textarea
            value={deductionsMapStr}
            onChange={(e) => setDeductionsMapStr(e.target.value)}
            placeholder='{"employee_id": 500, "another_id": 1000}'
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500 font-mono text-sm h-32"
          />
          <p className="text-xs text-slate-500 mt-1">Optional override mapping employee IDs to specific deduction amounts.</p>
        </div>

        <div className="pt-4 flex gap-4">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-blue-600 text-white font-medium rounded hover:bg-blue-700 w-full disabled:opacity-50 transition"
          >
            {submitting ? 'Generating...' : 'Calculate All Payrolls'}
          </button>
          <Link
            href="/payroll"
            className="px-4 py-2 bg-slate-100 text-slate-700 font-medium rounded hover:bg-slate-200 text-center w-full transition border border-slate-300"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
