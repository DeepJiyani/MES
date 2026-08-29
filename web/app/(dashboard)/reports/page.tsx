/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth/AuthContext';
import { BarChart3, TrendingUp, TrendingDown, Users, Package } from 'lucide-react';

export default function ReportsPage() {
  const { user } = useAuth();
  
  const currentMonthStr = new Date().toISOString().substring(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthStr);
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReport = () => {
    if (user?.role !== 'MILL_MASTER') {
      setError('Unauthorized: Only Mill Master can access financial reports.');
      setLoading(false);
      return;
    }

    setLoading(true);
    api.get('/reports/pnl', { params: { month: selectedMonth } })
      .then((res: any) => {
        setReport(res.data);
        setError('');
      })
      .catch((err: any) => {
        if (err.response?.status === 403) {
          setError('Unauthorized: Only Mill Master can access financial reports.');
        } else {
          setError(err.response?.data?.message || 'Failed to load report data');
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (user) {
      fetchReport();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMonth, user]);

  if (user && user.role !== 'MILL_MASTER') {
    return (
      <div className="p-8 max-w-5xl mx-auto text-center mt-20 bg-red-50 border border-red-200 text-red-700 rounded shadow">
        <h2 className="text-xl font-bold mb-2">Access Denied</h2>
        <p>You do not have permission to view Profit & Loss reports.</p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-blue-600" />
            Financial Reports (P&L)
          </h1>
          <p className="text-sm text-slate-500 mt-1">Monthly Profit & Loss Statement</p>
        </div>
        
        <div className="flex items-center gap-3">
          <label className="text-sm font-semibold text-slate-700">Select Month:</label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 focus:ring-blue-500 focus:border-blue-500 font-medium"
          />
        </div>
      </div>

      {error && <div className="p-4 bg-red-50 text-red-700 rounded border border-red-200">{error}</div>}

      {loading ? (
        <div className="py-12 text-center text-slate-500 flex flex-col items-center justify-center">
          <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
          Calculating financials for {selectedMonth}...
        </div>
      ) : report ? (
        <div className="space-y-6">
          
          {/* Main KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded shadow border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wide">Gross Earnings</h3>
                <TrendingUp className="w-5 h-5 text-green-500" />
              </div>
              <div className="text-3xl font-bold text-slate-900">
                ₹{Number(report.gross_earnings).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
              </div>
              <p className="text-xs text-slate-500 mt-2 font-medium bg-slate-50 inline-block p-1 rounded">
                From {report.bills_count} Outward Bills
              </p>
            </div>

            <div className="bg-white p-6 rounded shadow border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wide">HR Cost</h3>
                <TrendingDown className="w-5 h-5 text-red-500" />
              </div>
              <div className="text-3xl font-bold text-slate-900">
                ₹{Number(report.hr_cost).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
              </div>
              <p className="text-xs text-slate-500 mt-2 font-medium bg-slate-50 inline-block p-1 rounded">
                From {report.payrolls_count} Processed Payrolls
              </p>
            </div>

            <div className={`p-6 rounded shadow border flex flex-col justify-between ${report.net_profit >= 0 ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
              <div className="flex items-center justify-between mb-4">
                <h3 className={`text-sm font-bold uppercase tracking-wide ${report.net_profit >= 0 ? 'text-green-800' : 'text-red-800'}`}>
                  Net Operating Profit
                </h3>
                <BarChart3 className={`w-5 h-5 ${report.net_profit >= 0 ? 'text-green-600' : 'text-red-600'}`} />
              </div>
              <div className={`text-4xl font-extrabold ${report.net_profit >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                {report.net_profit < 0 ? '-' : ''}₹{Math.abs(Number(report.net_profit)).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
              </div>
              <p className={`text-xs mt-2 font-medium ${report.net_profit >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                {report.net_profit >= 0 ? 'Positive Revenue' : 'Operating Loss'}
              </p>
            </div>
          </div>

          {/* Breakdown Insights */}
          <div className="bg-white rounded shadow border border-slate-200 overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200">
              <h3 className="font-bold text-slate-800 flex items-center">
                Financial Breakdown for {new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(new Date(`${selectedMonth}-01`))}
              </h3>
            </div>
            
            <div className="divide-y divide-slate-100">
              <div className="p-6 flex items-center justify-between hover:bg-slate-50 transition">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded bg-blue-100 text-blue-700 flex items-center justify-center">
                    <Package className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900">Total Margin Revenue</h4>
                    <p className="text-sm text-slate-500">Aggregated calculated margins from committed outward dispatches</p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold text-slate-900">
                    + ₹{Number(report.gross_earnings).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                  </div>
                  <div className="text-xs font-semibold text-slate-400 uppercase">{report.bills_count} Records Found</div>
                </div>
              </div>

              <div className="p-6 flex items-center justify-between hover:bg-slate-50 transition">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded bg-red-100 text-red-700 flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900">Human Resources Expenses</h4>
                    <p className="text-sm text-slate-500">Aggregated net salaries from finalized & paid payroll records</p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold text-red-600">
                    - ₹{Number(report.hr_cost).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                  </div>
                  <div className="text-xs font-semibold text-slate-400 uppercase">{report.payrolls_count} Records Found</div>
                </div>
              </div>

              <div className="p-6 bg-slate-50 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-slate-900 text-lg uppercase tracking-wide">Calculated Net</h4>
                </div>
                <div className="text-right">
                  <div className={`text-2xl font-extrabold ${report.net_profit >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                    ₹{Number(report.net_profit).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {(report.bills_count === 0 && report.payrolls_count === 0) && (
            <div className="bg-blue-50 border border-blue-200 text-blue-800 p-4 rounded text-sm flex items-center">
              <svg className="w-5 h-5 mr-3 text-blue-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
              <span>There are no outward bills or finalized payrolls registered for this month. 
                (Note: DRAFT payrolls are strictly excluded from cost calculations).</span>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
