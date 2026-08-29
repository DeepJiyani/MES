/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, useMemo } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { Copy } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { StatusFilter } from '@/components/ui/StatusFilter';

export default function RecipesPage() {
  const { user } = useAuth();
  const [data, setData] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const canManage = user && ['MILL_MASTER', 'LAB_ASSISTANT'].includes(user.role);

  const fetchItems = () => {
    setLoading(true);
    api.get('/recipes')
      .then((res: any) => {
        setData(res.data);
        setError('');
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load master recipes');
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
    const pending = data.filter((i) => i.status === 'PENDING').length;
    const rejected = data.filter((i) => i.status === 'REJECTED').length;
    return { total, active, inactive, pending, rejected };
  }, [data]);

  const filteredData = useMemo(() => {
    return data.filter((item: any) => {
      // Status filter
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;

      // Search Query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const recipeVal = (item.recipe_id || '').toString().toLowerCase();
        const custVal = (item.customer_name || item.customer_code || '').toString().toLowerCase();
        const qualVal = (item.quality_name || item.quality_code || '').toString().toLowerCase();
        const colorVal = (item.color_name || '').toString().toLowerCase();
        return (
          recipeVal.includes(query) ||
          custVal.includes(query) ||
          qualVal.includes(query) ||
          colorVal.includes(query)
        );
      }
      return true;
    });
  }, [data, statusFilter, searchQuery]);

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
    if (!confirm(`Permanently delete Recipe "${code}"?\n\nDeletion is allowed only when this recipe is not referenced by any production programs.`)) {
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
    <div className="p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Master Recipes</h1>
          <p className="text-sm text-slate-500 mt-1">Approved recipe definitions for production programs</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <StatusFilter
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: 'All', value: 'ALL', count: counts.total },
              { label: 'ACTIVE', value: 'ACTIVE', count: counts.active },
              { label: 'INACTIVE', value: 'INACTIVE', count: counts.inactive },
              { label: 'PENDING', value: 'PENDING', count: counts.pending },
              { label: 'REJECTED', value: 'REJECTED', count: counts.rejected },
            ]}
          />
          <input
            type="text"
            placeholder="Search recipe ID, customer, quality..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm w-full sm:w-72 focus:ring-blue-500 focus:border-blue-500 shadow-sm"
          />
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
              <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Recipe ID</th>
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
                  <td className="px-6 py-4"><div className="h-5 bg-slate-200 rounded w-32"></div></td>
                  <td className="px-6 py-4"><div className="h-5 bg-slate-200 rounded w-28"></div></td>
                  <td className="px-6 py-4"><div className="h-5 bg-slate-100 rounded w-20"></div></td>
                  <td className="px-6 py-4"><div className="h-5 bg-slate-200 rounded w-24"></div></td>
                  <td className="px-6 py-4 text-right"><div className="h-5 bg-slate-200 rounded w-28 ml-auto"></div></td>
                </tr>
              ))
            ) : filteredData.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                  No recipes found matching the selected filters.
                </td>
              </tr>
            ) : (
              filteredData.map((item: any) => {
                const statusBadgeStyle = 
                  item.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800 border-emerald-300' :
                  item.status === 'INACTIVE' ? 'bg-slate-200 text-slate-700 border-slate-300' :
                  item.status === 'PENDING' ? 'bg-amber-100 text-amber-800 border-amber-300' :
                  'bg-red-100 text-red-800 border-red-300';

                return (
                  <tr key={item.id} className={`hover:bg-slate-50 ${item.status === 'INACTIVE' ? 'bg-slate-50 text-slate-400' : 'text-slate-800'}`}>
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
                              className="text-purple-600 hover:text-purple-900 font-semibold flex items-center gap-1 bg-purple-50 hover:bg-purple-100 px-2 py-1 rounded border border-purple-200 transition"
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
      </div>
    </div>
  );
}
