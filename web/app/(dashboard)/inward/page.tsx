/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, useMemo } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/AuthContext';
import { StatusFilter } from '@/components/ui/StatusFilter';
import { Pagination } from '@/components/ui/Pagination';
import { FileSpreadsheet, X } from 'lucide-react';

export default function InwardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Sorting State
  const [sortOrder, setSortOrder] = useState<'recent' | 'oldest'>('recent');

  // Filter States
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [outwardStatusFilter, setOutwardStatusFilter] = useState('ALL');
  const [customerSearch, setCustomerSearch] = useState('');
  const [debouncedCustomer, setDebouncedCustomer] = useState('');
  const [weaverSearch, setWeaverSearch] = useState('');
  const [debouncedWeaver, setDebouncedWeaver] = useState('');
  const [qualitySearch, setQualitySearch] = useState('');
  const [debouncedQuality, setDebouncedQuality] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const canCreate = user && ['MILL_MASTER', 'GATE_CLERK'].includes(user.role);

  // Debounce search queries
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setDebouncedCustomer(customerSearch);
      setDebouncedWeaver(weaverSearch);
      setDebouncedQuality(qualitySearch);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, customerSearch, weaverSearch, qualitySearch]);

  // Reset page to 1 when filters or search change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter, outwardStatusFilter, debouncedCustomer, debouncedWeaver, debouncedQuality]);

  const fetchItems = () => {
    setLoading(true);
    api.get('/inward-lots', {
      params: {
        type: 'MATERIAL_TRANSFER',
        page,
        pageSize,
        search: debouncedSearch.trim() || undefined,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        outward_status: outwardStatusFilter !== 'ALL' ? outwardStatusFilter : undefined,
        customer_id: debouncedCustomer.trim() || undefined,
        weaver_id: debouncedWeaver.trim() || undefined,
        quality_id: debouncedQuality.trim() || undefined,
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
        setError(err.response?.data?.message || 'Failed to load inward lots');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchItems();
  }, [page, pageSize, debouncedSearch, statusFilter, outwardStatusFilter, debouncedCustomer, debouncedWeaver, debouncedQuality]);

  // Helper to format date as DD/MM/YYYY
  const formatDate = (dateVal: string | Date | null | undefined) => {
    if (!dateVal) return '—';
    if (typeof dateVal === 'string') {
      const match = dateVal.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (match) {
        return `${match[3]}/${match[2]}/${match[1]}`;
      }
    }
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return String(dateVal);
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    } catch {
      return String(dateVal);
    }
  };

  // Sort by actual import / creation date from backend data
  const sortedData = useMemo(() => {
    return [...data].sort((a, b) => {
      const timeA = new Date(a.created_at || a.inward_date || 0).getTime();
      const timeB = new Date(b.created_at || b.inward_date || 0).getTime();
      return sortOrder === 'oldest' ? timeA - timeB : timeB - timeA;
    });
  }, [data, sortOrder]);

  const hasActiveFilters =
    statusFilter !== 'ALL' ||
    outwardStatusFilter !== 'ALL' ||
    sortOrder !== 'recent' ||
    customerSearch.trim().length > 0 ||
    weaverSearch.trim().length > 0 ||
    qualitySearch.trim().length > 0 ||
    searchQuery.trim().length > 0;

  const handleClearFilters = () => {
    setStatusFilter('ALL');
    setOutwardStatusFilter('ALL');
    setSortOrder('recent');
    setCustomerSearch('');
    setWeaverSearch('');
    setQualitySearch('');
    setSearchQuery('');
  };

  const handleDelete = async (id: string, code: string) => {
    if (!confirm(`Permanently delete Inward Lot "${code}"?\n\nFresh unassigned lots with zero pieces or shade splits can be deleted.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.delete(`/inward-lots/${id}`);
      setActionSuccess(`Inward Lot "${code}" deleted successfully.`);
      fetchItems();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Deletion failed.');
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inward Lots</h1>
          <p className="text-sm text-slate-500 mt-1">Manage incoming raw grey fabric consignments, quality lots, and physical takas</p>
        </div>
        {canCreate && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Link
              href="/outward/import"
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition font-semibold whitespace-nowrap shadow-sm inline-flex items-center justify-center gap-2 w-full sm:w-auto text-center"
              title="Import outward transactions from Excel"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Import Outward (Excel)
            </Link>
            <Link
              href="/inward/import"
              className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition font-semibold whitespace-nowrap shadow-sm inline-flex items-center justify-center gap-2 w-full sm:w-auto text-center"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Import from Excel
            </Link>
            <Link
              href="/inward/new"
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-semibold whitespace-nowrap shadow-sm inline-flex items-center justify-center w-full sm:w-auto text-center"
            >
              + Add Inward Lot
            </Link>
          </div>
        )}
      </div>

      {actionSuccess && (
        <div className="p-4 bg-emerald-50 text-emerald-800 rounded-lg border border-emerald-200 flex justify-between items-center text-sm font-medium">
          <span>{actionSuccess}</span>
          <button onClick={() => setActionSuccess('')} className="text-emerald-600 hover:text-emerald-900 font-bold ml-4">✕</button>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 text-red-700 rounded-lg border border-red-200 flex justify-between items-center text-sm font-medium">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-red-600 hover:text-red-900 font-bold ml-4">✕</button>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 shadow-xs">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <StatusFilter
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { label: 'All', value: 'ALL' },
                { label: 'RECEIVED', value: 'RECEIVED' },
                { label: 'COMPLETED', value: 'COMPLETED' },
                { label: 'PARTIALLY_ASSIGNED', value: 'PARTIALLY_ASSIGNED' },
                { label: 'FULLY_ASSIGNED', value: 'FULLY_ASSIGNED' },
                { label: 'CLOSED', value: 'CLOSED' },
              ]}
            />
            <div className="flex items-center gap-1.5 pl-2 border-l border-slate-300">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Outward:</span>
              <select
                value={outwardStatusFilter}
                onChange={(e) => setOutwardStatusFilter(e.target.value)}
                className="bg-white border border-slate-300 text-slate-800 text-xs rounded-lg px-2.5 py-1 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-medium"
              >
                <option value="ALL">All Outward Status</option>
                <option value="AVAILABLE">AVAILABLE</option>
                <option value="PARTIALLY_OUTWARDED">PARTIALLY_OUTWARDED</option>
                <option value="FULLY_OUTWARDED">FULLY_OUTWARDED</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5 pl-2 border-l border-slate-300">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Sort:</span>
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as 'recent' | 'oldest')}
                className="bg-white border border-slate-300 text-slate-800 text-xs rounded-lg px-2.5 py-1 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-medium cursor-pointer"
              >
                <option value="recent">Most Recent First</option>
                <option value="oldest">Oldest First</option>
              </select>
            </div>
          </div>
          {hasActiveFilters && (
            <button
              onClick={handleClearFilters}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer flex items-center gap-1 transition"
            >
              Reset Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-200/60">
          {/* Search Input */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
              Search
            </label>
            <input
              type="text"
              placeholder="Search lot ID, challan, customer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg px-3 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
            />
          </div>

          {/* Customer Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
              Customer
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="Search customer..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg px-3 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs pr-7"
              />
              {customerSearch && (
                <button
                  type="button"
                  onClick={() => setCustomerSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="Clear customer filter"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Weaver Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
              Weaver
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="Search weaver..."
                value={weaverSearch}
                onChange={(e) => setWeaverSearch(e.target.value)}
                className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg px-3 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs pr-7"
              />
              {weaverSearch && (
                <button
                  type="button"
                  onClick={() => setWeaverSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="Clear weaver filter"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Fabric Quality Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
              Fabric Quality
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="Search quality..."
                value={qualitySearch}
                onChange={(e) => setQualitySearch(e.target.value)}
                className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg px-3 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs pr-7"
              />
              {qualitySearch && (
                <button
                  type="button"
                  onClick={() => setQualitySearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="Clear quality filter"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="overflow-x-auto bg-white rounded-xl shadow-xs border border-slate-200">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-100">
            <tr>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Lot ID</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Import Date</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Challan Number</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Customer</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Weaver</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Fabric Quality</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Takas</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Weight (kg)</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Received (m)</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Status</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Outward Status</th>
              <th className="px-5 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-200">
            {loading ? (
              [1, 2, 3, 4].map((i) => (
                <tr key={i} className="animate-pulse">
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-28"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-24"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-24"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-32"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-28"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-32"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-16"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-20"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-20"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-100 rounded w-20"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-100 rounded w-20"></div></td>
                  <td className="px-5 py-4 text-right"><div className="h-5 bg-slate-200 rounded w-16 ml-auto"></div></td>
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={12} className="px-6 py-12 text-center text-slate-500">
                  <div className="text-base font-semibold text-slate-700 mb-1">No inward lots match the selected filters.</div>
                  <p className="text-xs text-slate-400 mb-3">Try adjusting or clearing your active search and filters.</p>
                  {hasActiveFilters && (
                    <button
                      onClick={handleClearFilters}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg border border-slate-300 transition"
                    >
                      Clear Filters
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              sortedData.map((item: any) => {
                const isFullyOutwarded = item.outward_status === 'FULLY_OUTWARDED';
                return (
                  <tr
                    key={item.id}
                    className={`text-slate-800 transition ${
                      isFullyOutwarded
                        ? 'bg-slate-100/75 hover:bg-slate-100'
                        : 'hover:bg-slate-50/80'
                    }`}
                  >
                    {/* Lot ID */}
                    <td className="px-5 py-4 whitespace-nowrap text-sm font-medium">
                      <span className="font-mono text-blue-700 font-bold bg-blue-50 px-2.5 py-1 rounded border border-blue-200">
                        {item.display_lot_id || item.lot_id}
                      </span>
                      {item.quality_lots_count > 1 && (
                        <div className="text-[11px] text-slate-500 font-mono mt-1">
                          {item.quality_lots_count} Quality Lots
                        </div>
                      )}
                    </td>

                    {/* Import Date */}
                    <td className="px-5 py-4 whitespace-nowrap text-sm font-medium text-slate-700">
                      {formatDate(item.created_at || item.inward_date)}
                    </td>

                    {/* Challan Number */}
                    <td className="px-5 py-4 whitespace-nowrap text-sm font-mono font-semibold text-slate-900">
                      {item.challan_number || item.voucher_number || '—'}
                    </td>

                    {/* Customer */}
                    <td className="px-5 py-4 whitespace-nowrap text-sm text-slate-800">
                      <div className="font-semibold text-slate-900">{item.customer_name || 'N/A'}</div>
                      {item.customer_code && (
                        <div className="text-xs text-slate-500 font-mono">{item.customer_code}</div>
                      )}
                    </td>

                    {/* Weaver */}
                    <td className="px-5 py-4 whitespace-nowrap text-sm text-slate-800">
                      <div className="font-semibold text-slate-900">{item.weaver_name || 'Not Assigned'}</div>
                      {item.weaver_code && (
                        <div className="text-xs text-slate-500 font-mono">{item.weaver_code}</div>
                      )}
                    </td>

                    {/* Fabric Quality */}
                    <td className="px-5 py-4 text-sm text-slate-800">
                      <div className="font-semibold text-slate-900 truncate max-w-xs" title={item.qualities_summary || item.quality_name}>
                        {item.qualities_summary || item.quality_name || 'N/A'}
                      </div>
                    </td>

                    {/* Takas */}
                    <td className="px-5 py-4 whitespace-nowrap text-sm font-bold text-blue-900 font-mono">
                      {item.received_takas ?? (item.children?.reduce((sum: number, c: any) => sum + (c.received_takas || 0), 0) || '—')}
                    </td>

                    {/* Weight (kg) */}
                    <td className="px-5 py-4 whitespace-nowrap text-sm font-bold text-slate-900 font-mono">
                      {item.received_kg ? `${parseFloat(item.received_kg).toFixed(3)} kg` : '—'}
                    </td>

                    {/* Total Received (m) */}
                    <td className="px-5 py-4 whitespace-nowrap text-sm font-bold text-slate-900 font-mono">
                      {item.total_received_meters ? `${parseFloat(item.total_received_meters).toFixed(3)} m` : '—'}
                    </td>

                    {/* Status */}
                    <td className="px-5 py-4 whitespace-nowrap text-sm">
                      <span className={`px-2.5 py-1 text-xs rounded-full font-semibold border ${
                        item.status === 'COMPLETED'
                          ? 'bg-blue-100 text-blue-800 border-blue-200'
                          : item.status === 'RECEIVED'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          : item.status === 'CLOSED'
                          ? 'bg-slate-100 text-slate-700 border-slate-300'
                          : 'bg-amber-100 text-amber-800 border-amber-200'
                      }`}>
                        {item.status}
                      </span>
                    </td>

                    {/* Outward Status */}
                    <td className="px-5 py-4 whitespace-nowrap text-sm">
                      <span className={`px-2.5 py-1 text-xs rounded-full font-semibold border ${
                        item.outward_status === 'FULLY_OUTWARDED'
                          ? 'bg-purple-100 text-purple-800 border-purple-200'
                          : item.outward_status === 'PARTIALLY_OUTWARDED'
                          ? 'bg-amber-100 text-amber-800 border-amber-200'
                          : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      }`}>
                        {item.outward_status || 'AVAILABLE'}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                      {isFullyOutwarded ? (
                        <button
                          type="button"
                          disabled
                          aria-disabled="true"
                          className="px-2.5 py-1.5 bg-slate-100 text-slate-400 border border-slate-200 rounded-lg font-semibold text-xs inline-flex items-center gap-1 cursor-not-allowed opacity-60 shadow-none"
                          title="Lot is fully outwarded — no remaining outward meters"
                        >
                          Outward
                        </button>
                      ) : (
                        <Link
                          href={item.quality_lots_count > 1 ? `/inward/${item.id}#quality-inventory-lots` : `/outward/import?lot=${encodeURIComponent(item.lot_number || item.display_lot_id || item.lot_id)}`}
                          className="px-2.5 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg border border-indigo-200 font-semibold text-xs transition inline-flex items-center gap-1 shadow-2xs"
                          title={item.quality_lots_count > 1 ? 'View quality lots to outward' : `Record outward transaction for lot ${item.display_lot_id || item.lot_id}`}
                        >
                          Outward
                        </Link>
                      )}
                      <Link href={`/inward/${item.id}`} className="px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg border border-blue-200 font-semibold transition inline-block">
                        View Details & Takas →
                      </Link>
                      {canCreate && item.status === 'UNASSIGNED' && (
                        <button
                          onClick={() => handleDelete(item.id, item.lot_id)}
                          className="text-red-600 hover:text-red-900 font-semibold cursor-pointer text-xs ml-2"
                        >
                          Delete
                        </button>
                      )}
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
