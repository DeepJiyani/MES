/* eslint-disable */
'use client';

import { useState, useEffect, Suspense, useCallback, useMemo } from 'react';
import { api } from '@/lib/api';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';
import { Layers } from 'lucide-react';

interface ProgramFormState {
  customerId: string;
  weaverId: string;
  qualityId: string;
  selectedLotId: string;
  formData: {
    recipe_id: string;
    number_of_rolls: string;
    meters_used: string;
    expected_completion_date: string;
    priority: number;
  };
}

function NewProgramContent() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [weavers, setWeavers] = useState<any[]>([]);
  const [qualities, setQualities] = useState<any[]>([]);
  const [lots, setLots] = useState<any[]>([]);
  const [recipes, setRecipes] = useState<any[]>([]);

  const [customerId, setCustomerId] = useState('');
  const [weaverId, setWeaverId] = useState('');
  const [qualityId, setQualityId] = useState('');
  const [selectedLotId, setSelectedLotId] = useState('');
  const [availableRollsData, setAvailableRollsData] = useState<{ total_rolls: number; available_rolls: number; allocated_rolls: number; total_received_meters?: string; remaining_meters?: string } | null>(null);
  const [loadingRolls, setLoadingRolls] = useState(false);
  const [loadingLots, setLoadingLots] = useState(false);
  const [formData, setFormData] = useState({
    recipe_id: '',
    number_of_rolls: '',
    meters_used: '',
    expected_completion_date: '',
    priority: 0,
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();

  const handleRestore = useCallback((restored: ProgramFormState) => {
    if (restored.customerId !== undefined) setCustomerId(restored.customerId);
    if (restored.weaverId !== undefined) setWeaverId(restored.weaverId);
    if (restored.qualityId !== undefined) setQualityId(restored.qualityId);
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
    customerId,
    weaverId,
    qualityId,
    selectedLotId,
    formData,
  });

  const loadInitialData = useCallback(() => {
    Promise.all([
      api.get('/customers?all=true').catch(() => ({ data: [] })),
      api.get('/weavers?all=true').catch(() => ({ data: [] })),
      api.get('/qualities?all=true').catch(() => ({ data: [] })),
      api.get('/recipes?all=true').catch(() => ({ data: [] })),
    ])
      .then(([cRes, wRes, qRes, rRes]: any) => {
        const getList = (r: any) => (Array.isArray(r?.data) ? r.data : (r?.data?.data || []));
        setCustomers(getList(cRes).filter((c: any) => c.is_active !== false));
        setWeavers(getList(wRes).filter((w: any) => w.is_active !== false));
        setQualities(getList(qRes).filter((q: any) => q.is_active !== false));
        setRecipes(getList(rRes));
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Dynamic Fabric Quality Filtering:
  // - If Customer is selected: show all GLOBAL qualities + CUSTOMER_SPECIFIC qualities assigned to this customer.
  // - If no Customer is selected: show only GLOBAL qualities.
  const filteredQualities = useMemo(() => {
    return qualities.filter((q: any) => {
      if (!customerId) {
        return q.customer_scope !== 'CUSTOMER_SPECIFIC';
      }
      if (q.customer_scope === 'CUSTOMER_SPECIFIC') {
        const assignedIds = Array.isArray(q.customer_ids) ? q.customer_ids : [];
        return assignedIds.includes(customerId);
      }
      return true; // GLOBAL
    });
  }, [qualities, customerId]);

  // Clear selected quality if it is no longer available for the newly selected customer
  useEffect(() => {
    if (qualityId) {
      const isValid = filteredQualities.some((q: any) => q.id === qualityId);
      if (!isValid) {
        setQualityId('');
      }
    }
  }, [filteredQualities, qualityId]);

  // Fetch lots dynamically when Customer + Quality + optional Weaver change
  useEffect(() => {
    if (!customerId || !qualityId) {
      setLots([]);
      setSelectedLotId('');
      setAvailableRollsData(null);
      setFormData((prev) => ({ ...prev, number_of_rolls: '', meters_used: '' }));
      return;
    }

    setLoadingLots(true);
    api.get('/inward-lots', {
      params: {
        customer_id: customerId,
        quality_id: qualityId,
        weaver_id: weaverId || undefined,
        all: 'true',
      },
    })
      .then((res) => {
        const rawLots: any[] = Array.isArray(res.data) ? res.data : (res.data?.data || []);
        const selectableLots: any[] = [];
        for (const lot of rawLots) {
          if (lot.children && lot.children.length > 0) {
            for (const child of lot.children) {
              selectableLots.push({
                ...child,
                parent_code: lot.lot_id,
                customer_name: lot.customer_name,
                customer_id: lot.customer_id,
                weaver_name: lot.weaver_name,
                weaver_id: lot.weaver_id,
              });
            }
          } else if (lot.quality_id) {
            selectableLots.push(lot);
          }
        }

        // Strict filter to guarantee Customer + Quality + optional Weaver
        const matchedLots = selectableLots.filter((l) => {
          const custMatch = l.customer_id === customerId;
          const qualMatch = l.quality_id === qualityId;
          const weavMatch = weaverId ? l.weaver_id === weaverId : true;
          return custMatch && qualMatch && weavMatch;
        });

        setLots(matchedLots);

        // Clear previously selected lot if it no longer matches new combination
        setSelectedLotId((prev) => {
          if (prev && !matchedLots.some((l) => l.id === prev)) {
            setAvailableRollsData(null);
            setFormData((f) => ({ ...f, number_of_rolls: '', meters_used: '' }));
            return '';
          }
          return prev;
        });
      })
      .catch((err) => {
        console.error('Failed to load matching lots:', err);
        setLots([]);
        setSelectedLotId('');
        setAvailableRollsData(null);
        setFormData((prev) => ({ ...prev, number_of_rolls: '', meters_used: '' }));
      })
      .finally(() => {
        setLoadingLots(false);
      });
  }, [customerId, qualityId, weaverId]);

  // Dynamic Recipe Filtering based on Customer + Quality + optional Weaver
  const filteredRecipes = useMemo(() => {
    if (!customerId || !qualityId) {
      return [];
    }
    return recipes.filter((r: any) => {
      const isApproved = r.status === 'ACTIVE' || r.status === 'APPROVED';
      if (!isApproved) return false;

      // Customer match (Required)
      if (r.customer_id !== customerId) return false;

      // Quality match (Required)
      if (r.quality_id !== qualityId) return false;

      // Weaver match (Optional: only applies if weaverId is selected)
      if (weaverId && r.weaver_id !== weaverId) return false;

      return true;
    });
  }, [recipes, customerId, qualityId, weaverId]);

  // Clear previously selected recipe if it becomes invalid under new filters
  useEffect(() => {
    if (formData.recipe_id) {
      const isValid = filteredRecipes.some((r: any) => r.id === formData.recipe_id);
      if (!isValid) {
        setFormData((prev) => ({ ...prev, recipe_id: '' }));
      }
    }
  }, [filteredRecipes, formData.recipe_id]);

  const handleLotChange = async (lotId: string) => {
    setSelectedLotId(lotId);
    setAvailableRollsData(null);
    setFormData((prev) => ({ ...prev, number_of_rolls: '', meters_used: '' }));

    if (!lotId) return;

    try {
      setLoadingRolls(true);
      const res = await api.get(`/inward-lots/${lotId}/available-rolls`);
      setAvailableRollsData(res.data || null);
    } catch (err) {
      console.error(err);
      setError('Failed to load available rolls for the selected lot.');
    } finally {
      setLoadingRolls(false);
    }
  };

  const handleRollsChange = (val: string) => {
    const rolls = parseInt(val, 10);
    const maxAvailable = availableRollsData?.available_rolls || 0;
    const remMeters = availableRollsData?.remaining_meters || '';

    if (!isNaN(rolls) && rolls === maxAvailable && maxAvailable > 0 && remMeters) {
      // If user inputs all available rolls, auto-fill Meters Used with remaining meters
      setFormData((prev) => ({
        ...prev,
        number_of_rolls: val,
        meters_used: remMeters,
      }));
    } else {
      // If user enters fewer rolls, do NOT calculate meters; keep existing or user-entered value
      setFormData((prev) => ({
        ...prev,
        number_of_rolls: val,
      }));
    }
  };

  const handleMaxRolls = () => {
    if (!availableRollsData || availableRollsData.available_rolls <= 0) return;
    const maxAvailable = availableRollsData.available_rolls;
    const remMeters = availableRollsData.remaining_meters || '';
    setFormData((prev) => ({
      ...prev,
      number_of_rolls: maxAvailable.toString(),
      meters_used: remMeters,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!customerId) {
      setError('Please select a Customer.');
      return;
    }

    if (!qualityId) {
      setError('Please select a Fabric Quality.');
      return;
    }

    if (!selectedLotId) {
      setError('Please select an Inward Lot.');
      return;
    }

    if (!formData.recipe_id) {
      setError('Please select a Recipe / Lab Trial.');
      return;
    }

    const rollsCount = parseInt(formData.number_of_rolls, 10);
    if (isNaN(rollsCount) || rollsCount <= 0) {
      setError('Please enter a valid positive number of rolls/Takas to use.');
      return;
    }

    if (availableRollsData && availableRollsData.available_rolls === 0) {
      setError('No rolls available for allocation.');
      return;
    }

    if (availableRollsData && rollsCount > availableRollsData.available_rolls) {
      setError(`Cannot allocate ${rollsCount} rolls. Only ${availableRollsData.available_rolls} rolls are currently available for this lot.`);
      return;
    }

    const metersUsed = parseFloat(formData.meters_used);
    if (isNaN(metersUsed) || metersUsed <= 0) {
      setError('Please enter a valid positive quantity for Meters Used.');
      return;
    }

    const remainingMeters = availableRollsData?.remaining_meters ? parseFloat(availableRollsData.remaining_meters) : Infinity;
    if (metersUsed > remainingMeters) {
      setError(`Entered meters (${metersUsed} m) exceed remaining available meters for this lot (${remainingMeters} m).`);
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/programs/direct', {
        lot_id: selectedLotId,
        recipe_id: formData.recipe_id,
        customer_id: customerId,
        weaver_id: weaverId || undefined,
        quality_id: qualityId,
        number_of_rolls: rollsCount,
        meters_used: formData.meters_used.trim(),
        expected_completion_date: formData.expected_completion_date,
        priority: formData.priority,
      });
      router.push('/programs');
    } catch (err: any) {
      if (err.response?.data?.message) {
        setError(Array.isArray(err.response.data.message) ? err.response.data.message.join(', ') : err.response.data.message);
      } else {
        setError('An error occurred while creating the program.');
      }
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">New Program</h1>
          <p className="text-sm text-slate-500 mt-1">Assign whole physical rolls to an approved master recipe</p>
        </div>
        <Link href="/programs" className="text-blue-600 hover:underline font-medium text-sm">
          Back to Programs
        </Link>
      </div>

      {error && <div className="bg-red-50 text-red-600 p-4 rounded border border-red-200 text-sm">{error}</div>}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow border border-slate-200 space-y-4">
        {/* Top Field 1: Customer (Mandatory) */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700">Customer *</label>
            <AddNewButton
              onAddNew={() => navigateToCreate('/customers/new', 'customerId', getCurrentFormState())}
              allowedRoles={['MILL_MASTER', 'GATE_CLERK']}
            />
          </div>
          <select
            required
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white"
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
          >
            <option value="">Select a customer...</option>
            {customers.map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.company_name} ({c.customer_code})
              </option>
            ))}
          </select>
        </div>

        {/* Top Field 2: Weaver (Optional) */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700">Weaver</label>
            <AddNewButton
              onAddNew={() => navigateToCreate('/weavers/new', 'weaverId', getCurrentFormState())}
              allowedRoles={['MILL_MASTER', 'GATE_CLERK']}
            />
          </div>
          <select
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white"
            value={weaverId}
            onChange={(e) => setWeaverId(e.target.value)}
          >
            <option value="">Select a weaver (optional)...</option>
            {weavers.map((w: any) => (
              <option key={w.id} value={w.id}>
                {w.weaver_name} ({w.weaver_code})
              </option>
            ))}
          </select>
        </div>

        {/* Top Field 3: Quality (Mandatory) */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700">Quality *</label>
            <AddNewButton
              onAddNew={() => navigateToCreate('/qualities/new', 'qualityId', getCurrentFormState())}
              allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT']}
            />
          </div>
          <select
            required
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white"
            value={qualityId}
            onChange={(e) => setQualityId(e.target.value)}
          >
            <option value="">Select a fabric quality...</option>
            {filteredQualities.map((q: any) => (
              <option key={q.id} value={q.id}>
                {q.quality_name} ({q.quality_code}){q.customer_scope === 'CUSTOMER_SPECIFIC' ? ' [Customer Specific]' : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Inward Lot Selection (Dynamically Filtered based on Customer + Quality + optional Weaver) */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700">Inward Lot *</label>
            <AddNewButton
              onAddNew={() => navigateToCreate('/inward/new', 'selectedLotId', getCurrentFormState())}
              allowedRoles={['MILL_MASTER', 'GATE_CLERK']}
            />
          </div>
          <select
            required
            disabled={!customerId || !qualityId || loadingLots}
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white disabled:opacity-50 disabled:bg-slate-50"
            value={selectedLotId}
            onChange={(e) => handleLotChange(e.target.value)}
          >
            {!customerId || !qualityId ? (
              <option value="">Select Customer and Quality first...</option>
            ) : loadingLots ? (
              <option value="">Loading matching lots...</option>
            ) : lots.length === 0 ? (
              <option value="">No matching lots available</option>
            ) : (
              <>
                <option value="">Select an inward lot...</option>
                {lots.map((lot: any) => (
                  <option key={lot.id} value={lot.id}>
                    {lot.lot_id} {lot.parent_code ? `(${lot.parent_code})` : ''} - {lot.quality_name || 'Quality N/A'} {lot.received_takas ? `(${lot.received_takas} Takas / ${lot.received_kg ? lot.received_kg + ' kg' : (lot.total_received_meters ? lot.total_received_meters + ' m' : '')})` : ''}
                  </option>
                ))}
              </>
            )}
          </select>
          {!customerId || !qualityId ? (
            <span className="text-xs text-slate-500 mt-1 block">
              Select Customer and Quality above to view matching inward lots.
            </span>
          ) : loadingLots ? (
            <span className="text-xs text-slate-500 mt-1 block">
              Fetching matching inward lots...
            </span>
          ) : lots.length === 0 ? (
            <span className="text-xs text-amber-600 mt-1 block">
              No matching inward lots found for the selected Customer, Quality{weaverId ? ', and Weaver' : ''}.
            </span>
          ) : null}
        </div>

        {/* Available Rolls Information Box */}
        {selectedLotId && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded text-sm space-y-2">
            {loadingRolls ? (
              <div className="text-slate-500 text-xs">Loading available rolls and meters for this lot...</div>
            ) : availableRollsData ? (
              <>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-600" />
                    <span className="font-semibold text-slate-800">
                      Available Whole Rolls:{' '}
                      <span className={`font-bold ${availableRollsData.available_rolls > 0 ? 'text-blue-700' : 'text-red-600'}`}>
                        {availableRollsData.available_rolls}
                      </span>
                    </span>
                  </div>
                  <span className="text-xs text-slate-500">
                    (Total: {availableRollsData.total_rolls} | Allocated: {availableRollsData.allocated_rolls})
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 text-xs">
                  <span className="text-slate-600">
                    Remaining Lot Balance:{' '}
                    <strong className="text-emerald-700 font-mono">
                      {availableRollsData.remaining_meters ? `${parseFloat(availableRollsData.remaining_meters).toFixed(3)} m` : 'N/A'}
                    </strong>
                  </span>
                  <span className="text-slate-400">
                    Total Received: {availableRollsData.total_received_meters ? `${parseFloat(availableRollsData.total_received_meters).toFixed(3)} m` : 'N/A'}
                  </span>
                </div>
                {availableRollsData.available_rolls === 0 && (
                  <div className="text-xs font-semibold text-red-600 pt-1">
                    No rolls available for allocation in this lot.
                  </div>
                )}
              </>
            ) : (
              <div className="text-amber-700 text-xs">No roll information available</div>
            )}
          </div>
        )}

        {/* Recipe Selection (Dynamically Filtered based on Customer + Quality + optional Weaver) */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700">Recipe / Lab Trial *</label>
            <AddNewButton
              onAddNew={() => navigateToCreate('/lab/new', 'formData.recipe_id', getCurrentFormState())}
              allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER']}
              label="+ Add New (Lab Trial)"
            />
          </div>
          <select
            required
            disabled={!customerId || !qualityId}
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white disabled:opacity-50 disabled:bg-slate-50"
            value={formData.recipe_id}
            onChange={e => setFormData({ ...formData, recipe_id: e.target.value })}
          >
            {!customerId || !qualityId ? (
              <option value="">Select Customer and Quality first...</option>
            ) : filteredRecipes.length === 0 ? (
              <option value="">No matching recipes / lab trials found for this selection</option>
            ) : (
              <>
                <option value="">Select an active recipe / lab trial...</option>
                {filteredRecipes.map((r: any) => (
                  <option key={r.id} value={r.id}>
                    {r.recipe_id} (Rev {r.revision_no || 1}) - {r.target_shade || r.color_name || 'Master Recipe'}
                  </option>
                ))}
              </>
            )}
          </select>
          {!customerId || !qualityId ? (
            <span className="text-xs text-slate-500 mt-1 block">
              Select Customer and Quality above to view matching recipes and lab trials.
            </span>
          ) : filteredRecipes.length === 0 ? (
            <span className="text-xs text-amber-600 mt-1 block">
              No approved Master Recipes or Lab Trials match the selected Customer, Quality{weaverId ? ', and Weaver' : ''}.
            </span>
          ) : null}
        </div>

        {/* Number of Rolls/Takas to Use + MAX Button */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700">Number of Rolls/Takas to Use *</label>
            {availableRollsData && (
              <button
                type="button"
                onClick={handleMaxRolls}
                disabled={availableRollsData.available_rolls <= 0}
                className="px-2 py-0.5 text-xs font-bold bg-blue-100 text-blue-800 rounded hover:bg-blue-200 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                title="Set to maximum available rolls"
              >
                MAX ({availableRollsData.available_rolls})
              </button>
            )}
          </div>
          <input
            type="number"
            step="1"
            min="1"
            max={availableRollsData?.available_rolls || undefined}
            required
            placeholder="e.g. 4"
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white font-bold"
            value={formData.number_of_rolls}
            onChange={e => handleRollsChange(e.target.value)}
          />
          <span className="text-xs text-slate-500 mt-1 block">
            System will automatically assign this many available whole rolls using deterministic FIFO (oldest rolls first).
          </span>
        </div>

        {/* Meters Used * */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700">Meters Used *</label>
            {availableRollsData?.remaining_meters && (
              <span className="text-xs text-slate-500">
                Remaining in lot: <strong className="text-emerald-700 font-mono">{parseFloat(availableRollsData.remaining_meters).toFixed(3)} m</strong>
              </span>
            )}
          </div>
          <input
            type="number"
            step="0.001"
            min="0.001"
            max={availableRollsData?.remaining_meters ? parseFloat(availableRollsData.remaining_meters) : undefined}
            required
            placeholder="e.g. 600.000"
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white font-semibold"
            value={formData.meters_used}
            onChange={e => setFormData({ ...formData, meters_used: e.target.value })}
          />
          <span className="text-xs text-slate-500 mt-1 block">
            Total fabric meters consumed from the inward lot balance for this program.
          </span>
        </div>

        {/* Expected Completion Date */}
        <div>
          <label className="block text-sm font-medium mb-1 text-slate-700">Expected Completion Date *</label>
          <input
            type="datetime-local"
            required
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white"
            value={formData.expected_completion_date}
            onChange={e => setFormData({ ...formData, expected_completion_date: e.target.value })}
          />
        </div>

        {/* Priority */}
        <div>
          <label className="block text-sm font-medium mb-1 text-slate-700">Priority (Higher = Sooner)</label>
          <input
            type="number"
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white"
            value={formData.priority}
            onChange={e => setFormData({ ...formData, priority: parseInt(e.target.value, 10) || 0 })}
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !customerId || !qualityId || !formData.meters_used || (availableRollsData !== null && availableRollsData.available_rolls < 1)}
          className="w-full bg-blue-600 text-white font-bold p-3 rounded hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {submitting ? 'Creating Program & Assigning Rolls...' : 'Create Program'}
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
