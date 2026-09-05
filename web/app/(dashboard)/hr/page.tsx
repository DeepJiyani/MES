/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { StatusFilter } from '@/components/ui/StatusFilter';
import { Pagination } from '@/components/ui/Pagination';

export default function HRPage() {
  const [data, setData] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Reset page to 1 on search or filter change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter]);

  const fetchItems = () => {
    setLoading(true);
    api.get('/hr/employees', {
      params: {
        page,
        pageSize,
        search: debouncedSearch.trim() || undefined,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
      },
    })
      .then((res: any) => {
        if (res.data && Array.isArray(res.data.data)) {
          setData(res.data.data);
          setTotal(res.data.total);
          setTotalPages(res.data.totalPages);
        } else if (Array.isArray(res.data)) {
          setData(res.data);
          setTotal(res.data.length);
          setTotalPages(1);
        }
        setError('');
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load employees');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchItems();
  }, [page, pageSize, debouncedSearch, statusFilter]);

  return (
    <div className="p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Employees (HR)</h1>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <StatusFilter
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: 'All', value: 'ALL' },
              { label: 'Active', value: 'ACTIVE' },
              { label: 'Inactive', value: 'INACTIVE' },
              { label: 'Terminated', value: 'TERMINATED' },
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
      ) : data.length === 0 ? (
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
              {data.map((item: any) => {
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
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            totalPages={totalPages}
            onPageChange={setPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setPage(1);
            }}
          />
        </div>
      )}
    </div>
  );
}
