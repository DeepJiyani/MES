/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, useMemo } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/AuthContext';
import { StatusFilter } from '@/components/ui/StatusFilter';
import { FileSpreadsheet } from 'lucide-react';

export default function InwardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [weavers, setWeavers] = useState<any[]>([]);
  const [qualities, setQualities] = useState<any[]>([]);

  // Filter States
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedCustomerId, setSelectedCustomerId] = useState('ALL');
  const [selectedWeaverId, setSelectedWeaverId] = useState('ALL');
  const [selectedQualityId, setSelectedQualityId] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const canCreate = user && ['MILL_MASTER', 'GATE_CLERK'].includes(user.role);

  const fetchItems = () => {
    setLoading(true);
    api.get('/inward-lots?type=MATERIAL_TRANSFER')
      .then((res: any) => {
        setData(res.data || []);
        setError('');
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load inward lots');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchItems();
    Promise.all([
      api.get('/customers').catch(() => ({ data: [] })),
      api.get('/weavers').catch(() => ({ data: [] })),
      api.get('/qualities').catch(() => ({ data: [] })),
    ]).then(([custRes, weavRes, qualRes]) => {
      setCustomers((custRes.data || []).filter((c: any) => c.is_active !== false));
      setWeavers((weavRes.data || []).filter((w: any) => w.is_active !== false));
      setQualities((qualRes.data || []).filter((q: any) => q.is_active !== false));
    });
  }, []);

  const statusOptions = useMemo(() => {
    const statuses = Array.from(new Set(data.map((i: any) => i.status).filter(Boolean)));
    if (!statuses.includes('RECEIVED')) statuses.push('RECEIVED');
    return [
      { label: 'All', value: 'ALL', count: data.length },
      ...statuses.map((s) => ({
        label: s,
        value: s,
        count: data.filter((i: any) => i.status === s).length,
      })),
    ];
  }, [data]);

  const hasActiveFilters =
    statusFilter !== 'ALL' ||
    selectedCustomerId !== 'ALL' ||
    selectedWeaverId !== 'ALL' ||
    selectedQualityId !== 'ALL' ||
    searchQuery.trim().length > 0;

  const handleClearFilters = () => {
    setStatusFilter('ALL');
    setSelectedCustomerId('ALL');
    setSelectedWeaverId('ALL');
    setSelectedQualityId('ALL');
    setSearchQuery('');
  };

  const filteredData = useMemo(() => {
    return data.filter((item: any) => {
      // 1. Status Filter
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;

      // 2. Customer Filter
      if (selectedCustomerId !== 'ALL' && item.customer_id !== selectedCustomerId) {
        return false;
      }

      // 3. Weaver Filter
      if (selectedWeaverId === 'UNASSIGNED') {
        if (item.weaver_id) return false;
      } else if (selectedWeaverId !== 'ALL' && item.weaver_id !== selectedWeaverId) {
        return false;
      }

      // 4. Fabric Quality Filter (matches parent quality or any child lot quality)
      if (selectedQualityId !== 'ALL') {
        const directMatch = item.quality_id === selectedQualityId;
        const childMatch = Array.isArray(item.children) && item.children.some((c: any) => c.quality_id === selectedQualityId);
        if (!directMatch && !childMatch) return false;
      }

      // 5. Search Query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const lotVal = (item.display_lot_id || item.lot_id || '').toString().toLowerCase();
        const challanVal = (item.challan_number || '').toString().toLowerCase();
        const lotNumVal = (item.lot_number || '').toString().toLowerCase();
        const voucherVal = (item.voucher_number || '').toString().toLowerCase();
        const sampleVal = (item.sample_id || '').toString().toLowerCase();
        const typeVal = (item.inward_type || '').toString().toLowerCase();
        const custVal = (item.customer_name || '').toString().toLowerCase();
        const custCodeVal = (item.customer_code || '').toString().toLowerCase();
        const weaverVal = (item.weaver_name || '').toString().toLowerCase();
        const weaverCodeVal = (item.weaver_code || '').toString().toLowerCase();
        const qualVal = (item.qualities_summary || item.quality_name || '').toString().toLowerCase();

        const match =
          lotVal.includes(query) ||
          challanVal.includes(query) ||
          lotNumVal.includes(query) ||
          voucherVal.includes(query) ||
          sampleVal.includes(query) ||
          typeVal.includes(query) ||
          custVal.includes(query) ||
          custCodeVal.includes(query) ||
          weaverVal.includes(query) ||
          weaverCodeVal.includes(query) ||
          qualVal.includes(query);

        if (!match) return false;
      }

      return true;
    });
  }, [data, statusFilter, selectedCustomerId, selectedWeaverId, selectedQualityId, searchQuery]);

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
    <div className="p-6 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inward Lots</h1>
          <p className="text-sm text-slate-500 mt-1">Manage incoming raw grey fabric consignments, quality lots, and physical rolls</p>
        </div>
        {canCreate && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/inward/import"
              className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition font-semibold whitespace-nowrap shadow-sm inline-flex items-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Import from Excel
            </Link>
            <Link
              href="/inward/new"
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-semibold whitespace-nowrap shadow-sm"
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

      {/* Filters Toolbar (ERPNext-Style) */}
      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 shadow-xs">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <StatusFilter
            value={statusFilter}
            onChange={setStatusFilter}
            options={statusOptions}
          />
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
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg px-3 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
            >
              <option value="ALL">All Customers</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company_name} ({c.customer_code})
                </option>
              ))}
            </select>
          </div>

          {/* Weaver Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
              Weaver
            </label>
            <select
              value={selectedWeaverId}
              onChange={(e) => setSelectedWeaverId(e.target.value)}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg px-3 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
            >
              <option value="ALL">All Weavers</option>
              <option value="UNASSIGNED">Not Assigned</option>
              {weavers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.weaver_name} ({w.weaver_code})
                </option>
              ))}
            </select>
          </div>

          {/* Fabric Quality Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
              Fabric Quality
            </label>
            <select
              value={selectedQualityId}
              onChange={(e) => setSelectedQualityId(e.target.value)}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg px-3 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
            >
              <option value="ALL">All Qualities</option>
              {qualities.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.quality_name} ({q.quality_code})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="overflow-x-auto bg-white rounded-xl shadow-xs border border-slate-200">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-100">
            <tr>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Lot ID</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Challan Number</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Customer</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Weaver</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Fabric Quality</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Takas</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Weight (kg)</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Received (m)</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Status</th>
              <th className="px-5 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-200">
            {loading ? (
              [1, 2, 3, 4].map((i) => (
                <tr key={i} className="animate-pulse">
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-28"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-24"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-32"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-28"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-32"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-16"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-20"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-200 rounded w-20"></div></td>
                  <td className="px-5 py-4"><div className="h-5 bg-slate-100 rounded w-20"></div></td>
                  <td className="px-5 py-4 text-right"><div className="h-5 bg-slate-200 rounded w-16 ml-auto"></div></td>
                </tr>
              ))
            ) : filteredData.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-6 py-12 text-center text-slate-500">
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
              filteredData.map((item: any) => (
                <tr key={item.id} className="hover:bg-slate-50/80 text-slate-800 transition">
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
                    <span className="px-2.5 py-1 text-xs rounded-full font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      {item.status}
                    </span>
                  </td>

                  {/* Actions */}
                  <td className="px-5 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                    <Link href={`/inward/${item.id}`} className="px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg border border-blue-200 font-semibold transition inline-block">
                      View Details & Rolls →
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
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
