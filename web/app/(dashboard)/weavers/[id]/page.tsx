/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";
import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';
import { X } from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';

const DEFAULT_LOOM_TYPES = [
  'RAPPIER',
  'AIRJET',
  'WATERJET',
  'PROJECTILE',
  'SHUTTLE',
  'AUTO_LOOM',
];

const DEFAULT_QUALITY_RATINGS = [
  'A+',
  'A',
  'B+',
  'B',
  'C',
];

export default function EditWeaverPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [formData, setFormData] = useState<any>({});
  const [loomTypes, setLoomTypes] = useState<string[]>(DEFAULT_LOOM_TYPES);
  const [qualityRatings, setQualityRatings] = useState<string[]>(DEFAULT_QUALITY_RATINGS);
  const [codeValue, setCodeValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Add New Loom Type Modal State
  const [showAddLoomTypeModal, setShowAddLoomTypeModal] = useState(false);
  const [newLoomTypeName, setNewLoomTypeName] = useState('');
  const [newLoomTypeDesc, setNewLoomTypeDesc] = useState('');
  const [newLoomTypeError, setNewLoomTypeError] = useState('');
  const [savingLoomType, setSavingLoomType] = useState(false);

  // Add New Quality Rating Modal State
  const [showAddQualityRatingModal, setShowAddQualityRatingModal] = useState(false);
  const [newQualityRatingName, setNewQualityRatingName] = useState('');
  const [newQualityRatingDesc, setNewQualityRatingDesc] = useState('');
  const [newQualityRatingError, setNewQualityRatingError] = useState('');
  const [savingQualityRating, setSavingQualityRating] = useState(false);

  const loadLoomTypes = useCallback(async () => {
    try {
      const res = await api.get('/weavers/loom-types');
      if (Array.isArray(res.data) && res.data.length > 0) {
        const names = res.data.map((item: any) => item.type_name || item.name || item).filter(Boolean);
        setLoomTypes(Array.from(new Set([...DEFAULT_LOOM_TYPES, ...names])));
      }
    } catch {
      // Keep default loom types if endpoint fails
    }
  }, []);

  const loadQualityRatings = useCallback(async () => {
    try {
      const res = await api.get('/weavers/quality-ratings');
      if (Array.isArray(res.data) && res.data.length > 0) {
        const names = res.data.map((item: any) => item.rating_name || item.name || item).filter(Boolean);
        setQualityRatings(Array.from(new Set([...DEFAULT_QUALITY_RATINGS, ...names])));
      }
    } catch {
      // Keep default ratings if endpoint fails
    }
  }, []);

  useEffect(() => {
    loadLoomTypes();
    loadQualityRatings();
  }, [loadLoomTypes, loadQualityRatings]);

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

          if (data['loom_type']) {
            setLoomTypes((prev) => Array.from(new Set([...prev, data['loom_type']])));
          }
          if (data['quality_rating']) {
            setQualityRatings((prev) => Array.from(new Set([...prev, data['quality_rating']])));
          }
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

  // Loom Type Modal Handlers
  const handleSaveNewLoomType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLoomTypeName.trim()) {
      setNewLoomTypeError('Loom type name cannot be empty.');
      return;
    }
    setSavingLoomType(true);
    setNewLoomTypeError('');

    try {
      const res = await api.post('/weavers/loom-types', {
        type_name: newLoomTypeName.trim(),
        description: newLoomTypeDesc.trim() || undefined,
      });
      const createdName = res.data?.type_name || newLoomTypeName.trim().toUpperCase().replace(/\s+/g, '_');
      setLoomTypes((prev) => Array.from(new Set([...prev, createdName])));
      setFormData((prev: any) => ({ ...prev, loom_type: createdName }));
      setShowAddLoomTypeModal(false);
      setNewLoomTypeName('');
      setNewLoomTypeDesc('');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setNewLoomTypeError(err.response.data?.message || `Loom type "${newLoomTypeName.trim().toUpperCase()}" already exists.`);
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setNewLoomTypeError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed.'));
      } else {
        setNewLoomTypeError(err.response?.data?.message || 'Failed to save loom type.');
      }
    } finally {
      setSavingLoomType(false);
    }
  };

  const handleCancelNewLoomType = () => {
    setShowAddLoomTypeModal(false);
    setNewLoomTypeName('');
    setNewLoomTypeDesc('');
    setNewLoomTypeError('');
  };

  // Quality Rating Modal Handlers
  const handleSaveNewQualityRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQualityRatingName.trim()) {
      setNewQualityRatingError('Quality rating name cannot be empty.');
      return;
    }
    setSavingQualityRating(true);
    setNewQualityRatingError('');

    try {
      const res = await api.post('/weavers/quality-ratings', {
        rating_name: newQualityRatingName.trim(),
        description: newQualityRatingDesc.trim() || undefined,
      });
      const createdName = res.data?.rating_name || newQualityRatingName.trim();
      setQualityRatings((prev) => Array.from(new Set([...prev, createdName])));
      setFormData((prev: any) => ({ ...prev, quality_rating: createdName }));
      setShowAddQualityRatingModal(false);
      setNewQualityRatingName('');
      setNewQualityRatingDesc('');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setNewQualityRatingError(err.response.data?.message || `Quality rating "${newQualityRatingName.trim()}" already exists.`);
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setNewQualityRatingError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed.'));
      } else {
        setNewQualityRatingError(err.response?.data?.message || 'Failed to save quality rating.');
      }
    } finally {
      setSavingQualityRating(false);
    }
  };

  const handleCancelNewQualityRating = () => {
    setShowAddQualityRatingModal(false);
    setNewQualityRatingName('');
    setNewQualityRatingDesc('');
    setNewQualityRatingError('');
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading details...</div>;
  }

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Edit Weaver</h1>
        <Link href="/weavers" className="text-blue-600 hover:underline font-medium">Back to Weavers</Link>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">
          <p className="font-semibold text-red-800">Error updating record:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-4 sm:p-6 rounded-xl shadow-xs border border-slate-200 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">weaver code (Read-Only)</label>
          <input
            type="text"
            value={codeValue}
            disabled
            readOnly
            className="w-full border border-slate-300 bg-slate-100 text-slate-600 rounded-lg p-2.5 cursor-not-allowed font-mono text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">weaver name *</label>
          <input
            type="text"
            name="weaver_name"
            value={formData['weaver_name'] || ''}
            onChange={handleChange}
            placeholder="e.g. Acme Weaving Mills"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>

        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700 capitalize">loom type</label>
            <AddNewButton
              onAddNew={() => {
                setNewLoomTypeError('');
                setNewLoomTypeName('');
                setNewLoomTypeDesc('');
                setShowAddLoomTypeModal(true);
              }}
              allowedRoles={['MILL_MASTER', 'GATE_CLERK', 'PRODUCTION_PLANNER']}
              label="+ Add New Loom Type"
            />
          </div>
          <select
            name="loom_type"
            value={formData['loom_type'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="">-- Select loom type --</option>
            {loomTypes.map((lt) => (
              <option key={lt} value={lt}>
                {lt}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">city cluster</label>
          <input
            type="text"
            name="city_cluster"
            value={formData['city_cluster'] || ''}
            onChange={handleChange}
            placeholder="e.g. Surat, Bhiwandi, Ichalkaranji"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700 capitalize">quality rating</label>
            <AddNewButton
              onAddNew={() => {
                setNewQualityRatingError('');
                setNewQualityRatingName('');
                setNewQualityRatingDesc('');
                setShowAddQualityRatingModal(true);
              }}
              allowedRoles={['MILL_MASTER', 'GATE_CLERK', 'PRODUCTION_PLANNER']}
              label="+ Add New Quality Rating"
            />
          </div>
          <select
            name="quality_rating"
            value={formData['quality_rating'] || ''}
            onChange={handleChange}
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="">-- Select quality rating --</option>
            {qualityRatings.map((qr) => (
              <option key={qr} value={qr}>
                {qr}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">specialties</label>
          <input
            type="text"
            name="specialties"
            value={formData['specialties'] || ''}
            onChange={handleChange}
            placeholder="e.g. Cotton Voile, Rayon, Jacquard"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1 capitalize">notes</label>
          <input
            type="text"
            name="notes"
            value={formData['notes'] || ''}
            onChange={handleChange}
            placeholder="e.g. Preferred delivery in morning batches"
            className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        <div className="pt-4 flex flex-col-reverse sm:flex-row gap-3 sm:gap-4">
          <Link
            href="/weavers"
            className="px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 shadow-2xs text-center w-full transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-xs w-full disabled:opacity-50 transition"
          >
            {submitting ? 'Saving Changes...' : 'Update Weaver'}
          </button>
        </div>
      </form>

      {/* Modal: Add New Loom Type */}
      {showAddLoomTypeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <h2 className="text-lg font-bold text-slate-900">New Loom Type</h2>
              <button
                type="button"
                onClick={handleCancelNewLoomType}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {newLoomTypeError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
                {newLoomTypeError}
              </div>
            )}

            <form onSubmit={handleSaveNewLoomType} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Loom Type Name *
                </label>
                <input
                  type="text"
                  value={newLoomTypeName}
                  onChange={(e) => setNewLoomTypeName(e.target.value)}
                  placeholder="e.g. AIRJET, WATERJET, ELECTRONIC_JACQUARD"
                  autoFocus
                  required
                  maxLength={64}
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={newLoomTypeDesc}
                  onChange={(e) => setNewLoomTypeDesc(e.target.value)}
                  placeholder="e.g. High-speed electronic shedding motion"
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCancelNewLoomType}
                  className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 text-xs sm:text-sm transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingLoomType || !newLoomTypeName.trim()}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs sm:text-sm shadow-xs transition disabled:opacity-50"
                >
                  {savingLoomType ? 'Saving...' : 'Save Loom Type'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add New Quality Rating */}
      {showAddQualityRatingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <h2 className="text-lg font-bold text-slate-900">New Quality Rating</h2>
              <button
                type="button"
                onClick={handleCancelNewQualityRating}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {newQualityRatingError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
                {newQualityRatingError}
              </div>
            )}

            <form onSubmit={handleSaveNewQualityRating} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Quality Rating Grade / Name *
                </label>
                <input
                  type="text"
                  value={newQualityRatingName}
                  onChange={(e) => setNewQualityRatingName(e.target.value)}
                  placeholder="e.g. A++, AAA, Tier 1, Premium"
                  autoFocus
                  required
                  maxLength={32}
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={newQualityRatingDesc}
                  onChange={(e) => setNewQualityRatingDesc(e.target.value)}
                  placeholder="e.g. Zero-defect certified weaving"
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCancelNewQualityRating}
                  className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 text-xs sm:text-sm transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQualityRating || !newQualityRatingName.trim()}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs sm:text-sm shadow-xs transition disabled:opacity-50"
                >
                  {savingQualityRating ? 'Saving...' : 'Save Quality Rating'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
