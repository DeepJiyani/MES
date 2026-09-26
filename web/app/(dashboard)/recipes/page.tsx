/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { Copy } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { StatusFilter } from '@/components/ui/StatusFilter';
import { Pagination } from '@/components/ui/Pagination';

export default function RecipesPage() {
  const { user } = useAuth();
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
    api.get('/recipes', {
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
        setError(err.response?.data?.message || 'Failed to load master recipes');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchItems();
  }, [page, pageSize, debouncedSearch, statusFilter]);

  const handleDeactivate = async (id: string, code: string) => {
    if (!confirm(`Deactivate Recipe "${code}"?\n\nDeactivated recipes cannot be selected for new shade splits or programs. Existing programs will remain unchanged.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.patch(`/recipes/${id}/deactivate`);
      setActionSuccess(`Recipe "${code}" deactivated (set to INACTIVE).`);
      fetchItems();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Deactivation failed');
    }
  };

  const handleReactivate = async (id: string, code: string) => {
    if (!confirm(`Reactivate Recipe "${code}"?\n\nThis will restore the recipe to ACTIVE status for new shade splits and programs.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.patch(`/recipes/${id}/reactivate`);
      setActionSuccess(`Recipe "${code}" reactivated successfully.`);
      fetchItems();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Reactivation failed');
    }
  };

  const handleDelete = async (id: string, code: string) => {
    if (!confirm(`Permanently delete Recipe "${code}"?\n\nDeletion is allowed only when this recipe has zero production programs or shade splits associated with it.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.delete(`/recipes/${id}`);
      setActionSuccess(`Recipe "${code}" deleted successfully.`);
      fetchItems();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Deletion failed.');
    }
  };

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Master Recipes</h1>
          <p className="text-sm text-slate-500 mt-1">Approved chemical formulations and multi-step process routes for bulk production</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <StatusFilter
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: 'All', value: 'ALL' },
              { label: 'Active', value: 'ACTIVE' },
              { label: 'Inactive', value: 'INACTIVE' },
              { label: 'Pending', value: 'PENDING' },
              { label: 'Rejected', value: 'REJECTED' },
            ]}
          />

          <input
            type="text"
            placeholder="Search recipe, quality, color..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm w-full sm:w-64 focus:ring-blue-500 focus:border-blue-500 shadow-sm"
          />

          {canManage && (
            <Link href="/lab/new" className="inline-flex items-center justify-center px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium whitespace-nowrap shadow-sm w-full sm:w-auto text-center">
              + New Formulation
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
              <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Recipe Code</th>
              <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Customer / Weaver</th>
              <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Quality / Color</th>
              <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Status</th>
              <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Approved Date</th>
              <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-200">
            {loading ? (
              [1, 2, 3, 4].map((i) => (
                <tr key={i} className="animate-pulse">
                  <td className="px-6 py-4"><div className="h-5 bg-slate-200 rounded w-28"></div></td>
                  <td className="px-6 py-4"><div className="h-5 bg-slate-200 rounded w-28"></div></td>
                  <td className="px-6 py-4"><div className="h-5 bg-slate-200 rounded w-28"></div></td>
                  <td className="px-6 py-4"><div className="h-5 bg-slate-100 rounded w-16"></div></td>
                  <td className="px-6 py-4"><div className="h-5 bg-slate-200 rounded w-24"></div></td>
                  <td className="px-6 py-4 text-right"><div className="h-5 bg-slate-200 rounded w-20 ml-auto"></div></td>
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                  No master recipes found matching the selected filters.
                </td>
              </tr>
            ) : (
              data.map((item: any) => {
                const statusBadgeStyle =
                  item.status === 'ACTIVE'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : item.status === 'INACTIVE'
                    ? 'bg-slate-200 text-slate-700 border-slate-300'
                    : item.status === 'REJECTED'
                    ? 'bg-red-100 text-red-800 border-red-300'
                    : 'bg-amber-100 text-amber-800 border-amber-300';

                return (
                  <tr key={item.id} className="hover:bg-slate-50 text-slate-800">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <span className="font-mono text-emerald-700 font-bold bg-emerald-50 px-2 py-1 rounded">{item.recipe_id}</span>
                      <span className="ml-2 text-xs text-slate-500 font-semibold">Rev {item.revision_no}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <div className="font-semibold text-slate-900">{item.customer_name || 'Customer Assigned'}</div>
                      <div className="text-xs text-slate-500">{item.weaver_name ? `Weaver: ${item.weaver_name}` : ''}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <div className="font-semibold text-slate-900">{item.quality_name || 'Quality Assigned'}</div>
                      <div className="text-xs text-purple-700 font-medium">{item.color_name || 'Target Color'}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <span className={`px-2 py-1 text-xs rounded-full font-semibold border ${statusBadgeStyle}`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                      {item.approved_at ? new Date(item.approved_at).toLocaleDateString() : 'N/A'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex items-center justify-end gap-3">
                        <Link href={`/recipes/${item.id}`} className="text-blue-600 hover:text-blue-900 font-semibold">
                          View
                        </Link>
                        {canManage && (
                          <>
                            <Link
                              href={`/lab/new?duplicateRecipeId=${item.id}`}
                              className="text-purple-600 hover:text-purple-900 font-semibold flex items-center gap-1 bg-purple-50 hover:bg-purple-100 px-2.5 py-1 rounded border border-purple-200 transition"
                              title="Duplicate Recipe"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              Duplicate
                            </Link>
                            {item.status === 'ACTIVE' && (
                              <button
                                onClick={() => handleDeactivate(item.id, item.recipe_id)}
                                className="text-amber-600 hover:text-amber-900 font-semibold cursor-pointer"
                              >
                                Deactivate
                              </button>
                            )}
                            {item.status === 'INACTIVE' && (
                              <button
                                onClick={() => handleReactivate(item.id, item.recipe_id)}
                                className="text-emerald-600 hover:text-emerald-900 font-semibold cursor-pointer"
                              >
                                Reactivate
                              </button>
                            )}
                            <button
                              onClick={() => handleDelete(item.id, item.recipe_id)}
                              className="text-red-600 hover:text-red-900 font-semibold cursor-pointer"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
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
