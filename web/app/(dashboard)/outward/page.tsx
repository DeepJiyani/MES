/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { Pagination } from '@/components/ui/Pagination';

export default function OutwardPage() {
  const [data, setData] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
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

  // Reset page to 1 on search change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  const fetchItems = () => {
    setLoading(true);
    api.get('/outward', {
      params: {
        page,
        pageSize,
        search: debouncedSearch.trim() || undefined,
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
        setError(err.response?.data?.message || 'Failed to load outward bills');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchItems();
  }, [page, pageSize, debouncedSearch]);

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Outward Dispatch / Billing</h1>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <input
            type="text"
            placeholder="Search Bill ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm w-full sm:w-64 focus:ring-blue-500 focus:border-blue-500"
          />
          <Link href="/outward/new" className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium whitespace-nowrap">
            Create Outward Bill
          </Link>
        </div>
      </div>

      {error && <div className="mb-4 p-4 bg-red-50 text-red-700 rounded border border-red-200">{error}</div>}

      {loading ? (
        <div className="p-8 text-center text-slate-500">Loading bills...</div>
      ) : data.length === 0 ? (
        <div className="p-8 text-center bg-white rounded shadow text-slate-500 border border-slate-200">
          No outward bills found.
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded shadow border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Bill ID</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Dispatch Date</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Unit</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Dispatched (Meters)</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Total Amount (₹)</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {data.map((item: any) => (
                <tr key={item.id} className="text-slate-800">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <span className="font-mono text-blue-700 font-bold">{item.outward_bill_id}</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    {item.dispatch_date ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(item.dispatch_date)) : '-'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold">
                    {item.billing_unit}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-right">
                    {Number(item.dispatched_meters).toLocaleString(undefined, {minimumFractionDigits: 3, maximumFractionDigits: 3})}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-bold text-green-700">
                    {Number(item.total_job_work_amount).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                  </td>
                  
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <Link
                      href={`/outward/${item.id}`}
                      className="text-blue-600 hover:text-blue-900 font-semibold"
                    >
                      View Details
                    </Link>
                  </td>
                </tr>
              ))}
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
