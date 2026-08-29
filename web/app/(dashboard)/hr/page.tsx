/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, useMemo } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { StatusFilter } from '@/components/ui/StatusFilter';

export default function HRPage() {
  const [data, setData] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchItems = () => {
    setLoading(true);
    api.get('/hr/employees')
      .then((res: any) => {
        setData(res.data);
        setError('');
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load employees');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const counts = useMemo(() => {
    const total = data.length;
    const active = data.filter((i) => i.status === 'ACTIVE').length;
    const inactive = data.filter((i) => i.status === 'INACTIVE').length;
    const terminated = data.filter((i) => i.status === 'TERMINATED').length;
    return { total, active, inactive, terminated };
  }, [data]);

  const filteredData = useMemo(() => {
    return data.filter((item: any) => {
      // Status Filter
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;

      // Search Query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const codeVal = (item.employee_code || '').toString().toLowerCase();
        const nameVal = (item.full_name || '').toString().toLowerCase();
        const emailVal = (item.email || '').toString().toLowerCase();
        const phoneVal = (item.phone || '').toString().toLowerCase();
        return codeVal.includes(query) || nameVal.includes(query) || emailVal.includes(query) || phoneVal.includes(query);
      }
      return true;
    });
  }, [data, statusFilter, searchQuery]);

  return (
    <div className="p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Employees (HR)</h1>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <StatusFilter
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: 'All', value: 'ALL', count: counts.total },
              { label: 'Active', value: 'ACTIVE', count: counts.active },
              { label: 'Inactive', value: 'INACTIVE', count: counts.inactive },
              { label: 'Terminated', value: 'TERMINATED', count: counts.terminated },
            ]}
          />
          <input
            type="text"
            placeholder="Search code, name, phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm w-full sm:w-64 focus:ring-blue-500 focus:border-blue-500 shadow-sm"
          />
          <Link href="/hr/new" className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium whitespace-nowrap shadow-sm">
            Add Employee
          </Link>
        </div>
      </div>

      {error && <div className="mb-4 p-4 bg-red-50 text-red-700 rounded border border-red-200">{error}</div>}

      {loading ? (
        <div className="p-8 text-center text-slate-500">Loading employees...</div>
      ) : filteredData.length === 0 ? (
        <div className="p-8 text-center bg-white rounded shadow text-slate-500 border border-slate-200">
          No employees found for the selected status/search.
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded shadow border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Code</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Name</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Contact</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Base Salary</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Joined</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {filteredData.map((item: any) => {
                const badgeStyle = 
                  item.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' :
                  item.status === 'INACTIVE' ? 'bg-slate-200 text-slate-700' :
                  'bg-red-100 text-red-800';

                return (
                  <tr key={item.id} className={item.status !== 'ACTIVE' ? 'bg-slate-50 text-slate-400' : 'text-slate-800'}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <span className="font-mono text-blue-700 font-bold">{item.employee_code}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">{item.full_name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      {item.phone && <div>{item.phone}</div>}
                      {item.email && <div className="text-slate-500">{item.email}</div>}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">₹{Number(item.monthly_base_salary).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">{item.joining_date ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(item.joining_date)) : '-'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <span className={`px-2.5 py-1 text-xs rounded-full font-semibold ${badgeStyle}`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <Link
                        href={`/hr/${item.id}`}
                        className="text-blue-600 hover:text-blue-900 font-semibold"
                      >
                        Edit
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
