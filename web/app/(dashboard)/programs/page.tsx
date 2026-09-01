/* eslint-disable */
'use client';

import { useState, useEffect, useMemo } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/AuthContext';
import { StatusFilter } from '@/components/ui/StatusFilter';

export default function ProgramsPage() {
  const { user } = useAuth();
  const [programs, setPrograms] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const canManage = user && ['MILL_MASTER', 'PRODUCTION_PLANNER'].includes(user.role);

  useEffect(() => {
    fetchPrograms();
  }, []);

  const fetchPrograms = async () => {
    try {
      setLoading(true);
      const res = await api.get('/programs');
      setPrograms(res.data);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load programs');
    } finally {
      setLoading(false);
    }
  };

  const counts = useMemo(() => {
    const total = programs.length;
    const pendingAllotment = programs.filter((p) => p.status === 'PENDING_ALLOTMENT').length;
    const inProgress = programs.filter((p) => p.status === 'IN_PROGRESS').length;
    const pendingRecipe = programs.filter((p) => p.status === 'PENDING_RECIPE_APPROVAL').length;
    const pendingQC = programs.filter((p) => p.status === 'PENDING_QC').length;
    const completed = programs.filter((p) => p.status === 'COMPLETED').length;
    return { total, pendingAllotment, inProgress, pendingRecipe, pendingQC, completed };
  }, [programs]);

  const filteredPrograms = useMemo(() => {
    return programs.filter((item: any) => {
      // Status filter
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;

      // Search Query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const progVal = (item.program_id || '').toString().toLowerCase();
        const lotVal = (item.lot_id || '').toString().toLowerCase();
        return progVal.includes(query) || lotVal.includes(query);
      }
      return true;
    });
  }, [programs, statusFilter, searchQuery]);

  const handleDelete = async (id: string, code: string) => {
    if (!confirm(`Permanently delete Production Program "${code}"?\n\nOnly unstarted programs in PENDING_ALLOTMENT or PENDING_RECIPE_APPROVAL with zero execution history can be deleted. Allocated meters will be restored.`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.delete(`/programs/${id}`);
      setActionSuccess(`Program "${code}" deleted successfully and shade split meters restored.`);
      fetchPrograms();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Deletion failed.');
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Production Programs</h1>
          <p className="text-sm text-slate-500 mt-1">Track fabric production programs, allocated whole rolls/meters, and step routes</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          {canManage && (
            <Link
              href="/programs/new"
              className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2 rounded shadow-sm transition"
            >
              + Add New Program
            </Link>
          )}
          <StatusFilter
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: 'All', value: 'ALL', count: programs.length },
              { label: 'Pending Allotment', value: 'PENDING_ALLOTMENT', count: programs.filter((p) => p.status === 'PENDING_ALLOTMENT').length },
              { label: 'In Progress', value: 'IN_PROGRESS', count: programs.filter((p) => p.status === 'IN_PROGRESS').length },
              { label: 'Pending Recipe', value: 'PENDING_RECIPE_APPROVAL', count: programs.filter((p) => p.status === 'PENDING_RECIPE_APPROVAL').length },
              { label: 'Pending QC', value: 'PENDING_QC', count: programs.filter((p) => p.status === 'PENDING_QC').length },
              { label: 'QC Hold', value: 'QC_HOLD', count: programs.filter((p) => p.status === 'QC_HOLD').length },
              { label: 'Rework', value: 'REWORK', count: programs.filter((p) => p.status === 'REWORK').length },
              { label: 'Final Inspection', value: 'FINAL_INSPECTION', count: programs.filter((p) => p.status === 'FINAL_INSPECTION').length },
              { label: 'Completed', value: 'COMPLETED', count: programs.filter((p) => p.status === 'COMPLETED').length },
              { label: 'Blocked', value: 'BLOCKED', count: programs.filter((p) => p.status === 'BLOCKED').length },
            ]}
          />
          <input
            type="text"
            placeholder="Search program ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm w-full sm:w-64 focus:ring-blue-500 focus:border-blue-500 shadow-sm"
          />
        </div>
      </div>

      {actionSuccess && (
        <div className="p-4 bg-emerald-50 text-emerald-800 rounded border border-emerald-200 flex justify-between items-center text-sm font-medium">
          <span>{actionSuccess}</span>
          <button onClick={() => setActionSuccess('')} className="text-emerald-600 hover:text-emerald-900 font-bold ml-4">✕</button>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 text-red-700 rounded border border-red-200 flex justify-between items-center text-sm font-medium">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-red-600 hover:text-red-900 font-bold ml-4">✕</button>
        </div>
      )}

      <div className="bg-white rounded-lg shadow overflow-hidden border border-slate-200">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-100 border-b">
              <th className="p-4 font-medium text-slate-700">Program ID</th>
              <th className="p-4 font-medium text-slate-700">Rolls / Quantity</th>
              <th className="p-4 font-medium text-slate-700">Expected Completion</th>
              <th className="p-4 font-medium text-slate-700">Status</th>
              <th className="p-4 font-medium text-slate-700 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading ? (
              [1, 2, 3, 4].map((i) => (
                <tr key={i} className="animate-pulse">
                  <td className="p-4"><div className="h-4 bg-slate-200 rounded w-28"></div></td>
                  <td className="p-4"><div className="h-4 bg-slate-200 rounded w-16"></div></td>
                  <td className="p-4"><div className="h-4 bg-slate-200 rounded w-24"></div></td>
                  <td className="p-4"><div className="h-6 bg-slate-100 rounded w-28"></div></td>
                  <td className="p-4"><div className="h-4 bg-slate-200 rounded w-12 ml-auto"></div></td>
                </tr>
              ))
            ) : filteredPrograms.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6 text-center text-slate-500">No programs found for the selected status/search.</td>
              </tr>
            ) : (
              filteredPrograms.map((program: any) => {
                const canDeleteThis = canManage && (program.status === 'PENDING_ALLOTMENT' || program.status === 'PENDING_RECIPE_APPROVAL');
                return (
                  <tr key={program.id} className="hover:bg-slate-50">
                    <td className="p-4 font-medium">
                      <span className="font-mono text-blue-700 font-bold">{program.program_id}</span>
                    </td>
                    <td className="p-4 font-semibold text-slate-900">
                      <div className="flex flex-col">
                        {program.number_of_rolls && (
                          <span className="text-blue-700 font-bold">{program.number_of_rolls} Rolls</span>
                        )}
                        <span className="text-xs text-slate-600 font-mono">
                          {program.meters_used
                            ? `${parseFloat(program.meters_used).toLocaleString(undefined, { minimumFractionDigits: 1 })} m`
                            : program.assigned_shade_meters
                            ? `${parseFloat(program.assigned_shade_meters).toLocaleString(undefined, { minimumFractionDigits: 1 })} m`
                            : '-'}
                        </span>
                      </div>
                    </td>
                    <td className="p-4 text-slate-600">{new Date(program.expected_completion_date).toLocaleDateString()}</td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded text-xs font-semibold ${
                        program.status === 'PENDING_RECIPE_APPROVAL'
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : program.status === 'BLOCKED'
                          ? 'bg-red-100 text-red-800 border border-red-300'
                          : program.status === 'PENDING_ALLOTMENT'
                          ? 'bg-blue-100 text-blue-800'
                          : program.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-indigo-100 text-indigo-800'
                      }`}>
                        {program.status}
                      </span>
                    </td>
                    <td className="p-4 text-right space-x-3">
                      <Link href={`/programs/${program.id}`} className="text-blue-600 hover:text-blue-900 font-semibold">
                        View
                      </Link>
                      {canDeleteThis && (
                        <button
                          onClick={() => handleDelete(program.id, program.program_id)}
                          className="text-red-600 hover:text-red-900 font-semibold cursor-pointer"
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
      </div>
    </div>
  );
}
