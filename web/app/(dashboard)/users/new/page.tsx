/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';
import { PermissionsSelector, Role } from '@/components/users/PermissionsSelector';

function NewUserContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get('returnUrl');
  const targetKey = searchParams.get('targetKey');

  const [formData, setFormData] = useState({
    username: '',
    password: '',
    email: '',
    phone: '',
    role_id: '',
  });
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<string[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loadingRoles, setLoadingRoles] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/users/roles')
      .then((res: any) => {
        setRoles(res.data || []);
      })
      .catch((err: any) => {
        console.error('Failed to load roles', err);
      })
      .finally(() => setLoadingRoles(false));
  }, []);

  const handleRoleChange = (newRoleId: string) => {
    if (!newRoleId) {
      setFormData((prev) => ({ ...prev, role_id: '' }));
      return;
    }

    const newRole = roles.find((r) => r.id === newRoleId);
    const newDefaults = newRole?.default_permission_ids || [];

    // If a role was already chosen and permissions were populated/customized, ask confirmation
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
        password: formData.password,
        email: formData.email || undefined,
        phone: formData.phone || undefined,
        role_id: formData.role_id || undefined,
        permission_ids: selectedPermissionIds,
      };

      const res = await api.post('/users', payload);
      if (returnUrl) {
        const delim = returnUrl.includes('?') ? '&' : '?';
        router.push(
          `${returnUrl}${delim}created_entity_id=${res.data.id}&target_key=${encodeURIComponent(targetKey || '')}`
        );
      } else {
        router.push('/users');
      }
    } catch (err: any) {
      if (err.response?.status === 409) {
        setError('Conflict: Username already exists.');
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed. Password must be at least 8 characters.'));
      } else {
        setError(err.response?.data?.message || 'Failed to create user.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    if (e.target.name === 'role_id') {
      handleRoleChange(e.target.value);
    } else {
      setFormData({ ...formData, [e.target.name]: e.target.value });
    }
  };

  const cancelHref = returnUrl || '/users';

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Add New User</h1>
        <Link href={cancelHref} className="text-blue-600 hover:underline font-medium">
          {returnUrl ? '← Return to Form' : 'Back to Users'}
        </Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded">
          <p className="font-semibold text-red-800">Error creating user:</p>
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
            <label className="block text-sm font-medium text-slate-700 mb-1">Password (min 8 chars) *</label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              required
              minLength={8}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Role *</label>
            {loadingRoles ? (
              <div className="text-sm text-slate-500">Loading roles...</div>
            ) : (
              <select
                name="role_id"
                value={formData.role_id}
                onChange={handleChange}
                required
                className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">-- Select Role --</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.code})
                  </option>
                ))}
              </select>
            )}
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

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-1">Phone Number</label>
            <input
              type="text"
              name="phone"
              value={formData.phone}
              onChange={handleChange}
              className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            />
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
            {submitting ? 'Creating User...' : 'Create User'}
          </button>
          <Link
            href={cancelHref}
            className="px-4 py-2.5 bg-slate-100 text-slate-700 font-medium rounded-md hover:bg-slate-200 text-center w-full transition border border-slate-300"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}

export default function NewUserPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading form...</div>}>
      <NewUserContent />
    </Suspense>
  );
}
