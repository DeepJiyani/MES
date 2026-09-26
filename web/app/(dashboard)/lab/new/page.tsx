/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, useMemo, Suspense, useCallback } from 'react';
import { api } from '@/lib/api';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Layers,
  ArrowRight,
  Copy,
} from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';
import { Autocomplete } from '@/components/ui/Autocomplete';


interface LabTrialFormState {
  customerId: string;
  weaverId: string;
  qualityId: string;
  targetColor: string;
  gsm?: string;
  glm?: string;
}

function NewLabTrialContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const duplicateRecipeId = searchParams.get('duplicateRecipeId');
  const duplicateTrialId = searchParams.get('duplicateTrialId');
  const paramCustomerId = searchParams.get('customerId');
  const paramWeaverId = searchParams.get('weaverId');
  const paramQualityId = searchParams.get('qualityId');
  const fromInwardId = searchParams.get('fromInwardId');
  const returnUrl = searchParams.get('returnUrl');
  const targetKey = searchParams.get('targetKey');

  // Duplication metadata
  const [duplicateSourceInfo, setDuplicateSourceInfo] = useState<{ type: 'RECIPE' | 'TRIAL'; code: string } | null>(null);

  // Basic Details State
  const [customerId, setCustomerId] = useState(paramCustomerId || '');
  const [weaverId, setWeaverId] = useState(paramWeaverId || '');
  const [qualityId, setQualityId] = useState(paramQualityId || '');
  const [targetColor, setTargetColor] = useState('');
  const [gsm, setGsm] = useState('');
  const [glm, setGlm] = useState('');

  // Masters Data
  const [customers, setCustomers] = useState<any[]>([]);
  const [weavers, setWeavers] = useState<any[]>([]);
  const [qualities, setQualities] = useState<any[]>([]);
  const [loadingMasters, setLoadingMasters] = useState(true);

  // Status & Error states
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchMasters = useCallback(() => {
    setLoadingMasters(true);
    const getList = (r: any) => (Array.isArray(r?.data) ? r.data : (r?.data?.data || []));

    Promise.all([
      api.get('/customers?all=true'),
      api.get('/weavers?all=true'),
      api.get('/qualities?all=true'),
    ])
      .then(([custRes, weaverRes, qualRes]) => {
        const activeCusts = getList(custRes).filter((c: any) => c.is_active !== false);
        const activeWeavers = getList(weaverRes).filter((w: any) => w.is_active !== false);
        const activeQualities = getList(qualRes).filter((q: any) => q.is_active !== false);

        setCustomers(activeCusts);
        setWeavers(activeWeavers);
        setQualities(activeQualities);
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load master options');
      })
      .finally(() => setLoadingMasters(false));
  }, []);

  useEffect(() => {
    fetchMasters();
  }, [fetchMasters]);

  // Dynamic Fabric Quality Filtering:
  // - If Customer is selected: show GLOBAL qualities + CUSTOMER_SPECIFIC qualities assigned to this customer.
  // - If no Customer is selected: show all GLOBAL qualities.
  const filteredQualities = useMemo(() => {
    if (!customerId) {
      return qualities.filter((q: any) => (q.customer_scope || 'GLOBAL') === 'GLOBAL');
    }
    return qualities.filter((q: any) => {
      if (q.customer_scope === 'CUSTOMER_SPECIFIC') {
        const assignedIds = Array.isArray(q.customer_ids) ? q.customer_ids : [];
        return assignedIds.includes(customerId);
      }
      return true; // GLOBAL
    });
  }, [qualities, customerId]);

  // Clear selected quality if it is no longer valid for the selected customer
  useEffect(() => {
    if (qualityId) {
      const isValid = filteredQualities.some((q: any) => q.id === qualityId);
      if (!isValid) {
        setQualityId('');
      }
    }
  }, [filteredQualities, qualityId]);

  // Duplication Pre-population
  useEffect(() => {
    if (duplicateRecipeId) {
      api.get(`/recipes/${duplicateRecipeId}`)
        .then((res: any) => {
          const rec = res.data;
          setDuplicateSourceInfo({ type: 'RECIPE', code: rec.recipe_id });
          if (rec.customer_id) setCustomerId(rec.customer_id);
          if (rec.weaver_id) setWeaverId(rec.weaver_id);
          if (rec.quality_id) setQualityId(rec.quality_id);
          if (rec.target_color) setTargetColor(`${rec.target_color} (Duplicate)`);
          else setTargetColor(`Duplicate of ${rec.recipe_id}`);
        })
        .catch((err: any) => {
          setError(err.response?.data?.message || 'Failed to load source recipe for duplication');
        });
    } else if (duplicateTrialId) {
      api.get(`/lab-trials/${duplicateTrialId}`)
        .then((res: any) => {
          const trialData = res.data;
          setDuplicateSourceInfo({ type: 'TRIAL', code: trialData.lab_process_id });
          if (trialData.customer_id) setCustomerId(trialData.customer_id);
          if (trialData.weaver_id) setWeaverId(trialData.weaver_id);
          if (trialData.quality_id) setQualityId(trialData.quality_id);
          if (trialData.target_color) setTargetColor(`${trialData.target_color} (Copy)`);
          if (trialData.gsm) setGsm(trialData.gsm);
          if (trialData.glm) setGlm(trialData.glm);
        })
        .catch((err: any) => {
          setError(err.response?.data?.message || 'Failed to load source trial for duplication');
        });
    }
  }, [duplicateRecipeId, duplicateTrialId]);

  const handleRestoreForm = useCallback((restored: LabTrialFormState) => {
    fetchMasters();
    if (restored.customerId !== undefined) setCustomerId(restored.customerId);
    if (restored.weaverId !== undefined) setWeaverId(restored.weaverId);
    if (restored.qualityId !== undefined) setQualityId(restored.qualityId);
    if (restored.targetColor !== undefined) setTargetColor(restored.targetColor);
    if (restored.gsm !== undefined) setGsm(restored.gsm);
    if (restored.glm !== undefined) setGlm(restored.glm);
  }, [fetchMasters]);

  const { navigateToCreate } = useFormStatePreservation<LabTrialFormState>({
    formKey: 'lab_trial_new',
    onRestore: handleRestoreForm,
  });

  const getCurrentFormData = (): LabTrialFormState => ({
    customerId,
    weaverId,
    qualityId,
    targetColor,
    gsm,
    glm,
  });

  const handleProceedToSteps = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qualityId) {
      setError('Please select a Fabric Quality before configuring process route.');
      return;
    }
    setError('');
    setSubmitting(true);

    try {
      if (duplicateTrialId) {
        const res = await api.post(`/lab-trials/${duplicateTrialId}/duplicate`, {
          customer_id: customerId || undefined,
          weaver_id: weaverId || undefined,
          quality_id: qualityId,
          target_color: targetColor.trim() || undefined,
          gsm: gsm.trim() || undefined,
          glm: glm.trim() || undefined,
        });
        router.push(`/lab/${res.data.id}`);
        return;
      }

      if (duplicateRecipeId) {
        const res = await api.post(`/recipes/${duplicateRecipeId}/duplicate`, {
          customer_id: customerId || undefined,
          weaver_id: weaverId || undefined,
          quality_id: qualityId,
          target_color: targetColor.trim() || undefined,
        });
        router.push(`/lab/${res.data.id}`);
        return;
      }

      const res = await api.post('/lab-trials', {
        customer_id: customerId || undefined,
        weaver_id: weaverId || undefined,
        quality_id: qualityId,
        target_color: targetColor.trim() || undefined,
        gsm: gsm.trim() || undefined,
        glm: glm.trim() || undefined,
      });

      const createdTrialId = res.data.id;

      if (returnUrl) {
        const delim = returnUrl.includes('?') ? '&' : '?';
        router.push(`${returnUrl}${delim}created_entity_id=${createdTrialId}&target_key=${encodeURIComponent(targetKey || '')}`);
      } else if (fromInwardId) {
        router.push(`/inward/${fromInwardId}?assigned_trial_id=${createdTrialId}`);
      } else {
        router.push(`/lab/${createdTrialId}`);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create lab trial.');
      setSubmitting(false);
    }
  };

  const cancelHref = returnUrl || (fromInwardId ? `/inward/${fromInwardId}` : '/lab');

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Layers className="w-6 h-6 text-blue-600" />
            <span>New Lab Process Trial</span>
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Bind fabric quality and target shade identity, then configure the hierarchical process route (Main Processes → Operations → Instructions).
          </p>
        </div>
        <Link
          href={cancelHref}
          className="text-xs text-slate-500 hover:text-slate-800 px-3 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 transition"
        >
          Cancel
        </Link>
      </div>

      {/* Duplicate Alert Banner */}
      {duplicateSourceInfo && (
        <div className="bg-purple-50 border border-purple-200 rounded-lg p-4 flex items-start gap-3">
          <div className="p-2 bg-purple-100 text-purple-700 rounded-full shrink-0 mt-0.5">
            <Copy className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-purple-900">
              Duplicating from {duplicateSourceInfo.type === 'RECIPE' ? 'Master Recipe' : 'Lab Trial'}{' '}
              <span className="font-mono">{duplicateSourceInfo.code}</span>
            </h3>
            <p className="text-xs text-purple-700 mt-0.5">
              Technical process hierarchy and configured parameters will be cloned into the new trial.
              Review/adjust the identity bindings (Customer, Quality, Weaver, Target Color) below, then continue to open the Route Builder.
            </p>
          </div>
        </div>
      )}

      {/* Stepper Navigation */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
        <div className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2 rounded-md font-semibold text-xs bg-blue-600 text-white shadow-sm">
          <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center text-[10px]">
            1
          </span>
          Trial Header & Identity Bindings
        </div>

        <span className="text-slate-300 font-bold hidden sm:inline">→</span>
        <span className="text-slate-300 font-bold sm:hidden">↓</span>

        <div className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2 rounded-md font-semibold text-xs bg-slate-100 text-slate-500">
          <span className="w-5 h-5 rounded-full bg-slate-200 flex items-center justify-center text-[10px]">
            2
          </span>
          Process Route Builder (v2 Hierarchy)
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 text-red-700 rounded-lg border border-red-200 text-sm">
          {error}
        </div>
      )}

      {/* Trial Details Form */}
      <form
        onSubmit={handleProceedToSteps}
        className="bg-white rounded-lg shadow border border-slate-200 p-4 sm:p-6 space-y-5"
      >
        <div className="border-b pb-3">
          <h2 className="text-lg font-bold text-slate-900">Step 1: Trial Header & Identity Bindings</h2>
          <p className="text-xs text-slate-500">
            Select the fabric quality, and optional customer, weaver, or target shade configuration for this recipe formulation.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Customer */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-semibold text-slate-700">Customer (Optional)</label>
              <AddNewButton
                onAddNew={() =>
                  navigateToCreate('/customers/new', 'customerId', getCurrentFormData())
                }
                allowedRoles={['MILL_MASTER', 'GATE_CLERK']}
              />
            </div>
            <Autocomplete
              value={customerId}
              onChange={(val) => setCustomerId(val || '')}
              placeholder="-- Select Customer (Optional) --"
              allValue=""
              staticOptions={customers.map((c) => ({
                id: c.id,
                label: c.company_name,
                subLabel: `(${c.customer_code})`,
              }))}
              disabled={loadingMasters}
            />
          </div>

          {/* Weaver */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-semibold text-slate-700">Weaver (Optional)</label>
              <AddNewButton
                onAddNew={() =>
                  navigateToCreate('/weavers/new', 'weaverId', getCurrentFormData())
                }
                allowedRoles={['MILL_MASTER', 'GATE_CLERK']}
              />
            </div>
            <Autocomplete
              value={weaverId}
              onChange={(val) => setWeaverId(val || '')}
              placeholder="-- Select Weaver (Optional) --"
              allValue=""
              staticOptions={weavers.map((w) => ({
                id: w.id,
                label: w.weaver_name,
                subLabel: `(${w.weaver_code})`,
              }))}
              disabled={loadingMasters}
            />
          </div>

          {/* Quality */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-semibold text-slate-700">Fabric Quality *</label>
              <AddNewButton
                onAddNew={() =>
                  navigateToCreate('/qualities/new', 'qualityId', getCurrentFormData())
                }
                allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT']}
              />
            </div>
            <Autocomplete
              value={qualityId}
              onChange={(val) => {
                setQualityId(val || '');
                setError('');
              }}
              placeholder="-- Select Fabric Quality --"
              allValue=""
              staticOptions={filteredQualities.map((q) => ({
                id: q.id,
                label: q.quality_name,
                subLabel: `(${q.quality_code})${q.customer_scope === 'CUSTOMER_SPECIFIC' ? ' [Customer Specific]' : ''}`,
              }))}
              disabled={loadingMasters}
            />
          </div>

          {/* Target Shade Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Target Shade Name / Description (Optional)
            </label>
            <input
              type="text"
              value={targetColor}
              onChange={(e) => setTargetColor(e.target.value)}
              placeholder="e.g. Royal Navy 402, Deep Maroon (Optional)"
              className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-900 bg-white"
            />
          </div>

          {/* GSM */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              GSM (g/m²) (Optional)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={gsm}
              onChange={(e) => setGsm(e.target.value)}
              placeholder="e.g. 220.00 (Optional)"
              className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-900 bg-white font-mono"
            />
          </div>

          {/* GLM */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              GLM (g/m) (Optional)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={glm}
              onChange={(e) => setGlm(e.target.value)}
              placeholder="e.g. 350.00 (Optional)"
              className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-900 bg-white font-mono"
            />
          </div>
        </div>

        <div className="flex justify-between items-center pt-4 border-t">
          <Link href={cancelHref} className="text-xs text-slate-500 hover:text-slate-800">
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 disabled:opacity-50"
          >
            <span>{submitting ? 'Creating Trial...' : 'Continue to Process Route'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}

export default function NewLabTrialPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading trial builder...</div>}>
      <NewLabTrialContent />
    </Suspense>
  );
}
