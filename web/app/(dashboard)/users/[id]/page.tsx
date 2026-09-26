/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';
import { PermissionsSelector, Role } from '@/components/users/PermissionsSelector';

export default function EditUserPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [formData, setFormData] = useState({
    username: '',
    email: '',
    phone: '',
    role_id: '',
    password: '',
    is_active: true,
  });
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<string[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (id) {
      Promise.all([
        api.get(`/users/${id}`),
        api.get('/users/roles'),
      ])
        .then(([userRes, rolesRes]: [any, any]) => {
          const user = userRes.data;
          setFormData({
            username: user.username || '',
            email: user.email || '',
            phone: user.phone || '',
            role_id: user.role_id || '',
            password: '',
            is_active: user.is_active ?? true,
          });
          setSelectedPermissionIds(user.permission_ids || []);
          setRoles(rolesRes.data || []);
        })
        .catch((err: any) => {
          setError(err.response?.data?.message || 'Failed to fetch user details');
        })
        .finally(() => setLoading(false));
    }
  }, [id]);

  const handleRoleChange = (newRoleId: string) => {
    if (!newRoleId) {
      setFormData((prev) => ({ ...prev, role_id: '' }));
      return;
    }

    const newRole = roles.find((r) => r.id === newRoleId);
    const newDefaults = newRole?.default_permission_ids || [];

    // If role changed, show confirmation
    if (formData.role_id && formData.role_id !== newRoleId) {
      const confirmed = window.confirm(
        "Changing the role will reset permissions to the new role's default permissions. Continue?"
      );
      if (!confirmed) {
        return;
      }
    }

    setFormData((prev) => ({ ...prev, role_id: newRoleId }));
    setSelectedPermissionIds(newDefaults);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const payload: any = {
        username: formData.username,
        email: formData.email || undefined,
        phone: formData.phone || undefined,
        role_id: formData.role_id || undefined,
        is_active: formData.is_active,
        permission_ids: selectedPermissionIds,
      };

      if (formData.password) {
        payload.password = formData.password;
      }

      await api.put(`/users/${id}`, payload);
      router.push('/users');
    } catch (err: any) {
      if (err.response?.status === 403) {
        setError(err.response.data?.message || 'Forbidden: Cannot alter last active Mill Master.');
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed. Check inputs.'));
      } else {
        setError(err.response?.data?.message || 'Failed to update user.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (name === 'role_id') {
      handleRoleChange(value);
    } else if (type === 'checkbox') {
      setFormData({ ...formData, [name]: (e.target as HTMLInputElement).checked });
    } else {
      setFormData({ ...formData, [name]: value });
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading user details...</div>;
  }

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Edit User</h1>
        <Link href="/users" className="text-blue-600 hover:underline font-medium">Back to Users</Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded">
          <p className="font-semibold text-red-800">Error updating user:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-4 sm:p-6 rounded-lg shadow-sm border border-slate-200 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Username *</label>
            <input
              type="text"
              name="username"
              value={formData.username}
              onChange={handleChange}
              required
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Role</label>
            <select
              name="role_id"
              value={formData.role_id}
              onChange={handleChange}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">-- Select Role --</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">New Password (leave blank to keep current)</label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              minLength={8}
              placeholder="••••••••"
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Phone Number</label>
            <input
              type="text"
              name="phone"
              value={formData.phone}
              onChange={handleChange}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-2 pt-6">
            <input
              type="checkbox"
              id="is_active"
              name="is_active"
              checked={formData.is_active}
              onChange={handleChange}
              className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
            />
            <label htmlFor="is_active" className="text-sm font-medium text-slate-700 cursor-pointer">Account Active</label>
          </div>
        </div>

        {/* Permissions Section */}
        <PermissionsSelector
          roles={roles}
          selectedRoleId={formData.role_id}
          selectedPermissionIds={selectedPermissionIds}
          onChange={setSelectedPermissionIds}
          disabled={submitting}
        />

        <div className="pt-4 flex gap-4 border-t border-slate-200">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2.5 bg-blue-600 text-white font-semibold rounded-md hover:bg-blue-700 w-full disabled:opacity-50 transition cursor-pointer shadow-xs"
          >
            {submitting ? 'Saving Changes...' : 'Update User'}
          </button>
          <Link
            href="/users"
            className="px-4 py-2.5 bg-slate-100 text-slate-700 font-medium rounded-md hover:bg-slate-200 text-center w-full transition border border-slate-300"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
