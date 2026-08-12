/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";
import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';

export default function EditWeaverPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [formData, setFormData] = useState<any>({});
  const [codeValue, setCodeValue] = useState('');
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (id) {
      api.get(`/weavers/${id}`)
        .then((res: any) => {
          const data = res.data;
          setCodeValue(data['weaver_code'] || '');
          
          
          const initialForm: any = {};
          initialForm['weaver_name'] = data['weaver_name'] || '';
          initialForm['loom_type'] = data['loom_type'] || '';
          initialForm['city_cluster'] = data['city_cluster'] || '';
          initialForm['quality_rating'] = data['quality_rating'] || '';
          initialForm['specialties'] = data['specialties'] || '';
          initialForm['notes'] = data['notes'] || '';
          setFormData(initialForm);
        })
        .catch((err: any) => {
          setError(err.response?.data?.message || 'Failed to fetch details');
        })
        .finally(() => setLoading(false));
    }
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const payload = { ...formData };
      
      
      await api.put(`/weavers/${id}`, payload);
      router.push('/weavers');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setError(err.response.data?.message || 'Conflict / Optimistic Locking error: Record modified by another user.');
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed. Please check inputs.'));
      } else {
        setError(err.response?.data?.message || 'Failed to update record.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading details...</div>;
  }

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Edit weaver</h1>
        <Link href="/weavers" className="text-blue-600 hover:underline font-medium">Back to Weavers</Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded">
          <p className="font-semibold text-red-800">Error updating record:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded shadow border border-slate-200 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">weaver code (Read-Only)</label>
          <input
            type="text"
            value={codeValue}
            disabled
            readOnly
            className="w-full border border-slate-300 bg-slate-100 text-slate-600 rounded p-2 cursor-not-allowed font-mono"
          />
        </div>

        
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">weaver name *</label>
          <input
            type="text"
            name="weaver_name"
            value={formData['weaver_name'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">loom type *</label>
          <select
            name="loom_type"
            value={formData['loom_type'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          >
            <option value="">-- Select loom type --</option>
            <option value="RAPPIER">RAPPIER</option>
            <option value="AIRJET">AIRJET</option>
            <option value="WATERJET">WATERJET</option>
            <option value="PROJECTILE">PROJECTILE</option>
            <option value="SHUTTLE">SHUTTLE</option>
            <option value="AUTO_LOOM">AUTO_LOOM</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">city cluster *</label>
          <input
            type="text"
            name="city_cluster"
            value={formData['city_cluster'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">quality rating</label>
          <select
            name="quality_rating"
            value={formData['quality_rating'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            
          >
            <option value="">-- Select quality rating --</option>
            <option value="A+">A+</option>
            <option value="A">A</option>
            <option value="B+">B+</option>
            <option value="B">B</option>
            <option value="C">C</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">specialties</label>
          <input
            type="text"
            name="specialties"
            value={formData['specialties'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">notes</label>
          <input
            type="text"
            name="notes"
            value={formData['notes'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded p-2 focus:ring-blue-500 focus:border-blue-500"
            
          />
        </div>

        <div className="pt-4 flex gap-4">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-blue-600 text-white font-medium rounded hover:bg-blue-700 w-full disabled:opacity-50 transition"
          >
            {submitting ? 'Saving Changes...' : 'Update weaver'}
          </button>
          <Link
            href="/weavers"
            className="px-4 py-2 bg-slate-100 text-slate-700 font-medium rounded hover:bg-slate-200 text-center w-full transition border border-slate-300"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
