/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/AuthContext';

export default function InwardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<any[]>([]);
  const [filteredData, setFilteredData] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const canCreate = user && ['MILL_MASTER', 'GATE_CLERK'].includes(user.role);

  const fetchItems = () => {
    setLoading(true);
    api.get('/inward-lots')
      .then((res: any) => {
        setData(res.data);
        setFilteredData(res.data);
        setError('');
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load inward lots');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchItems();
  }, []);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredData(data);
    } else {
      const query = searchQuery.toLowerCase();
      setFilteredData(
        data.filter((item: any) => {
          const lotVal = (item['lot_id'] || '').toString().toLowerCase();
          const voucherVal = (item['voucher_number'] || '').toString().toLowerCase();
          const sampleVal = (item['sample_id'] || '').toString().toLowerCase();
          const typeVal = (item['inward_type'] || '').toString().toLowerCase();
          return lotVal.includes(query) || voucherVal.includes(query) || sampleVal.includes(query) || typeVal.includes(query);
        })
      );
    }
  }, [searchQuery, data]);

  return (
    <div className="p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Grey Goods Inward</h1>
          <p className="text-sm text-slate-500 mt-1">Manage incoming fabric consignments, samples, and shade splits</p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <input
            type="text"
            placeholder="Search lot, voucher, sample..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm w-full sm:w-64 focus:ring-blue-500 focus:border-blue-500"
          />
          {canCreate && (
            <Link href="/inward/new" className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium whitespace-nowrap">
              + Add Inward Lot
            </Link>
          )}
        </div>
      </div>

      {error && <div className="mb-4 p-4 bg-red-50 text-red-700 rounded border border-red-200">{error}</div>}

      {loading ? (
        <div className="p-8 text-center text-slate-500">Loading inward lots...</div>
      ) : filteredData.length === 0 ? (
        <div className="p-8 text-center bg-white rounded shadow text-slate-500 border border-slate-200">
          No inward lots found.
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded shadow border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Lot ID</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Type</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Voucher / Sample</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Total Received (m)</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Unassigned (m)</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Action</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {filteredData.map((item: any) => (
                <tr key={item.id} className="hover:bg-slate-50 text-slate-800">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <span className="font-mono text-blue-700 font-bold bg-blue-50 px-2 py-1 rounded">{item.lot_id}</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800">
                    <span className={`px-2 py-1 text-xs rounded font-semibold ${item.inward_type === 'MATERIAL_TRANSFER' ? 'bg-purple-100 text-purple-800' : 'bg-amber-100 text-amber-800'}`}>
                      {item.inward_type === 'MATERIAL_TRANSFER' ? 'Material Transfer' : 'Sample'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-mono">
                    {item.voucher_number ? `V: ${item.voucher_number}` : `S: ${item.sample_id}`}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-900">
                    {parseFloat(item.total_received_meters).toLocaleString()} m
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-emerald-700">
                    {parseFloat(item.remaining_unassigned_meters).toLocaleString()} m
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span className="px-2 py-1 text-xs rounded-full font-semibold bg-emerald-100 text-emerald-800">
                      {item.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <Link href={`/inward/${item.id}`} className="text-blue-600 hover:text-blue-900 font-semibold">
                      View Details
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
