/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useState, useEffect, useMemo } from 'react';
import { api } from '@/lib/api';
import Link from 'next/link';
import { StatusFilter } from '@/components/ui/StatusFilter';

interface User {
  id: string;
  username: string;
  email: string;
  phone: string;
  role: string;
  is_active: boolean;
}

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const response = await api.get('/users');
      setUsers(response.data);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to fetch users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const counts = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.is_active !== false).length;
    const inactive = users.filter((u) => u.is_active === false).length;
    return { total, active, inactive };
  }, [users]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      // Status Filter
      if (statusFilter === 'ACTIVE' && u.is_active === false) return false;
      if (statusFilter === 'INACTIVE' && u.is_active !== false) return false;

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const uname = (u.username || '').toLowerCase();
        const email = (u.email || '').toLowerCase();
        const role = (u.role || '').toLowerCase();
        return uname.includes(q) || email.includes(q) || role.includes(q);
      }
      return true;
    });
  }, [users, statusFilter, searchQuery]);

  const handleToggleStatus = async (user: User) => {
    const nextState = !user.is_active;
    const actionText = nextState ? 'Reactivate' : 'Deactivate';
    if (!confirm(`${actionText} user "${user.username}"?`)) {
      return;
    }
    setError('');
    setActionSuccess('');
    try {
      await api.put(`/users/${user.id}`, { is_active: nextState });
      setActionSuccess(`User "${user.username}" ${nextState ? 'reactivated' : 'deactivated'} successfully.`);
      fetchUsers();
    } catch (err: any) {
      setError(err.response?.data?.message || `${actionText} failed.`);
    }
  };

  return (
    <div className="p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-slate-900">User Management</h1>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <StatusFilter
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: 'All', value: 'ALL', count: counts.total },
              { label: 'Active', value: 'ACTIVE', count: counts.active },
              { label: 'Inactive', value: 'INACTIVE', count: counts.inactive },
            ]}
          />
          <input
            type="text"
            placeholder="Search username, email, role..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 text-slate-900 bg-white rounded px-3 py-1.5 text-sm w-full sm:w-64 focus:ring-blue-500 focus:border-blue-500 shadow-sm"
          />
          <Link
            href="/users/new"
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium shadow-sm"
          >
            Add User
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
        <div className="p-8 text-center text-slate-500">Loading users...</div>
      ) : filteredUsers.length === 0 ? (
        <div className="p-8 text-center bg-white rounded shadow text-slate-500 border border-slate-200">
          No users found for the selected status/search.
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Username</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Email</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Phone</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Role</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {filteredUsers.map((user) => {
                const isActive = user.is_active !== false;
                return (
                  <tr key={user.id} className={!isActive ? 'bg-slate-50 text-slate-400' : 'text-slate-800'}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-900">{user.username}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700">{user.email || '—'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700">{user.phone || '—'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-blue-700">{user.role || 'UNASSIGNED'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <span className={`px-2.5 py-1 text-xs rounded-full font-semibold ${isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                        {isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-3">
                      <Link
                        href={`/users/${user.id}`}
                        className="text-blue-600 hover:text-blue-900 font-semibold"
                      >
                        Edit
                      </Link>
                      <button
                        onClick={() => handleToggleStatus(user)}
                        className={`font-semibold cursor-pointer ${isActive ? 'text-amber-600 hover:text-amber-900' : 'text-emerald-600 hover:text-emerald-900'}`}
                      >
                        {isActive ? 'Deactivate' : 'Reactivate'}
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
