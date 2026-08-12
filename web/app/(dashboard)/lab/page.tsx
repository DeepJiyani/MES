/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/AuthContext';

export default function LabPage() {
  const { user } = useAuth();
  const [data, setData] = useState<any[]>([]);
  const [filteredData, setFilteredData] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const canCreate = user && ['MILL_MASTER', 'LAB_ASSISTANT'].includes(user.role);

  const fetchItems = () => {
    setLoading(true);
    api.get('/lab-trials')
      .then((res: any) => {
        setData(res.data);
        setFilteredData(res.data);
        setError('');
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load lab trials');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchItems();
  }, []);

  useEffect(() => {
    let result = data;
    if (statusFilter !== 'ALL') {
      result = result.filter((item: any) => item.status === statusFilter);
    }
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter((item: any) => {
        const idVal = (item.lab_process_id || '').toString().toLowerCase();
        const targetVal = (item.target_color || '').toString().toLowerCase();
        return idVal.includes(query) || targetVal.includes(query);
      });
    }
    setFilteredData(result);
  }, [searchQuery, statusFilter, data]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'REJECTED':
        return 'bg-red-100 text-red-800 border-red-300';
      default:
        return 'bg-amber-100 text-amber-800 border-amber-300';
    }
  };

  return (
    <div className="p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Lab Process Trials</h1>
          <p className="text-sm text-slate-500 mt-1">Formulate dyeing recipes and submit for Mill Master approval</p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending Approval</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>

          <input
            type="text"
            placeholder="Search trial code, color..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm w-full sm:w-64"
          />

          {canCreate && (
            <Link href="/lab/new" className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium whitespace-nowrap">
              + New Lab Trial
            </Link>
          )}
        </div>
      </div>

      {error && <div className="mb-4 p-4 bg-red-50 text-red-700 rounded border border-red-200">{error}</div>}

      {loading ? (
        <div className="p-8 text-center text-slate-500">Loading lab trials...</div>
      ) : filteredData.length === 0 ? (
        <div className="p-8 text-center bg-white rounded shadow text-slate-500 border border-slate-200">
          No lab trials found.
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded shadow border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Lab Process ID</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Target Shade</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Color Density</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Action</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {filteredData.map((item: any) => (
                <tr key={item.id} className="hover:bg-slate-50 text-slate-800">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <span className="font-mono text-purple-700 font-bold bg-purple-50 px-2 py-1 rounded">{item.lab_process_id}</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-900">
                    {item.target_color}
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
                    <Link href={`/lab/${item.id}`} className="text-blue-600 hover:text-blue-900 font-semibold">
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
