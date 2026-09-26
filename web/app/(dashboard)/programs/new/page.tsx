/* eslint-disable */
'use client';

import { useState, useEffect, Suspense, useCallback, useMemo } from 'react';
import { api } from '@/lib/api';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';
import { Layers } from 'lucide-react';
import { Autocomplete } from '@/components/ui/Autocomplete';

interface ProgramFormState {
  customerId: string;
  weaverId: string;
  qualityId: string;
  selectedLotId: string;
  formData: {
    recipe_id: string;
    number_of_rolls: string;
    meters_used: string;
    total_water_liters: string;
    total_fabric_weight_kg: string;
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
  const [loadingRecipes, setLoadingRecipes] = useState(false);
  const [formData, setFormData] = useState({
    recipe_id: '',
    number_of_rolls: '',
    meters_used: '',
    total_water_liters: '',
    total_fabric_weight_kg: '',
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
      handleLotChange(restored.selectedLotId, restored.formData?.recipe_id);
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
    ])
      .then(([cRes, wRes, qRes]: any) => {
        const getList = (r: any) => (Array.isArray(r?.data) ? r.data : (r?.data?.data || []));
        setCustomers(getList(cRes).filter((c: any) => c.is_active !== false));
        setWeavers(getList(wRes).filter((w: any) => w.is_active !== false));
        setQualities(getList(qRes).filter((q: any) => q.is_active !== false));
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
    if (!customerId) {
      return [];
    }
    return qualities.filter((q: any) => {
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
        setSelectedLotId('');
        setRecipes([]);
        setAvailableRollsData(null);
        setFormData((prev) => ({ ...prev, recipe_id: '', number_of_rolls: '', meters_used: '' }));
      }
    }
  }, [filteredQualities, qualityId]);

  // Fetch lots dynamically when Customer + Quality + optional Weaver change
  useEffect(() => {
    if (!customerId || !qualityId) {
      setLots([]);
      setSelectedLotId('');
      setRecipes([]);
      setAvailableRollsData(null);
      setFormData((prev) => ({ ...prev, recipe_id: '', number_of_rolls: '', meters_used: '' }));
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
            setRecipes([]);
            setFormData((f) => ({ ...f, recipe_id: '', number_of_rolls: '', meters_used: '' }));
            return '';
          }
          return prev;
        });
      })
      .catch((err) => {
        console.error('Failed to load matching lots:', err);
        setLots([]);
        setSelectedLotId('');
        setRecipes([]);
        setAvailableRollsData(null);
        setFormData((prev) => ({ ...prev, recipe_id: '', number_of_rolls: '', meters_used: '' }));
      })
      .finally(() => {
        setLoadingLots(false);
      });
  }, [customerId, qualityId, weaverId]);

  // Clear previously selected recipe if it becomes invalid under new filters
  useEffect(() => {
    if (formData.recipe_id) {
      const isValid = recipes.some((r: any) => r.id === formData.recipe_id);
      if (!isValid) {
        setFormData((prev) => ({ ...prev, recipe_id: '' }));
      }
    }
  }, [recipes, formData.recipe_id]);

  const handleLotChange = async (lotId: string, keepRecipeId?: string) => {
    setSelectedLotId(lotId);
    setAvailableRollsData(null);
    setRecipes([]);
    setFormData((prev) => ({
      ...prev,
      recipe_id: keepRecipeId || '',
      number_of_rolls: '',
      meters_used: '',
    }));

    if (!lotId) return;

    try {
      setLoadingRolls(true);
      const res = await api.get(`/inward-lots/${lotId}/available-rolls`);
      setAvailableRollsData(res.data || null);
    } catch (err) {
      console.error(err);
      setError('Failed to load available takas for the selected lot.');
    } finally {
      setLoadingRolls(false);
    }

    try {
      setLoadingRecipes(true);
      const currentLot = lots.find((l: any) => l.id === lotId);
      const targetWeaverId = weaverId || currentLot?.weaver_id || undefined;
      const res: any = await api.get('/recipes', {
        params: {
          customer_id: customerId,
          quality_id: qualityId,
          weaver_id: targetWeaverId,
          include_draft: 'true',
          all: 'true',
        },
      });
      const rawList = Array.isArray(res.data) ? res.data : (res.data?.data || []);
      const approvedMasterRecipes = rawList.filter((r: any) => {
        return (r.status === 'ACTIVE' || r.status === 'APPROVED') && !r.recipe_id?.startsWith('LAB-');
      });
      const approvedKeys = new Set(
        approvedMasterRecipes.map((r: any) => `${r.customer_id || ''}_${r.quality_id || ''}_${r.color_id || ''}_${r.weaver_id || ''}`)
      );
      const approvedIds = new Set(approvedMasterRecipes.map((r: any) => r.id));

      const filtered = rawList.filter((item: any) => {
        const isLabTrial = item.recipe_id?.startsWith('LAB-') || Boolean(item.lab_process_id) || item.status === 'DRAFT' || item.status === 'PENDING';
        if (isLabTrial) {
          // Show only Lab Trials that are still Draft/Pending. NEVER show APPROVED Lab Trials.
          if (item.status !== 'DRAFT' && item.status !== 'PENDING') {
            return false;
          }
          const comboKey = `${item.customer_id || ''}_${item.quality_id || ''}_${item.color_id || ''}_${item.weaver_id || ''}`;
          if (item.color_id && approvedKeys.has(comboKey)) {
            return false;
          }
          return true;
        }
        // Master Recipe: show as currently applicable (must be approved/active master recipe)
        return approvedIds.has(item.id);
      });

      setRecipes(filtered);
      if (keepRecipeId && !filtered.some((r: any) => r.id === keepRecipeId)) {
        setFormData((prev) => ({ ...prev, recipe_id: '' }));
      }
    } catch (err) {
      console.error('Failed to load matching recipes/trials:', err);
      setRecipes([]);
    } finally {
      setLoadingRecipes(false);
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
      setError('Please enter a valid positive number of Takas to use.');
      return;
    }

    const metersUsedStr = formData.meters_used ? formData.meters_used.trim() : '';
    let metersUsedValue: string | undefined = undefined;
    if (metersUsedStr) {
      const metersUsed = parseFloat(metersUsedStr);
      if (isNaN(metersUsed) || metersUsed <= 0) {
        setError('Please enter a valid positive quantity for Meters Used.');
        return;
      }

      const remainingMeters = availableRollsData?.remaining_meters ? parseFloat(availableRollsData.remaining_meters) : Infinity;
      if (metersUsed > remainingMeters) {
        setError(`Entered meters (${metersUsed} m) exceed remaining available meters for this lot (${remainingMeters} m).`);
        return;
      }
      metersUsedValue = metersUsedStr;
    }

    const currentRemMeters = availableRollsData?.remaining_meters ? parseFloat(availableRollsData.remaining_meters) : Infinity;
    if (availableRollsData && currentRemMeters <= 0) {
      setError('No remaining meters available for this lot.');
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
        meters_used: metersUsedValue,
        total_water_liters: formData.total_water_liters ? formData.total_water_liters.trim() : undefined,
        total_fabric_weight_kg: formData.total_fabric_weight_kg ? formData.total_fabric_weight_kg.trim() : undefined,
        expected_completion_date: formData.expected_completion_date || undefined,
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
    <div className="p-4 sm:p-6 max-w-2xl mx-auto space-y-4 sm:space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">New Program</h1>
          <p className="text-sm text-slate-500 mt-1">Assign takas to an approved master recipe or lab trial</p>
        </div>
        <Link href="/programs" className="text-blue-600 hover:underline font-medium text-sm">
          Back to Programs
        </Link>
      </div>

      {error && <div className="bg-red-50 text-red-600 p-4 rounded border border-red-200 text-sm">{error}</div>}

      <form onSubmit={handleSubmit} className="bg-white p-4 sm:p-6 rounded-lg shadow border border-slate-200 space-y-4">
        {/* Top Field 1: Customer (Mandatory) */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700">Customer *</label>
            <AddNewButton
              onAddNew={() => navigateToCreate('/customers/new', 'customerId', getCurrentFormState())}
              allowedRoles={['MILL_MASTER', 'GATE_CLERK']}
            />
          </div>
          <Autocomplete
            value={customerId}
            onChange={(val) => {
              const newCustId = val || '';
              setCustomerId(newCustId);
              setQualityId('');
              setSelectedLotId('');
              setRecipes([]);
              setAvailableRollsData(null);
              setFormData((prev) => ({ ...prev, recipe_id: '', number_of_rolls: '', meters_used: '' }));
            }}
            placeholder="Select a customer..."
            allValue=""
            staticOptions={customers.map((c: any) => ({
              id: c.id,
              label: c.company_name,
              subLabel: `(${c.customer_code})`,
            }))}
          />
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
          <Autocomplete
            value={weaverId}
            onChange={(val) => {
              const newWeavId = val || '';
              setWeaverId(newWeavId);
              setSelectedLotId('');
              setRecipes([]);
              setAvailableRollsData(null);
              setFormData((prev) => ({ ...prev, recipe_id: '', number_of_rolls: '', meters_used: '' }));
            }}
            placeholder="Select a weaver (optional)..."
            allValue=""
            staticOptions={weavers.map((w: any) => ({
              id: w.id,
              label: w.weaver_name,
              subLabel: `(${w.weaver_code})`,
            }))}
          />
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
          <Autocomplete
            value={qualityId}
            disabled={!customerId}
            onChange={(val) => {
              const newQualId = val || '';
              setQualityId(newQualId);
              setSelectedLotId('');
              setRecipes([]);
              setAvailableRollsData(null);
              setFormData((prev) => ({ ...prev, recipe_id: '', number_of_rolls: '', meters_used: '' }));
            }}
            placeholder={
              !customerId
                ? 'Select Customer first...'
                : filteredQualities.length === 0
                ? 'No fabric qualities available for this customer'
                : 'Select a fabric quality...'
            }
            allValue=""
            staticOptions={filteredQualities.map((q: any) => ({
              id: q.id,
              label: q.quality_name,
              subLabel: `(${q.quality_code})${q.customer_scope === 'CUSTOMER_SPECIFIC' ? ' [Customer Specific]' : ''}`,
            }))}
          />
          {!customerId ? (
            <span className="text-xs text-slate-500 mt-1 block">
              Select Customer above to view matching Fabric Qualities.
            </span>
          ) : null}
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
          <Autocomplete
            value={selectedLotId}
            disabled={!customerId || !qualityId || loadingLots}
            onChange={(val) => handleLotChange(val || '')}
            placeholder={
              !customerId || !qualityId
                ? 'Select Customer and Quality first...'
                : loadingLots
                ? 'Loading matching lots...'
                : lots.length === 0
                ? 'No matching lots available'
                : 'Select an inward lot...'
            }
            allValue=""
            staticOptions={lots.map((lot: any) => ({
              id: lot.id,
              label: `${lot.lot_id}${lot.parent_code ? ` (${lot.parent_code})` : ''}`,
              subLabel: `${lot.quality_name || 'Quality N/A'}${lot.received_takas ? ` (${lot.received_takas} Takas / ${lot.received_kg ? lot.received_kg + ' kg' : (lot.total_received_meters ? lot.total_received_meters + ' m' : '')})` : ''}`,
            }))}
          />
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
              <div className="text-slate-500 text-xs">Loading available takas and meters for this lot...</div>
            ) : availableRollsData ? (
              <>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-600" />
                    <span className="font-semibold text-slate-800">
                      Available Takas:{' '}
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
                {parseFloat(availableRollsData.remaining_meters || '0') <= 0 && (
                  <div className="text-xs font-semibold text-red-600 pt-1">
                    No remaining meters available for allocation in this lot.
                  </div>
                )}
              </>
            ) : (
              <div className="text-amber-700 text-xs">No taka information available</div>
            )}
          </div>
        )}

        {/* Recipe Selection (Dynamically Filtered based on Customer + Quality + Inward Lot) */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700">Recipe / Lab Trial *</label>
            <AddNewButton
              onAddNew={() => navigateToCreate('/lab/new', 'formData.recipe_id', getCurrentFormState())}
              allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER']}
              label="+ Add New (Lab Trial)"
            />
          </div>
          <Autocomplete
            value={formData.recipe_id}
            disabled={!selectedLotId || loadingRecipes}
            onChange={(val) => setFormData((prev) => ({ ...prev, recipe_id: val || '' }))}
            placeholder={
              !selectedLotId
                ? 'Select Quality and Inward Lot first...'
                : loadingRecipes
                ? 'Loading matching recipes / lab trials...'
                : recipes.length === 0
                ? 'No matching recipes / lab trials found for this inward lot'
                : 'Select a recipe / lab trial...'
            }
            allValue=""
            staticOptions={recipes.map((r: any) => {
              const isApprovedMaster = (r.status === 'APPROVED' || r.status === 'ACTIVE') && !r.recipe_id?.startsWith('LAB-');
              const tag = isApprovedMaster
                ? 'Master Recipe'
                : r.status === 'DRAFT'
                ? 'Draft Lab Trial'
                : r.status === 'PENDING'
                ? 'Pending Lab Trial'
                : 'Lab Trial';
              const shade = r.target_shade || r.color_name || (isApprovedMaster ? 'Master Recipe' : 'Lab Trial');
              return {
                id: r.id,
                label: `${r.recipe_id}${r.revision_no ? ` (Rev ${r.revision_no})` : ''} - ${shade}`,
                subLabel: `[${tag}]`,
              };
            })}
          />
          {!selectedLotId ? (
            <span className="text-xs text-slate-500 mt-1 block">
              Select Customer, Quality, and Inward Lot above to view matching recipes and lab trials.
            </span>
          ) : loadingRecipes ? (
            <span className="text-xs text-slate-500 mt-1 block">
              Fetching matching recipes and lab trials...
            </span>
          ) : recipes.length === 0 ? (
            <span className="text-xs text-amber-600 mt-1 block">
              No approved Master Recipes or Lab Trials match the selected Inward Lot.
            </span>
          ) : null}
        </div>

        {/* Number of Rolls/Takas to Use + MAX Button */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700">Number of Takas to Use *</label>
            {availableRollsData && (
              <button
                type="button"
                onClick={handleMaxRolls}
                disabled={availableRollsData.available_rolls <= 0}
                className="px-2 py-0.5 text-xs font-bold bg-blue-100 text-blue-800 rounded hover:bg-blue-200 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                title="Set to maximum available takas"
              >
                MAX ({availableRollsData.available_rolls})
              </button>
            )}
          </div>
          <input
            type="number"
            step="1"
            min="1"
            required
            placeholder="e.g. 4"
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white font-bold"
            value={formData.number_of_rolls}
            onChange={e => handleRollsChange(e.target.value)}
          />
          <span className="text-xs text-slate-500 mt-1 block">
            System will automatically assign this many available takas using deterministic FIFO (oldest takas first).
          </span>
        </div>

        {/* Meters Used (Optional) */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-sm font-medium text-slate-700">Meters Used (Optional)</label>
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
            placeholder="e.g. 600.000 (optional)"
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white font-semibold"
            value={formData.meters_used}
            onChange={e => setFormData({ ...formData, meters_used: e.target.value })}
          />
          <span className="text-xs text-slate-500 mt-1 block">
            Optional: Total fabric meters consumed from inward lot balance. Leave blank if not specifying exact meters.
          </span>
        </div>

        {/* Total Water (Liters) */}
        <div>
          <label className="block text-sm font-medium mb-1 text-slate-700">Total Water (Liters)</label>
          <input
            type="number"
            step="0.001"
            min="0"
            placeholder="e.g. 500 (optional)"
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white"
            value={formData.total_water_liters}
            onChange={e => setFormData({ ...formData, total_water_liters: e.target.value })}
          />
          <span className="text-xs text-slate-500 mt-1 block">
            Optional: Water volume in liters used to calculate water-based chemical quantities (e.g. g/L).
          </span>
        </div>

        {/* Total Fabric Weight (Kg) */}
        <div>
          <label className="block text-sm font-medium mb-1 text-slate-700">Total Fabric Weight (Kg)</label>
          <input
            type="number"
            step="0.001"
            min="0"
            placeholder="e.g. 200 (optional)"
            className="w-full border border-slate-300 rounded p-2 text-slate-900 bg-white"
            value={formData.total_fabric_weight_kg}
            onChange={e => setFormData({ ...formData, total_fabric_weight_kg: e.target.value })}
          />
          <span className="text-xs text-slate-500 mt-1 block">
            Optional: Fabric weight in Kg used to calculate percentage-based color quantities (e.g. %).
          </span>
        </div>

        {/* Expected Completion Date */}
        <div>
          <label className="block text-sm font-medium mb-1 text-slate-700">Expected Completion Date (Optional)</label>
          <input
            type="date"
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
          disabled={submitting || !customerId || !qualityId || !selectedLotId || !formData.recipe_id || !formData.number_of_rolls || (availableRollsData !== null && parseFloat(availableRollsData.remaining_meters || '0') <= 0)}
          className="w-full bg-blue-600 text-white font-bold p-3 rounded hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {submitting ? 'Creating Program & Assigning Takas...' : 'Create Program'}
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
