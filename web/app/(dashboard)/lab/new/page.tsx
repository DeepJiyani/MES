/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, Suspense, useCallback, useRef } from 'react';
import { api } from '@/lib/api';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Layers,
  ArrowRight,
  Copy,
  ChevronDown,
  CheckCircle2,
} from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';

function isValidHexColor(val?: string): boolean {
  if (!val) return false;
  const clean = val.trim().replace(/^#/, '');
  return /^[0-9A-Fa-f]{6}$/.test(clean) || /^[0-9A-Fa-f]{3}$/.test(clean);
}

function getSwatchColor(colorCode?: string, colorName?: string): string {
  if (colorCode) {
    const cleanCode = colorCode.trim();
    if (isValidHexColor(cleanCode)) {
      return cleanCode.startsWith('#') ? cleanCode : `#${cleanCode}`;
    }
    if (/^(rgb|hsl)/i.test(cleanCode)) {
      return cleanCode;
    }
    if (/^[a-z]+$/i.test(cleanCode) && !cleanCode.toUpperCase().startsWith('CLR-')) {
      return cleanCode;
    }
  }
  if (colorName) {
    const cleanName = colorName.trim().toLowerCase();
    if (/^[a-z]+$/i.test(cleanName)) {
      return cleanName;
    }
  }
  return '#CBD5E1';
}

function ColorSelectDropdown({
  colors,
  selectedColorId,
  onChange,
  disabled,
}: {
  colors: any[];
  selectedColorId: string;
  onChange: (colorId: string) => void;
  disabled?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedColor = colors.find((c) => c.id === selectedColorId);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full border rounded px-3 py-2 text-sm bg-white text-left flex items-center justify-between transition focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:bg-slate-50 ${
          isOpen ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-300 hover:border-slate-400'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {selectedColor ? (
            <>
              <span
                className="w-3.5 h-3.5 rounded-full border border-slate-300 shadow-2xs shrink-0 inline-block"
                style={{ backgroundColor: getSwatchColor(selectedColor.color_code, selectedColor.color_name) }}
              />
              <span className="font-medium text-slate-900 truncate">
                {selectedColor.color_name} ({selectedColor.color_code})
              </span>
            </>
          ) : (
            <span className="text-slate-500">-- Select Target Color --</span>
          )}
        </div>
        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute z-50 mt-1 w-full bg-white rounded-lg shadow-xl border border-slate-200 py-1 max-h-60 overflow-y-auto text-sm animate-in fade-in duration-100">
          <div
            onClick={() => {
              onChange('');
              setIsOpen(false);
            }}
            className="px-3 py-2 text-slate-500 hover:bg-slate-100 cursor-pointer italic"
          >
            -- None / Unassigned --
          </div>
          {colors.map((c) => {
            const isSelected = c.id === selectedColorId;
            return (
              <div
                key={c.id}
                onClick={() => {
                  onChange(c.id);
                  setIsOpen(false);
                }}
                className={`px-3 py-2 cursor-pointer flex items-center justify-between gap-2 transition ${
                  isSelected ? 'bg-blue-50 text-blue-900 font-medium' : 'hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-slate-300 shadow-2xs shrink-0 inline-block"
                    style={{ backgroundColor: getSwatchColor(c.color_code, c.color_name) }}
                  />
                  <span className="truncate">
                    {c.color_name} ({c.color_code})
                  </span>
                </div>
                {isSelected && <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface LabTrialFormState {
  customerId: string;
  weaverId: string;
  qualityId: string;
  colorId: string;
  targetColor: string;
  colorDensityPercent: string;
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
  const [colorId, setColorId] = useState('');
  const [targetColor, setTargetColor] = useState('');
  const [colorDensityPercent, setColorDensityPercent] = useState('0.00');
  const [gsm, setGsm] = useState('');
  const [glm, setGlm] = useState('');

  // Masters Data
  const [customers, setCustomers] = useState<any[]>([]);
  const [weavers, setWeavers] = useState<any[]>([]);
  const [qualities, setQualities] = useState<any[]>([]);
  const [colors, setColors] = useState<any[]>([]);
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
      api.get('/colors?all=true'),
    ])
      .then(([custRes, weaverRes, qualRes, colRes]) => {
        const activeCusts = getList(custRes).filter((c: any) => c.is_active !== false);
        const activeWeavers = getList(weaverRes).filter((w: any) => w.is_active !== false);
        const activeQualities = getList(qualRes).filter((q: any) => q.is_active !== false);
        const activeColors = getList(colRes).filter((c: any) => c.is_active !== false);

        setCustomers(activeCusts);
        setWeavers(activeWeavers);
        setQualities(activeQualities);
        setColors(activeColors);
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load master options');
      })
      .finally(() => setLoadingMasters(false));
  }, []);

  useEffect(() => {
    fetchMasters();
  }, [fetchMasters]);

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
          if (rec.color_id) setColorId(rec.color_id);
          if (rec.target_color) setTargetColor(`${rec.target_color} (Duplicate)`);
          else setTargetColor(`Duplicate of ${rec.recipe_id}`);
          if (rec.color_density_percent) setColorDensityPercent(rec.color_density_percent);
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
          if (trialData.color_id) setColorId(trialData.color_id);
          if (trialData.target_color) setTargetColor(`${trialData.target_color} (Copy)`);
          if (trialData.color_density_percent) setColorDensityPercent(trialData.color_density_percent);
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
    if (restored.colorId !== undefined) setColorId(restored.colorId);
    if (restored.targetColor !== undefined) setTargetColor(restored.targetColor);
    if (restored.colorDensityPercent !== undefined) setColorDensityPercent(restored.colorDensityPercent);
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
    colorId,
    targetColor,
    colorDensityPercent,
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
          color_id: colorId || undefined,
          target_color: targetColor.trim() || undefined,
          color_density_percent: colorDensityPercent || '0.00',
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
          color_id: colorId || undefined,
          target_color: targetColor.trim() || undefined,
          color_density_percent: colorDensityPercent || '0.00',
        });
        router.push(`/lab/${res.data.id}`);
        return;
      }

      const res = await api.post('/lab-trials', {
        customer_id: customerId || undefined,
        weaver_id: weaverId || undefined,
        quality_id: qualityId,
        color_id: colorId || undefined,
        target_color: targetColor.trim() || undefined,
        color_density_percent: colorDensityPercent || '0.00',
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
    <div className="p-6 max-w-4xl mx-auto space-y-6">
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
      <div className="flex items-center justify-center gap-4 bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
        <div className="flex items-center gap-2 px-4 py-2 rounded-md font-semibold text-xs bg-blue-600 text-white shadow-sm">
          <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center text-[10px]">
            1
          </span>
          Trial Header & Identity Bindings
        </div>

        <span className="text-slate-300 font-bold">→</span>

        <div className="flex items-center gap-2 px-4 py-2 rounded-md font-semibold text-xs bg-slate-100 text-slate-500">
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
        className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-5"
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
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              disabled={loadingMasters}
              className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-900 bg-white"
            >
              <option value="">-- Select Customer (Optional) --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company_name} ({c.customer_code})
                </option>
              ))}
            </select>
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
            <select
              value={weaverId}
              onChange={(e) => setWeaverId(e.target.value)}
              disabled={loadingMasters}
              className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-900 bg-white"
            >
              <option value="">-- Select Weaver (Optional) --</option>
              {weavers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.weaver_name} ({w.weaver_code})
                </option>
              ))}
            </select>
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
            <select
              value={qualityId}
              onChange={(e) => setQualityId(e.target.value)}
              required
              disabled={loadingMasters}
              className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-900 bg-white"
            >
              <option value="">-- Select Fabric Quality --</option>
              {qualities.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.quality_name} ({q.quality_code})
                </option>
              ))}
            </select>
          </div>

          {/* Target Color Master */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-semibold text-slate-700">Target Color Master (Optional)</label>
              <AddNewButton
                onAddNew={() =>
                  navigateToCreate('/colors/new', 'colorId', getCurrentFormData())
                }
                allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT']}
              />
            </div>
            <ColorSelectDropdown
              colors={colors}
              selectedColorId={colorId}
              onChange={(val) => setColorId(val)}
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

          {/* Color Density % */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Target Color Density / Depth % (Optional)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={colorDensityPercent}
              onChange={(e) => setColorDensityPercent(e.target.value)}
              placeholder="e.g. 1.25"
              className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-900 bg-white font-mono"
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
