/* eslint-disable */
'use client';

import { useState, useEffect, Suspense, useCallback } from 'react';
import { api } from '@/lib/api';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';

interface ProgramFormState {
  selectedLotId: string;
  formData: {
    shade_split_id: string;
    recipe_id: string;
    assigned_shade_meters: string;
    expected_completion_date: string;
    priority: number;
  };
}

function NewProgramContent() {
  const [lots, setLots] = useState<any[]>([]);
  const [selectedLotId, setSelectedLotId] = useState('');
  const [shadeSplits, setShadeSplits] = useState<any[]>([]);
  const [loadingSplits, setLoadingSplits] = useState(false);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [formData, setFormData] = useState({
    shade_split_id: '',
    recipe_id: '',
    assigned_shade_meters: '',
    expected_completion_date: '',
    priority: 0,
  });
  const [error, setError] = useState('');
  const router = useRouter();

  const handleRestore = useCallback((restored: ProgramFormState) => {
    if (restored.selectedLotId) {
      setSelectedLotId(restored.selectedLotId);
      handleLotChange(restored.selectedLotId);
    }
    if (restored.formData) {
      setFormData(restored.formData);
    }
  }, []);

  const { navigateToCreate } = useFormStatePreservation<ProgramFormState>({
    formKey: 'program_new',
    onRestore: handleRestore,
  });

  const getCurrentFormState = (): ProgramFormState => ({
    selectedLotId,
    formData,
  });

  const loadInitialData = useCallback(() => {
    api.get('/inward-lots')
      .then((res) => setLots(res.data || []))
      .catch(console.error);

    api.get('/recipes')
      .then((res) => setRecipes(res.data || []))
      .catch(console.error);
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const handleLotChange = async (lotId: string) => {
    setSelectedLotId(lotId);
    setFormData((prev) => ({ ...prev, shade_split_id: '' }));
    setShadeSplits([]);

    if (!lotId) return;

    try {
      setLoadingSplits(true);
      const res = await api.get(`/inward-lots/${lotId}/shade-splits`);
      setShadeSplits(res.data || []);
    } catch (err) {
      console.error(err);
      setError('Failed to load shade splits for the selected lot.');
    } finally {
      setLoadingSplits(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/programs', formData);
      router.push('/programs');
    } catch (err: any) {
      if (err.response?.data?.message) {
        setError(Array.isArray(err.response.data.message) ? err.response.data.message.join(', ') : err.response.data.message);
      } else {
        setError('An error occurred while creating the program.');
      }
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">New Program</h1>
          <p className="text-sm text-slate-500 mt-1">Allocate shade split meters to an approved master recipe</p>
        </div>
        <Link href="/programs" className="text-blue-600 hover:underline font-medium text-sm">
          Back to Programs
        </Link>
      </div>

      {error && <div className="bg-red-50 text-red-600 p-4 rounded border border-red-200 text-sm">{error}</div>}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow border border-slate-200 space-y-4">
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700">Inward Lot</label>
            <AddNewButton
              onAddNew={() => navigateToCreate('/inward/new', 'selectedLotId', getCurrentFormState())}
              allowedRoles={['MILL_MASTER', 'GATE_CLERK']}
            />
          </div>
          <select 
            required
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white"
            value={selectedLotId}
            onChange={(e) => handleLotChange(e.target.value)}
          >
            <option value="">Select an inward lot...</option>
            {lots.map((lot: any) => (
              <option key={lot.id} value={lot.id}>
                {lot.lot_id} ({lot.inward_type}) - Total: {parseFloat(lot.total_received_meters).toLocaleString()}m
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Shade Split {loadingSplits && <span className="text-xs text-blue-600 font-normal ml-2">Loading splits...</span>}
          </label>
          <select 
            required
            disabled={!selectedLotId || loadingSplits}
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white disabled:bg-slate-100 disabled:text-slate-400"
            value={formData.shade_split_id}
            onChange={e => setFormData({ ...formData, shade_split_id: e.target.value })}
          >
            <option value="">
              {!selectedLotId ? 'Select an inward lot first...' : shadeSplits.length === 0 ? 'No shade splits found for this lot' : 'Select a shade split...'}
            </option>
            {shadeSplits.map((ss: any) => (
              <option key={ss.id} value={ss.id}>
                {ss.shade_code} - Remaining: {parseFloat(ss.remaining_meters).toLocaleString()}m
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700">Recipe</label>
            <AddNewButton
              onAddNew={() => navigateToCreate('/lab/new', 'formData.recipe_id', getCurrentFormState())}
              allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER']}
              label="+ Add New (Lab Trial)"
            />
          </div>
          <select 
            required
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white"
            value={formData.recipe_id}
            onChange={e => setFormData({ ...formData, recipe_id: e.target.value })}
          >
            <option value="">Select an active recipe...</option>
            {recipes.filter((r: any) => r.status === 'ACTIVE').map((r: any) => (
              <option key={r.id} value={r.id}>{r.recipe_id} (Rev {r.revision_no})</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Assigned Meters</label>
          <input 
            type="number"
            step="0.001"
            required
            min="0.001"
            className="w-full border rounded p-2 text-slate-900 bg-white"
            value={formData.assigned_shade_meters}
            onChange={e => setFormData({ ...formData, assigned_shade_meters: e.target.value })}
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Expected Completion Date</label>
          <input 
            type="datetime-local"
            required
            className="w-full border rounded p-2 text-slate-900 bg-white"
            value={formData.expected_completion_date}
            onChange={e => setFormData({ ...formData, expected_completion_date: e.target.value })}
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Priority (Higher = Sooner)</label>
          <input 
            type="number"
            className="w-full border rounded p-2 text-slate-900 bg-white"
            value={formData.priority}
            onChange={e => setFormData({ ...formData, priority: parseInt(e.target.value) || 0 })}
          />
        </div>

        <button 
          type="submit"
          className="w-full bg-blue-600 text-white font-bold p-3 rounded hover:bg-blue-700 transition"
        >
          Create Program
        </button>
      </form>
    </div>
  );
}

export default function NewProgramPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading program form...</div>}>
      <NewProgramContent />
    </Suspense>
  );
}
