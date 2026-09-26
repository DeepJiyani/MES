/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { StatusFilter } from '@/components/ui/StatusFilter';
import { Pagination } from '@/components/ui/Pagination';
import { MasterExcelImportModal } from '@/components/masters/MasterExcelImportModal';
import { MASTER_IMPORT_CONFIGS } from '@/lib/master-import-configs';
import { useAuth } from '@/lib/auth/AuthContext';
import { FileSpreadsheet } from 'lucide-react';

export default function QualitiesPage() {
  const { user } = useAuth();
  const canImport = !user || user.role === 'MILL_MASTER';
  const [isImportOpen, setIsImportOpen] = useState(false);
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
    api.get('/qualities', {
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
        setError(err.response?.data?.message || 'Failed to load qualities');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchItems();
  }, [page, pageSize, debouncedSearch, statusFilter]);

  const handleDeactivate = async (id: string, name: string) => {
    if (!confirm(`Deactivate Quality "${name}"?\n\nDeactivated records cannot be selected for new transactions. Existing historical records will remain unchanged.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.patch(`/qualities/${id}/deactivate`);
      setActionSuccess(`Fabric Quality "${name}" deactivated successfully.`);
      fetchItems();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Deactivation failed');
    }
  };

  const handleReactivate = async (id: string, name: string) => {
    if (!confirm(`Reactivate Quality "${name}"?\n\nThis will make the quality available again for new transactions.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.patch(`/qualities/${id}/reactivate`);
      setActionSuccess(`Fabric Quality "${name}" reactivated successfully.`);
      fetchItems();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Reactivation failed');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Permanently delete Quality "${name}"?\n\nDeletion is allowed only when this record has zero references in historical data.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.delete(`/qualities/${id}`);
      setActionSuccess(`Fabric Quality "${name}" deleted successfully.`);
      fetchItems();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Deletion failed.');
    }
  };

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Fabric Qualities</h1>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
          <StatusFilter
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: 'All', value: 'ALL' },
              { label: 'Active', value: 'ACTIVE' },
              { label: 'Deactivated', value: 'DEACTIVATED' },
            ]}
          />
          <input
            type="text"
            placeholder="Search code, name, fiber..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm w-full sm:w-64 focus:ring-blue-500 focus:border-blue-500 shadow-sm"
          />
          {canImport && (
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white rounded hover:bg-emerald-700 transition font-medium text-sm whitespace-nowrap shadow-sm"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Import from Excel
            </button>
          )}
          <Link href="/qualities/new" className="w-full sm:w-auto px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium whitespace-nowrap shadow-sm text-center">
            Add Quality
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
        <div className="p-8 text-center text-slate-500">Loading qualities...</div>
      ) : data.length === 0 ? (
        <div className="p-8 text-center bg-white rounded shadow text-slate-500 border border-slate-200">
          No fabric qualities found for the selected status/search.
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded shadow border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Quality Code</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Quality Name</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Fiber Type</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Scope / Customers</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Construction</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {data.map((item: any) => {
                const isActive = item.is_active !== false;
                const isCustomerSpecific = item.customer_scope === 'CUSTOMER_SPECIFIC';
                const assignedCustomers = Array.isArray(item.customers) ? item.customers : [];

                return (
                  <tr key={item.id} className={!isActive ? 'bg-slate-50 text-slate-400' : 'text-slate-800'}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">
                      <span className="font-mono text-blue-700 font-bold">{item.quality_code}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.quality_name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.fiber_type || '—'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      {isCustomerSpecific ? (
                        <div className="flex flex-col gap-0.5">
                          <span
                            className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-800 border border-amber-200 w-fit"
                            title={assignedCustomers.map((c: any) => c.company_name).join(', ')}
                          >
                            Customer Specific ({assignedCustomers.length})
                          </span>
                          {assignedCustomers.length > 0 && (
                            <span className="text-[11px] text-slate-500 max-w-xs truncate" title={assignedCustomers.map((c: any) => c.company_name).join(', ')}>
                              {assignedCustomers.map((c: any) => c.company_name).join(', ')}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200 w-fit">
                          Global
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.construction || '—'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <span className={`px-2.5 py-1 text-xs rounded-full font-semibold ${isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                        {isActive ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-3">
                      {isActive ? (
                        <>
                          <Link
                            href={`/qualities/${item.id}`}
                            className="text-blue-600 hover:text-blue-900 font-semibold"
                          >
                            Edit
                          </Link>
                          <button
                            onClick={() => handleDeactivate(item.id, item.quality_name)}
                            className="text-amber-600 hover:text-amber-900 font-semibold cursor-pointer"
                          >
                            Deactivate
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => handleReactivate(item.id, item.quality_name)}
                          className="text-emerald-600 hover:text-emerald-900 font-semibold cursor-pointer"
                        >
                          Reactivate
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(item.id, item.quality_name)}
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

      <MasterExcelImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        config={MASTER_IMPORT_CONFIGS.quality}
        onImportSuccess={() => {
          fetchItems();
          setActionSuccess('Fabric quality records imported successfully.');
        }}
      />
    </div>
  );
}
