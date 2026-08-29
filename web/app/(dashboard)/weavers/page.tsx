/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, useMemo } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { StatusFilter } from '@/components/ui/StatusFilter';

export default function WeaversPage() {
  const [data, setData] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const fetchItems = () => {
    setLoading(true);
    api.get('/weavers')
      .then((res: any) => {
        setData(res.data);
        setError('');
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load weavers');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const counts = useMemo(() => {
    const total = data.length;
    const active = data.filter((i) => i.is_active !== false).length;
    const deactivated = data.filter((i) => i.is_active === false).length;
    return { total, active, deactivated };
  }, [data]);

  const filteredData = useMemo(() => {
    return data.filter((item: any) => {
      // Status Filter
      if (statusFilter === 'ACTIVE' && item.is_active === false) return false;
      if (statusFilter === 'DEACTIVATED' && item.is_active !== false) return false;

      // Search Query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const codeVal = (item.weaver_code || '').toString().toLowerCase();
        const nameVal = (item.weaver_name || '').toString().toLowerCase();
        const clusterVal = (item.city_cluster || '').toString().toLowerCase();
        const loomVal = (item.loom_type || '').toString().toLowerCase();
        return codeVal.includes(query) || nameVal.includes(query) || clusterVal.includes(query) || loomVal.includes(query);
      }
      return true;
    });
  }, [data, statusFilter, searchQuery]);

  const handleDeactivate = async (id: string, name: string) => {
    if (!confirm(`Deactivate Weaver "${name}"?\n\nDeactivated records cannot be selected for new transactions. Existing historical records will remain unchanged.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.patch(`/weavers/${id}/deactivate`);
      setActionSuccess(`Weaver "${name}" deactivated successfully.`);
      fetchItems();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Deactivation failed');
    }
  };

  const handleReactivate = async (id: string, name: string) => {
    if (!confirm(`Reactivate Weaver "${name}"?\n\nThis will make the weaver available again for new transactions.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.patch(`/weavers/${id}/reactivate`);
      setActionSuccess(`Weaver "${name}" reactivated successfully.`);
      fetchItems();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Reactivation failed');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Permanently delete Weaver "${name}"?\n\nDeletion is allowed only when this record has zero references in historical data.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.delete(`/weavers/${id}`);
      setActionSuccess(`Weaver "${name}" deleted successfully.`);
      fetchItems();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Deletion failed.');
    }
  };

  return (
    <div className="p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Weavers</h1>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <StatusFilter
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: 'All', value: 'ALL', count: counts.total },
              { label: 'Active', value: 'ACTIVE', count: counts.active },
              { label: 'Deactivated', value: 'DEACTIVATED', count: counts.deactivated },
            ]}
          />
          <input
            type="text"
            placeholder="Search code or name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm w-full sm:w-64 focus:ring-blue-500 focus:border-blue-500 shadow-sm"
          />
          <Link href="/weavers/new" className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium whitespace-nowrap shadow-sm">
            Add Weaver
          </Link>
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

      {loading ? (
        <div className="p-8 text-center text-slate-500">Loading weavers...</div>
      ) : filteredData.length === 0 ? (
        <div className="p-8 text-center bg-white rounded shadow text-slate-500 border border-slate-200">
          No weavers found for the selected status/search.
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded shadow border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Weaver Code</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Weaver Name</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Loom Type</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">City Cluster</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Quality Rating</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {filteredData.map((item: any) => {
                const isActive = item.is_active !== false;
                return (
                  <tr key={item.id} className={!isActive ? 'bg-slate-50 text-slate-400' : 'text-slate-800'}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">
                      <span className="font-mono text-blue-700 font-bold">{item.weaver_code}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.weaver_name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.loom_type || '—'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.city_cluster || '—'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.quality_rating || '—'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <span className={`px-2.5 py-1 text-xs rounded-full font-semibold ${isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                        {isActive ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-3">
                      {isActive ? (
                        <>
                          <Link
                            href={`/weavers/${item.id}`}
                            className="text-blue-600 hover:text-blue-900 font-semibold"
                          >
                            Edit
                          </Link>
                          <button
                            onClick={() => handleDeactivate(item.id, item.weaver_name)}
                            className="text-amber-600 hover:text-amber-900 font-semibold cursor-pointer"
                          >
                            Deactivate
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => handleReactivate(item.id, item.weaver_name)}
                          className="text-emerald-600 hover:text-emerald-900 font-semibold cursor-pointer"
                        >
                          Reactivate
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(item.id, item.weaver_name)}
                        className="text-red-600 hover:text-red-900 font-semibold cursor-pointer"
                      >
                        Delete
                      </button>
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
