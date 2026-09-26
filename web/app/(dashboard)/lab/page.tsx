/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/AuthContext';
import { StatusFilter } from '@/components/ui/StatusFilter';
import { Pagination } from '@/components/ui/Pagination';
import { Copy } from 'lucide-react';

export default function LabPage() {
  const { user } = useAuth();
  const [data, setData] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const canManage = user && ['MILL_MASTER', 'LAB_ASSISTANT'].includes(user.role);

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
    api.get('/lab-trials', {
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
        setError(err.response?.data?.message || 'Failed to load lab trials');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchItems();
  }, [page, pageSize, debouncedSearch, statusFilter]);

  const handleDelete = async (id: string, code: string) => {
    if (!confirm(`Permanently delete Lab Trial "${code}"?\n\nDraft trials in DRAFT, PENDING, or REJECTED status with zero production references can be deleted.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.delete(`/lab-trials/${id}`);
      setActionSuccess(`Lab Trial "${code}" deleted successfully.`);
      fetchItems();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Deletion failed.');
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'REJECTED':
        return 'bg-red-100 text-red-800 border-red-300';
      case 'DRAFT':
        return 'bg-slate-100 text-slate-800 border-slate-300';
      case 'PENDING':
      default:
        return 'bg-amber-100 text-amber-800 border-amber-300';
    }
  };

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Lab Process Trials</h1>
          <p className="text-sm text-slate-500 mt-1">Formulate dyeing recipes and submit for Mill Master approval</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <StatusFilter
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: 'All', value: 'ALL' },
              { label: 'Draft', value: 'DRAFT' },
              { label: 'Pending', value: 'PENDING' },
              { label: 'Approved', value: 'APPROVED' },
              { label: 'Rejected', value: 'REJECTED' },
            ]}
          />

          <input
            type="text"
            placeholder="Search trial code, color..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm w-full sm:w-64 focus:ring-blue-500 focus:border-blue-500 shadow-sm"
          />

          {canManage && (
            <Link href="/lab/new" className="inline-flex items-center justify-center px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium whitespace-nowrap shadow-sm w-full sm:w-auto text-center">
              + New Lab Trial
            </Link>
          )}
        </div>
      </div>

      {actionSuccess && (
        <div className="mb-4 p-4 bg-emerald-50 text-emerald-800 rounded border border-emerald-200 flex justify-between items-center text-sm font-medium">
          <span>{actionSuccess}</span>
          <button onClick={() => setActionSuccess('')} className="text-emerald-600 hover:text-emerald-900 font-bold ml-4">✕</button>
        </div>
      )}

      {error && (
        <div className="mb-4 p-4 bg-red-50 text-red-700 rounded border border-red-200 flex justify-between items-center text-sm font-medium">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-red-600 hover:text-red-900 font-bold ml-4">✕</button>
        </div>
      )}

      <div className="overflow-x-auto bg-white rounded shadow border border-slate-200">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-100">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Lab Process ID</th>
              <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Target Shade</th>
              <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">GSM / GLM</th>
              <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Color Density</th>
              <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Status</th>
              <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-200">
            {loading ? (
              [1, 2, 3, 4].map((i) => (
                <tr key={i} className="animate-pulse">
                  <td className="px-6 py-4"><div className="h-5 bg-slate-200 rounded w-28"></div></td>
                  <td className="px-6 py-4"><div className="h-5 bg-slate-200 rounded w-24"></div></td>
                  <td className="px-6 py-4"><div className="h-5 bg-slate-200 rounded w-20"></div></td>
                  <td className="px-6 py-4"><div className="h-5 bg-slate-200 rounded w-16"></div></td>
                  <td className="px-6 py-4"><div className="h-5 bg-slate-100 rounded w-20"></div></td>
                  <td className="px-6 py-4 text-right"><div className="h-5 bg-slate-200 rounded w-16 ml-auto"></div></td>
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                  No lab trials found matching the selected filters.
                </td>
              </tr>
            ) : (
              data.map((item: any) => (
                <tr key={item.id} className="hover:bg-slate-50 text-slate-800">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <span className="font-mono text-purple-700 font-bold bg-purple-50 px-2 py-1 rounded">{item.lab_process_id}</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-900">
                    {item.target_color || '—'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-600 font-mono">
                    {item.gsm || item.glm ? (
                      <span className="flex flex-col gap-0.5">
                        {item.gsm && <span>GSM: <strong>{item.gsm}</strong></span>}
                        {item.glm && <span>GLM: <strong>{item.glm}</strong></span>}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-700">
                    {item.color_density_percent}%
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span className={`px-2 py-1 text-xs rounded-full font-semibold border ${getStatusBadge(item.status)}`}>
                      {item.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <div className="flex items-center justify-end gap-3">
                      <Link href={`/lab/${item.id}`} className="text-blue-600 hover:text-blue-900 font-semibold">
                        View
                      </Link>
                      {canManage && (
                        <>
                          <Link
                            href={`/lab/new?duplicateTrialId=${item.id}`}
                            className="text-purple-600 hover:text-purple-900 font-semibold flex items-center gap-1 bg-purple-50 hover:bg-purple-100 px-2.5 py-1 rounded border border-purple-200 transition text-xs"
                            title="Duplicate Trial"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            Duplicate
                          </Link>
                          {item.status !== 'APPROVED' && (
                            <button
                              onClick={() => handleDelete(item.id, item.lab_process_id)}
                              className="text-red-600 hover:text-red-900 font-semibold cursor-pointer text-sm"
                            >
                              Delete
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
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
    </div>
  );
}
