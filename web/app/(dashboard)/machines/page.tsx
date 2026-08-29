/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, useMemo } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { StatusFilter } from '@/components/ui/StatusFilter';

export default function MachinesPage() {
  const [data, setData] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const fetchItems = () => {
    setLoading(true);
    api.get('/machines')
      .then((res: any) => {
        setData(res.data);
        setError('');
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load machines');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const counts = useMemo(() => {
    const total = data.length;
    const idle = data.filter((i) => i.status === 'IDLE').length;
    const running = data.filter((i) => i.status === 'RUNNING').length;
    const maintenance = data.filter((i) => i.status === 'MAINTENANCE').length;
    const inactive = data.filter((i) => i.status === 'INACTIVE').length;
    return { total, idle, running, maintenance, inactive };
  }, [data]);

  const filteredData = useMemo(() => {
    return data.filter((item: any) => {
      // Status Filter
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;

      // Search Query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const codeVal = (item.workstation_id || '').toString().toLowerCase();
        const nameVal = (item.machine_name || '').toString().toLowerCase();
        const classVal = (item.machine_class || '').toString().toLowerCase();
        return codeVal.includes(query) || nameVal.includes(query) || classVal.includes(query);
      }
      return true;
    });
  }, [data, statusFilter, searchQuery]);

  const handleDeactivate = async (id: string, name: string, status: string) => {
    if (status === 'RUNNING') {
      alert('Cannot deactivate a machine while it is currently RUNNING an execution.');
      return;
    }
    if (!confirm(`Deactivate Machine "${name}"?\n\nThis will set the machine status to INACTIVE and take it out of operational scheduling.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.patch(`/machines/${id}/deactivate`);
      setActionSuccess(`Machine "${name}" set to INACTIVE.`);
      fetchItems();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Deactivation failed');
    }
  };

  const handleReactivate = async (id: string, name: string) => {
    if (!confirm(`Reactivate Machine "${name}"?\n\nThis will restore the machine status to IDLE and make it available for production scheduling.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.patch(`/machines/${id}/reactivate`);
      setActionSuccess(`Machine "${name}" restored to IDLE status.`);
      fetchItems();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Reactivation failed');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Permanently delete Machine "${name}"?\n\nDeletion is allowed only when this machine has zero execution or breakdown history.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.delete(`/machines/${id}`);
      setActionSuccess(`Machine "${name}" deleted successfully.`);
      fetchItems();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Deletion failed.');
    }
  };

  return (
    <div className="p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Machines</h1>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <StatusFilter
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: 'All', value: 'ALL', count: counts.total },
              { label: 'IDLE', value: 'IDLE', count: counts.idle },
              { label: 'RUNNING', value: 'RUNNING', count: counts.running },
              { label: 'MAINTENANCE', value: 'MAINTENANCE', count: counts.maintenance },
              { label: 'INACTIVE', value: 'INACTIVE', count: counts.inactive },
            ]}
          />
          <input
            type="text"
            placeholder="Search workstation or name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm w-full sm:w-64 focus:ring-blue-500 focus:border-blue-500 shadow-sm"
          />
          <Link href="/machines/new" className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium whitespace-nowrap shadow-sm">
            Add Machine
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
        <div className="p-8 text-center text-slate-500">Loading machines...</div>
      ) : filteredData.length === 0 ? (
        <div className="p-8 text-center bg-white rounded shadow text-slate-500 border border-slate-200">
          No machines found for the selected status/search.
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded shadow border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Workstation ID</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Machine Name</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Machine Class</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Min Cap (kg)</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Max Cap (kg)</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {filteredData.map((item: any) => {
                const isInactive = item.status === 'INACTIVE' || !item.is_operational;
                const statusStyles: Record<string, string> = {
                  IDLE: 'bg-emerald-100 text-emerald-800',
                  RUNNING: 'bg-blue-100 text-blue-800 animate-pulse',
                  MAINTENANCE: 'bg-amber-100 text-amber-800',
                  INACTIVE: 'bg-slate-200 text-slate-700',
                };
                return (
                  <tr key={item.id} className={isInactive ? 'bg-slate-50 text-slate-400' : 'text-slate-800'}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">
                      <span className="font-mono text-blue-700 font-bold">{item.workstation_id}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.machine_name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.machine_class}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.min_capacity_kg}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800 font-medium">{item.max_capacity_kg}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <span className={`px-2.5 py-1 text-xs rounded-full font-semibold ${statusStyles[item.status] || 'bg-slate-100 text-slate-800'}`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-3">
                      {!isInactive ? (
                        <>
                          <Link
                            href={`/machines/${item.id}`}
                            className="text-blue-600 hover:text-blue-900 font-semibold"
                          >
                            Edit
                          </Link>
                          {item.status !== 'RUNNING' && (
                            <button
                              onClick={() => handleDeactivate(item.id, item.machine_name, item.status)}
                              className="text-amber-600 hover:text-amber-900 font-semibold cursor-pointer"
                            >
                              Deactivate
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          onClick={() => handleReactivate(item.id, item.machine_name)}
                          className="text-emerald-600 hover:text-emerald-900 font-semibold cursor-pointer"
                        >
                          Reactivate
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(item.id, item.machine_name)}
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
