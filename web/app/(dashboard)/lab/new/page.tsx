/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, Suspense, useCallback, useRef } from 'react';
import { api } from '@/lib/api';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  GripVertical,
  Plus,
  Trash2,
  Edit2,
  ArrowUp,
  ArrowDown,
  Layers,
  ArrowRight,
  Settings2,
  Copy,
  ChevronDown,
  CheckCircle2,
  X,
  Save,
  Send,
} from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';
import { PARAMETER_MAP } from '@/lib/process-parameters.catalog';
import { useAuth } from '@/lib/auth/AuthContext';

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
            className={`px-3 py-2 cursor-pointer transition text-slate-500 hover:bg-slate-50 ${
              !selectedColorId ? 'bg-slate-50 font-medium text-slate-800' : ''
            }`}
          >
            -- Select Target Color --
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
                className={`flex items-center justify-between px-3 py-2 cursor-pointer transition select-none ${
                  isSelected
                    ? 'bg-blue-50 text-blue-900 font-semibold'
                    : 'hover:bg-slate-50 text-slate-800'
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

const DEFAULT_CHEMICAL_DOSING_UNITS = ['%', 'ml/Kg', 'ml/ml', 'g/L', 'KG', 'kg', 'L', 'mL'];

interface ProcessStepDraft {
  tempId: string;
  sequence_no: number;
  process_id: string;
  process_name: string;
  process_code: string;
  required_machine_class: string;
  applicable_parameters?: string[];
  temperature_target?: string | null;
  ramp_rate?: string | null;
  dwell_time?: string | null;
  gsm?: string | null;
  glm?: string | null;
  parameters?: Record<string, string>;
  technical_parameters?: Record<string, string>[];
  chemicals?: any[];
  colors?: any[];
  sub_processes?: SubProcessDraft[];
}

export interface SubProcessDraft {
  id?: string;
  sub_process_id?: string;
  sub_process_name: string;
  sequence_no: number;
  temperature_target?: string | null;
  dwell_time?: string | null;
  chemicals?: { chemical_id: string; dosage: string; unit: string }[];
}

interface LabTrialFormState {
  currentStep: number;
  customerId: string;
  weaverId: string;
  qualityId: string;
  colorId: string;
  targetColor: string;
  colorDensityPercent: string;
  gsm?: string;
  glm?: string;
  steps: ProcessStepDraft[];
  isStepModalOpen?: boolean;
  editingStepIndex?: number | null;
  selectedProcessId?: string;
  stepParams?: Record<string, string>;
  stepParamRows?: Record<string, string>[];
  stepChemicals?: { chemical_id: string; dosage: string; unit: string }[];
  stepColors?: { color_id: string; dosage: string; unit: string }[];
  stepGsm?: string | null;
  stepGlm?: string | null;
  stepSubProcesses?: SubProcessDraft[];
  targetChemRowIndex?: number | null;
  targetColorRowIndex?: number | null;
  targetUnitRowType?: 'CHEMICAL' | 'COLOR';
}

function NewLabTrialContent() {
  const { user } = useAuth();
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

  // Step Wizard State: 1 = Basic Details, 2 = Process Step Setup
  const [activeStep, setActiveStep] = useState<1 | 2>(1);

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

  // Process Steps State
  const [steps, setSteps] = useState<ProcessStepDraft[]>([]);

  // Drag & drop state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Masters Data
  const [customers, setCustomers] = useState<any[]>([]);
  const [weavers, setWeavers] = useState<any[]>([]);
  const [qualities, setQualities] = useState<any[]>([]);
  const [colors, setColors] = useState<any[]>([]);
  const [chemicals, setChemicals] = useState<any[]>([]);
  const [chemicalUnits, setChemicalUnits] = useState<string[]>(DEFAULT_CHEMICAL_DOSING_UNITS);
  const [processes, setProcesses] = useState<any[]>([]);
  const [subProcessesMaster, setSubProcessesMaster] = useState<any[]>([
    { id: '1', sub_process_name: 'Cold Wash' },
    { id: '2', sub_process_name: 'Hot Wash' },
    { id: '3', sub_process_name: 'Neutralization' },
  ]);
  const [paramMap, setParamMap] = useState<Record<string, any>>(PARAMETER_MAP);

  // Step modal state
  const [isStepModalOpen, setIsStepModalOpen] = useState(false);
  const [editingStepIndex, setEditingStepIndex] = useState<number | null>(null);
  const [selectedProcessId, setSelectedProcessId] = useState('');
  const [stepParams, setStepParams] = useState<Record<string, string>>({});
  const [stepParamRows, setStepParamRows] = useState<Record<string, string>[]>([{}]);
  const [stepChemicals, setStepChemicals] = useState<{ chemical_id: string; dosage: string; unit: string }[]>([]);
  const [stepColors, setStepColors] = useState<{ color_id: string; dosage: string; unit: string }[]>([]);
  const [stepGsm, setStepGsm] = useState<string | null>(null);
  const [stepGlm, setStepGlm] = useState<string | null>(null);
  const [stepSubProcesses, setStepSubProcesses] = useState<SubProcessDraft[]>([]);
  const [stepModalError, setStepModalError] = useState('');

  // Add New Master Sub-Process Modal State
  const [showAddSubProcessModal, setShowAddSubProcessModal] = useState(false);
  const [newSubProcessName, setNewSubProcessName] = useState('');
  const [newSubProcessDesc, setNewSubProcessDesc] = useState('');
  const [addSubProcessError, setAddSubProcessError] = useState('');
  const [savingSubProcess, setSavingSubProcess] = useState(false);

  // Add New Unit Modal State
  const [showAddUnitModal, setShowAddUnitModal] = useState(false);
  const [targetUnitRowType, setTargetUnitRowType] = useState<'CHEMICAL' | 'COLOR'>('CHEMICAL');
  const [targetUnitRowIndex, setTargetUnitRowIndex] = useState<number | null>(null);
  const [targetSubProcessIndex, setTargetSubProcessIndex] = useState<number | null>(null);
  const [targetSubProcessChemIndex, setTargetSubProcessChemIndex] = useState<number | null>(null);
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitDesc, setNewUnitDesc] = useState('');
  const [addUnitError, setAddUnitError] = useState('');
  const [savingUnit, setSavingUnit] = useState(false);

  const [loadingMasters, setLoadingMasters] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const fetchMasters = useCallback(() => {
    return Promise.all([
      api.get('/customers?all=true'),
      api.get('/weavers?all=true'),
      api.get('/qualities?all=true'),
      api.get('/colors?all=true'),
      api.get('/processes?all=true').catch(() => ({ data: [] })),
      api.get('/processes/sub-processes').catch(() => ({ data: [] })),
      api.get('/processes/parameter-catalog').catch(() => ({ data: [] })),
      api.get('/chemicals?all=true').catch(() => ({ data: [] })),
      api.get('/chemicals/units').catch(() => ({ data: [] })),
    ])
      .then(([cRes, wRes, qRes, colRes, pRes, spRes, paramRes, chemRes, unitRes]: any) => {
        const getList = (r: any) => (Array.isArray(r?.data) ? r.data : (r?.data?.data || []));
        const activeCustomers = getList(cRes).filter((i: any) => i.is_active !== false);
        const activeWeavers = getList(wRes).filter((i: any) => i.is_active !== false);
        const activeQualities = getList(qRes).filter((i: any) => i.is_active !== false);
        const activeColors = getList(colRes).filter((i: any) => i.is_active !== false);
        const activeProcesses = getList(pRes).filter((i: any) => i.is_active !== false);
        const activeChemicals = getList(chemRes).filter((i: any) => i.is_active !== false);

        setCustomers(activeCustomers);
        setWeavers(activeWeavers);
        setQualities(activeQualities);
        setColors(activeColors);
        setProcesses(activeProcesses);
        setChemicals(activeChemicals);

        if (Array.isArray(spRes?.data) && spRes.data.length > 0) {
          setSubProcessesMaster(spRes.data);
        }

        if (Array.isArray(unitRes?.data) && unitRes.data.length > 0) {
          const unitNames = unitRes.data.map((u: any) => u.unit_name || u.name || u).filter(Boolean);
          setChemicalUnits(Array.from(new Set([...DEFAULT_CHEMICAL_DOSING_UNITS, ...unitNames])));
        }

        if (Array.isArray(paramRes.data) && paramRes.data.length > 0) {
          const mapped = paramRes.data.reduce((acc: any, p: any) => {
            acc[p.id] = p;
            return acc;
          }, { ...PARAMETER_MAP });
          setParamMap(mapped);
        }
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load master options');
      })
      .finally(() => setLoadingMasters(false));
  }, []);


  const handleSaveNewUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitName.trim()) {
      setAddUnitError('Unit name cannot be empty.');
      return;
    }
    setSavingUnit(true);
    setAddUnitError('');

    try {
      const res = await api.post('/chemicals/units', {
        unit_name: newUnitName.trim(),
        description: newUnitDesc.trim() || undefined,
      });
      const createdUnitName = res.data?.unit_name || newUnitName.trim();
      setChemicalUnits((prev) => Array.from(new Set([...prev, createdUnitName])));

      if (targetSubProcessIndex !== null && targetSubProcessChemIndex !== null) {
        const updated = [...stepSubProcesses];
        if (updated[targetSubProcessIndex]?.chemicals?.[targetSubProcessChemIndex]) {
          updated[targetSubProcessIndex].chemicals![targetSubProcessChemIndex].unit = createdUnitName;
          setStepSubProcesses(updated);
        }
      } else if (targetUnitRowType === 'CHEMICAL' && targetUnitRowIndex !== null && targetUnitRowIndex >= 0) {
        const updated = [...stepChemicals];
        if (updated[targetUnitRowIndex]) {
          updated[targetUnitRowIndex].unit = createdUnitName;
          setStepChemicals(updated);
        }
      } else if (targetUnitRowType === 'COLOR' && targetUnitRowIndex !== null && targetUnitRowIndex >= 0) {
        const updated = [...stepColors];
        if (updated[targetUnitRowIndex]) {
          updated[targetUnitRowIndex].unit = createdUnitName;
          setStepColors(updated);
        }
      }

      setShowAddUnitModal(false);
      setNewUnitName('');
      setNewUnitDesc('');
      setTargetUnitRowIndex(null);
      setTargetSubProcessIndex(null);
      setTargetSubProcessChemIndex(null);
    } catch (err: any) {
      if (err.response?.status === 409) {
        setAddUnitError(err.response.data?.message || `Unit "${newUnitName.trim()}" already exists.`);
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setAddUnitError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed.'));
      } else {
        setAddUnitError(err.response?.data?.message || 'Failed to save unit.');
      }
    } finally {
      setSavingUnit(false);
    }
  };

  const handleSaveNewSubProcess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubProcessName.trim()) {
      setAddSubProcessError('Sub-process name cannot be empty.');
      return;
    }
    setSavingSubProcess(true);
    setAddSubProcessError('');

    try {
      const res = await api.post('/processes/sub-processes', {
        sub_process_name: newSubProcessName.trim(),
        description: newSubProcessDesc.trim() || undefined,
      });
      const created = res.data;
      setSubProcessesMaster((prev) => [...prev, created]);
      setShowAddSubProcessModal(false);
      setNewSubProcessName('');
      setNewSubProcessDesc('');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setAddSubProcessError(err.response.data?.message || `Sub-process "${newSubProcessName.trim()}" already exists.`);
      } else {
        setAddSubProcessError(err.response?.data?.message || 'Failed to save sub-process.');
      }
    } finally {
      setSavingSubProcess(false);
    }
  };

  useEffect(() => {
    fetchMasters();
  }, [fetchMasters]);

  // Handle Duplication Pre-population
  useEffect(() => {
    if (duplicateRecipeId && processes.length > 0) {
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

          if (rec.steps && Array.isArray(rec.steps)) {
            const mappedSteps: ProcessStepDraft[] = rec.steps.map((s: any, idx: number) => {
              const proc = processes.find((p) => p.id === s.process_id);
              const pParams: Record<string, string> = { ...(s.parameters || {}) };
              if (s.temperature_target) pParams['TEMP_TARGET'] = String(s.temperature_target);
              if (s.ramp_rate) pParams['RAMP_RATE'] = String(s.ramp_rate);
              if (s.dwell_time) pParams['DWELL_TIME'] = String(s.dwell_time);

              return {
                tempId: `dup-step-${idx}-${Date.now()}`,
                sequence_no: s.sequence_no || idx + 1,
                process_id: s.process_id,
                process_name: s.process_name || proc?.process_name || s.process_id,
                process_code: s.process_code || proc?.process_code || '',
                required_machine_class: s.required_machine_class || proc?.required_machine_class || '',
                applicable_parameters: s.applicable_parameters || proc?.applicable_parameters || [],
                temperature_target: s.temperature_target ? String(s.temperature_target) : null,
                ramp_rate: s.ramp_rate ? String(s.ramp_rate) : null,
                dwell_time: s.dwell_time ? String(s.dwell_time) : null,
                parameters: pParams,
                chemicals: s.chemicals || [],
                colors: s.colors || [],
                sub_processes: s.sub_processes || [],
              };
            });
            setSteps(mappedSteps);
          }
        })
        .catch((err: any) => {
          setError(err.response?.data?.message || 'Failed to load source recipe for duplication');
        });
    } else if (duplicateTrialId && processes.length > 0) {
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

          if (trialData.steps && Array.isArray(trialData.steps)) {
            const mappedSteps: ProcessStepDraft[] = trialData.steps.map((s: any, idx: number) => {
              const proc = processes.find((p) => p.id === s.process_id);
              const pParams: Record<string, string> = { ...(s.parameters || {}) };
              if (s.temperature_target) pParams['TEMP_TARGET'] = String(s.temperature_target);
              if (s.ramp_rate) pParams['RAMP_RATE'] = String(s.ramp_rate);
              if (s.dwell_time) pParams['DWELL_TIME'] = String(s.dwell_time);

              return {
                tempId: `dup-step-${idx}-${Date.now()}`,
                sequence_no: s.sequence_no || idx + 1,
                process_id: s.process_id,
                process_name: s.process_name || proc?.process_name || s.process_id,
                process_code: s.process_code || proc?.process_code || '',
                required_machine_class: s.required_machine_class || proc?.required_machine_class || '',
                applicable_parameters: s.applicable_parameters || proc?.applicable_parameters || [],
                temperature_target: s.temperature_target ? String(s.temperature_target) : null,
                ramp_rate: s.ramp_rate ? String(s.ramp_rate) : null,
                dwell_time: s.dwell_time ? String(s.dwell_time) : null,
                gsm: s.gsm ? String(s.gsm) : null,
                glm: s.glm ? String(s.glm) : null,
                parameters: pParams,
                technical_parameters: s.technical_parameters || [],
                chemicals: s.chemicals || [],
                colors: s.colors || [],
                sub_processes: s.sub_processes || [],
              };
            });
            setSteps(mappedSteps);
          }
        })
        .catch((err: any) => {
          setError(err.response?.data?.message || 'Failed to load source trial for duplication');
        });
    }
  }, [duplicateRecipeId, duplicateTrialId, processes]);

  const handleRestoreForm = useCallback((restored: LabTrialFormState) => {
    fetchMasters();

    if (restored.currentStep !== undefined) setActiveStep((restored.currentStep as 1 | 2) || 1);
    if (restored.customerId !== undefined) setCustomerId(restored.customerId);
    if (restored.weaverId !== undefined) setWeaverId(restored.weaverId);
    if (restored.qualityId !== undefined) setQualityId(restored.qualityId);
    if (restored.colorId !== undefined) setColorId(restored.colorId);
    if (restored.targetColor !== undefined) setTargetColor(restored.targetColor);
    if (restored.colorDensityPercent !== undefined) setColorDensityPercent(restored.colorDensityPercent);
    if (restored.gsm !== undefined) setGsm(restored.gsm);
    if (restored.glm !== undefined) setGlm(restored.glm);
    if (restored.steps !== undefined && Array.isArray(restored.steps)) setSteps(restored.steps);

    if (restored.isStepModalOpen) {
      setIsStepModalOpen(true);
      if (restored.editingStepIndex !== undefined) setEditingStepIndex(restored.editingStepIndex);
      if (restored.selectedProcessId !== undefined) setSelectedProcessId(restored.selectedProcessId);
      if (restored.stepParams !== undefined) setStepParams(restored.stepParams);
      if (restored.stepParamRows !== undefined && Array.isArray(restored.stepParamRows)) {
        setStepParamRows(restored.stepParamRows);
      }
      if (restored.stepGsm !== undefined) setStepGsm(restored.stepGsm);
      if (restored.stepGlm !== undefined) setStepGlm(restored.stepGlm);
      if (restored.stepChemicals !== undefined && Array.isArray(restored.stepChemicals)) {
        setStepChemicals(restored.stepChemicals);
      }
      if (restored.stepColors !== undefined && Array.isArray(restored.stepColors)) {
        setStepColors(restored.stepColors);
      }
      if (restored.stepSubProcesses !== undefined && Array.isArray(restored.stepSubProcesses)) {
        setStepSubProcesses(restored.stepSubProcesses);
      }
    }
  }, [fetchMasters]);

  const { navigateToCreate } = useFormStatePreservation<LabTrialFormState>({
    formKey: 'lab_trial_new',
    onRestore: handleRestoreForm,
  });

  const getCurrentFormData = (extraState?: Partial<LabTrialFormState>): LabTrialFormState => ({
    currentStep: activeStep,
    customerId,
    weaverId,
    qualityId,
    colorId,
    targetColor,
    colorDensityPercent,
    gsm,
    glm,
    steps,
    isStepModalOpen,
    editingStepIndex,
    selectedProcessId,
    stepParams,
    stepChemicals,
    stepColors,
    stepGsm,
    stepGlm,
    stepSubProcesses,
    ...extraState,
  });

  // Step modal open for add
  const handleOpenAddStep = () => {
    setEditingStepIndex(null);
    const initialProcId = processes[0]?.id || '';
    setSelectedProcessId(initialProcId);
    setStepParams({});
    setStepParamRows([{}]);
    setStepChemicals([]);
    setStepColors([]);
    setStepSubProcesses([]);
    setStepGsm(null);
    setStepGlm(null);
    setStepModalError('');
    setIsStepModalOpen(true);
  };

  // Step modal open for edit
  const handleOpenEditStep = (index: number) => {
    const s = steps[index];
    setEditingStepIndex(index);
    setSelectedProcessId(s.process_id);

    const initialParams: Record<string, string> = { ...(s.parameters || {}) };
    if (s.temperature_target) initialParams['TEMP_TARGET'] = String(s.temperature_target);
    if (s.ramp_rate) initialParams['RAMP_RATE'] = String(s.ramp_rate);
    if (s.dwell_time) initialParams['DWELL_TIME'] = String(s.dwell_time);

    let initialRows: Record<string, string>[] = [];
    if (s.technical_parameters && Array.isArray(s.technical_parameters) && s.technical_parameters.length > 0) {
      initialRows = s.technical_parameters.map((r) => ({ ...r }));
    } else if (s.temperature_target || s.ramp_rate || s.dwell_time || (s.parameters && Object.keys(s.parameters).length > 0)) {
      initialRows = [{
        ...(s.temperature_target ? { TEMP_TARGET: String(s.temperature_target) } : {}),
        ...(s.ramp_rate ? { RAMP_RATE: String(s.ramp_rate) } : {}),
        ...(s.dwell_time ? { DWELL_TIME: String(s.dwell_time) } : {}),
        ...(s.parameters || {}),
      }];
    } else {
      initialRows = [{}];
    }

    setStepParams(initialParams);
    setStepParamRows(initialRows);
    setStepGsm(s.gsm || null);
    setStepGlm(s.glm || null);

    setStepChemicals(
      s.chemicals && Array.isArray(s.chemicals)
        ? s.chemicals.map((c: any) => ({
            chemical_id: c.chemical_id,
            dosage: String(c.dosage || ''),
            unit: c.unit || '%',
          }))
        : []
    );

    setStepColors(
      s.colors && Array.isArray(s.colors)
        ? s.colors.map((col: any) => ({
            color_id: col.color_id,
            dosage: String(col.dosage || ''),
            unit: col.unit || 'g/L',
          }))
        : []
    );

    setStepSubProcesses(
      s.sub_processes && Array.isArray(s.sub_processes)
        ? s.sub_processes.map((sp: any, spIdx: number) => ({
            id: sp.id,
            sub_process_id: sp.sub_process_id || undefined,
            sub_process_name: sp.sub_process_name,
            sequence_no: sp.sequence_no || spIdx + 1,
            temperature_target: sp.temperature_target ? String(sp.temperature_target) : '',
            dwell_time: sp.dwell_time ? String(sp.dwell_time) : '',
            chemicals: sp.chemicals && Array.isArray(sp.chemicals)
              ? sp.chemicals.map((c: any) => ({
                  chemical_id: c.chemical_id,
                  dosage: String(c.dosage || ''),
                  unit: c.unit || 'g/L',
                }))
              : [],
          }))
        : []
    );

    setStepModalError('');
    setIsStepModalOpen(true);
  };

  const handleAddSubProcessTop = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const defaultMaster = subProcessesMaster && subProcessesMaster.length > 0 ? subProcessesMaster[0] : null;
    const defaultName = defaultMaster?.sub_process_name || 'Cold Wash';
    const defaultId = defaultMaster?.id || undefined;

    const newSp: SubProcessDraft = {
      id: `sp-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      sub_process_name: defaultName,
      sub_process_id: defaultId,
      sequence_no: 1,
      temperature_target: '',
      dwell_time: '',
      chemicals: [],
    };

    setStepSubProcesses((prev) => {
      const currentList = Array.isArray(prev) ? prev : [];
      return [newSp, ...currentList].map((item, idx) => ({
        ...item,
        sequence_no: idx + 1,
      }));
    });
  };

  const handleAddSubProcessBottom = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const defaultMaster = subProcessesMaster && subProcessesMaster.length > 0 ? subProcessesMaster[0] : null;
    const defaultName = defaultMaster?.sub_process_name || 'Cold Wash';
    const defaultId = defaultMaster?.id || undefined;

    setStepSubProcesses((prev) => {
      const currentList = Array.isArray(prev) ? prev : [];
      const newSp: SubProcessDraft = {
        id: `sp-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        sub_process_name: defaultName,
        sub_process_id: defaultId,
        sequence_no: currentList.length + 1,
        temperature_target: '',
        dwell_time: '',
        chemicals: [],
      };
      return [...currentList, newSp].map((item, idx) => ({
        ...item,
        sequence_no: idx + 1,
      }));
    });
  };

  // Step Modal save
  const handleSaveStep = (e: React.FormEvent) => {
    e.preventDefault();
    setStepModalError('');

    const proc = processes.find((p) => p.id === selectedProcessId);
    if (!proc) {
      setStepModalError('Please select a valid process operation');
      return;
    }

    const applicableParamIds: string[] = Array.isArray(proc.applicable_parameters)
      ? proc.applicable_parameters
      : [];

    // Filter/prune parameters to only those applicable to this selected process
    const filteredParams: Record<string, string> = {};
    for (const pId of applicableParamIds) {
      if (pId !== 'COLOR_COMPOSITION') {
        if (stepParams[pId] !== undefined && stepParams[pId] !== '') {
          filteredParams[pId] = stepParams[pId];
        }
      }
    }

    // Validate GSM if provided
    let validatedGsm: string | null = null;
    if (stepGsm !== null && stepGsm.trim() !== '') {
      const gVal = parseFloat(stepGsm);
      if (isNaN(gVal) || gVal < 0) {
        setStepModalError('Step GSM must be a valid non-negative number.');
        return;
      }
      validatedGsm = stepGsm.trim();
    }

    // Validate GLM if provided
    let validatedGlm: string | null = null;
    if (stepGlm !== null && stepGlm.trim() !== '') {
      const gVal = parseFloat(stepGlm);
      if (isNaN(gVal) || gVal < 0) {
        setStepModalError('Step GLM must be a valid non-negative number.');
        return;
      }
      validatedGlm = stepGlm.trim();
    }

    // Validate Chemicals if any rows added
    const validatedChemicals: { chemical_id: string; dosage: string; unit: string }[] = [];
    if (stepChemicals.length > 0) {
      for (let i = 0; i < stepChemicals.length; i++) {
        const chem = stepChemicals[i];
        if (!chem.chemical_id) {
          setStepModalError(`Please select a chemical for chemical row #${i + 1}.`);
          return;
        }
        const dosageVal = parseFloat(chem.dosage);
        if (isNaN(dosageVal) || dosageVal <= 0) {
          setStepModalError(`Chemical dosage in row #${i + 1} must be a valid number greater than zero.`);
          return;
        }
        if (!chem.unit || !chem.unit.trim()) {
          setStepModalError(`Please select a valid unit for chemical row #${i + 1}.`);
          return;
        }
        validatedChemicals.push({
          chemical_id: chem.chemical_id,
          dosage: String(dosageVal),
          unit: chem.unit.trim(),
        });
      }
    }

    // Validate Colors if any rows added
    const validatedColors: { color_id: string; dosage: string; unit: string }[] = [];
    if (stepColors.length > 0) {
      for (let i = 0; i < stepColors.length; i++) {
        const col = stepColors[i];
        if (!col.color_id) {
          setStepModalError(`Please select a color for color row #${i + 1}.`);
          return;
        }
        const dosageVal = parseFloat(col.dosage);
        if (isNaN(dosageVal) || dosageVal <= 0) {
          setStepModalError(`Color dosage in row #${i + 1} must be a valid number greater than zero.`);
          return;
        }
        if (!col.unit || !col.unit.trim()) {
          setStepModalError(`Please select a valid unit for color row #${i + 1}.`);
          return;
        }
        validatedColors.push({
          color_id: col.color_id,
          dosage: String(dosageVal),
          unit: col.unit.trim(),
        });
      }
    }

    // Validate Sub-Processes if any rows added
    const validatedSubProcesses: SubProcessDraft[] = [];
    if (stepSubProcesses.length > 0) {
      for (let i = 0; i < stepSubProcesses.length; i++) {
        const sp = stepSubProcesses[i];
        if (!sp.sub_process_name || !sp.sub_process_name.trim()) {
          setStepModalError(`Please enter or select a name for sub-process #${i + 1}.`);
          return;
        }

        const spChems: { chemical_id: string; dosage: string; unit: string }[] = [];
        if (sp.chemicals && Array.isArray(sp.chemicals)) {
          for (let j = 0; j < sp.chemicals.length; j++) {
            const chem = sp.chemicals[j];
            if (!chem.chemical_id) {
              setStepModalError(`Please select a chemical for sub-process #${i + 1} (${sp.sub_process_name}) row #${j + 1}.`);
              return;
            }
            const dosageVal = parseFloat(chem.dosage);
            if (isNaN(dosageVal) || dosageVal <= 0) {
              setStepModalError(`Chemical dosage in sub-process #${i + 1} (${sp.sub_process_name}) row #${j + 1} must be greater than zero.`);
              return;
            }
            if (!chem.unit || !chem.unit.trim()) {
              setStepModalError(`Please select a unit for sub-process #${i + 1} (${sp.sub_process_name}) chemical row #${j + 1}.`);
              return;
            }
            spChems.push({
              chemical_id: chem.chemical_id,
              dosage: String(dosageVal),
              unit: chem.unit.trim(),
            });
          }
        }

        validatedSubProcesses.push({
          id: sp.id,
          sub_process_id: sp.sub_process_id || undefined,
          sub_process_name: sp.sub_process_name.trim(),
          sequence_no: i + 1,
          temperature_target: sp.temperature_target ? String(sp.temperature_target) : null,
          dwell_time: sp.dwell_time ? String(sp.dwell_time) : null,
          chemicals: spChems,
        });
      }
    }

    const cleanedParamRows = stepParamRows.filter((row) =>
      Object.values(row).some((v) => v !== undefined && String(v).trim() !== '')
    );
    const finalParamRows = cleanedParamRows.length > 0 ? cleanedParamRows : [{}];

    const existingStep = editingStepIndex !== null ? steps[editingStepIndex] : null;
    const tempTarget = existingStep?.temperature_target ?? (finalParamRows[0]?.['TEMP_TARGET'] || filteredParams['TEMP_TARGET'] || null);
    const rampRate = existingStep?.ramp_rate ?? (finalParamRows[0]?.['RAMP_RATE'] || filteredParams['RAMP_RATE'] || null);
    const dwellTime = existingStep?.dwell_time ?? (finalParamRows[0]?.['DWELL_TIME'] || filteredParams['DWELL_TIME'] || null);

    if (editingStepIndex !== null) {
      // Edit existing step
      const updated = [...steps];
      updated[editingStepIndex] = {
        ...updated[editingStepIndex],
        process_id: proc.id,
        process_name: proc.process_name,
        process_code: proc.process_code,
        required_machine_class: proc.required_machine_class,
        applicable_parameters: applicableParamIds,
        temperature_target: tempTarget,
        ramp_rate: rampRate,
        dwell_time: dwellTime,
        gsm: validatedGsm,
        glm: validatedGlm,
        parameters: filteredParams,
        technical_parameters: finalParamRows,
        chemicals: validatedChemicals,
        colors: validatedColors,
        sub_processes: validatedSubProcesses,
      };
      setSteps(updated);
    } else {
      // Add new step
      const newStepDraft: ProcessStepDraft = {
        tempId: `draft-step-${Date.now()}-${Math.random()}`,
        sequence_no: steps.length + 1,
        process_id: proc.id,
        process_name: proc.process_name,
        process_code: proc.process_code,
        required_machine_class: proc.required_machine_class,
        applicable_parameters: applicableParamIds,
        temperature_target: tempTarget,
        ramp_rate: rampRate,
        dwell_time: dwellTime,
        gsm: validatedGsm,
        glm: validatedGlm,
        parameters: filteredParams,
        technical_parameters: finalParamRows,
        chemicals: validatedChemicals,
        colors: validatedColors,
        sub_processes: validatedSubProcesses,
      };
      setSteps([...steps, newStepDraft]);
    }

    setIsStepModalOpen(false);
    setEditingStepIndex(null);
  };

  const handleRemoveStep = (index: number) => {
    const updated = steps.filter((_, i) => i !== index);
    setSteps(updated.map((s, idx) => ({ ...s, sequence_no: idx + 1 })));
  };

  const handleMoveStep = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= steps.length) return;
    const updated = [...steps];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    setSteps(updated.map((s, idx) => ({ ...s, sequence_no: idx + 1 })));
  };

  // Drag & Drop Handlers
  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === dropIndex) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }
    handleMoveStep(draggedIndex, dropIndex);
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleProceedToSteps = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qualityId) {
      setError('Please select a Fabric Quality before configuring process steps.');
      return;
    }
    setError('');
    setActiveStep(2);
  };

  const handleSubmitTrial = async (mode: 'DRAFT' | 'SUBMIT_FOR_APPROVAL' | 'DIRECT_APPROVE' = 'SUBMIT_FOR_APPROVAL') => {
    if (!qualityId) {
      setError('Please select a Fabric Quality.');
      setActiveStep(1);
      return;
    }

    if (mode === 'SUBMIT_FOR_APPROVAL' || mode === 'DIRECT_APPROVE') {
      if (steps.length === 0) {
        setError('Please add at least one process step before submitting the Lab Trial.');
        return;
      }
    }

    setSubmitting(true);
    setError('');

    try {
      const payloadSteps = steps.map((s, idx) => ({
        sequence_no: idx + 1,
        process_id: s.process_id,
        temperature_target: s.temperature_target || undefined,
        ramp_rate: s.ramp_rate || undefined,
        dwell_time: s.dwell_time || undefined,
        gsm: s.gsm || undefined,
        glm: s.glm || undefined,
        technical_parameters: s.technical_parameters && Array.isArray(s.technical_parameters) && s.technical_parameters.length > 0
          ? s.technical_parameters
          : undefined,
        chemicals: s.chemicals && Array.isArray(s.chemicals) && s.chemicals.length > 0
          ? s.chemicals.map((c: any) => ({
              chemical_id: c.chemical_id,
              dosage: String(c.dosage),
              unit: c.unit,
            }))
          : undefined,
        colors: s.colors && Array.isArray(s.colors) && s.colors.length > 0
          ? s.colors.map((col: any) => ({
              color_id: col.color_id,
              dosage: String(col.dosage),
              unit: col.unit,
            }))
          : undefined,
        sub_processes: s.sub_processes && Array.isArray(s.sub_processes) && s.sub_processes.length > 0
          ? s.sub_processes.map((sp: any, spIdx: number) => ({
              sub_process_id: sp.sub_process_id || undefined,
              sub_process_name: sp.sub_process_name.trim(),
              sequence_no: sp.sequence_no || (spIdx + 1),
              temperature_target: sp.temperature_target || undefined,
              dwell_time: sp.dwell_time || undefined,
              chemicals: sp.chemicals && Array.isArray(sp.chemicals) && sp.chemicals.length > 0
                ? sp.chemicals.map((c: any) => ({
                    chemical_id: c.chemical_id,
                    dosage: String(c.dosage),
                    unit: c.unit,
                  }))
                : undefined,
            }))
          : undefined,
      }));

      const res = await api.post('/lab-trials', {
        customer_id: customerId || undefined,
        weaver_id: weaverId || undefined,
        quality_id: qualityId || undefined,
        color_id: colorId || undefined,
        target_color: targetColor.trim() || undefined,
        color_density_percent: colorDensityPercent || '0.00',
        gsm: gsm.trim() || undefined,
        glm: glm.trim() || undefined,
        steps: payloadSteps,
      });

      const createdTrialId = res.data.id;

      if (mode === 'SUBMIT_FOR_APPROVAL') {
        await api.post(`/lab-trials/${createdTrialId}/submit-for-approval`);
      } else if (mode === 'DIRECT_APPROVE') {
        await api.post(`/lab-trials/${createdTrialId}/approve`, {});
      }

      if (returnUrl) {
        const delim = returnUrl.includes('?') ? '&' : '?';
        router.push(`${returnUrl}${delim}created_entity_id=${createdTrialId}&target_key=${encodeURIComponent(targetKey || '')}`);
      } else if (fromInwardId) {
        router.push(`/inward/${fromInwardId}`);
      } else {
        router.push(`/lab/${createdTrialId}`);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save lab trial');
      setSubmitting(false);
    }
  };

  const cancelHref = returnUrl || (fromInwardId ? `/inward/${fromInwardId}` : '/lab');

  const selectedProc = processes.find((p) => p.id === selectedProcessId);
  const applicableParamIds: string[] = Array.isArray(selectedProc?.applicable_parameters)
    ? selectedProc.applicable_parameters
    : [];

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {duplicateSourceInfo ? 'Duplicate Recipe / Trial' : 'New Lab Process Trial'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {duplicateSourceInfo
              ? `Creating a new recipe based on ${duplicateSourceInfo.type === 'RECIPE' ? 'Master Recipe' : 'Lab Trial'} ${duplicateSourceInfo.code}. Will be submitted as PENDING approval.`
              : 'Configure basic trial bindings and initialize the production process route sequence.'}
          </p>
        </div>
        <Link href={cancelHref} className="text-sm text-slate-600 hover:text-slate-900 font-medium">
          {returnUrl || fromInwardId ? '← Return to Inward Stock' : '← Back to Lab Trials'}
        </Link>
      </div>

      {/* Duplicate Notice Banner */}
      {duplicateSourceInfo && (
        <div className="bg-purple-50 border-2 border-purple-300 rounded-lg p-4 flex items-start gap-3 shadow-xs">
          <div className="p-2 bg-purple-100 text-purple-700 rounded-full shrink-0 mt-0.5">
            <Copy className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-purple-900">
              Duplicating from {duplicateSourceInfo.type === 'RECIPE' ? 'Master Recipe' : 'Lab Trial'}{' '}
              <span className="font-mono">{duplicateSourceInfo.code}</span>
            </h3>
            <p className="text-xs text-purple-700 mt-0.5">
              Technical process steps, order sequence, and configured parameters have been pre-populated.
              Review/change the case-specific bindings (Customer, Quality, Weaver, Target Color) below.
              The new recipe will be submitted in <strong>PENDING APPROVAL</strong> status.
            </p>
          </div>
        </div>
      )}

      {/* Stepper Navigation */}
      <div className="flex items-center justify-center gap-4 bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveStep(1)}
          className={`flex items-center gap-2 px-4 py-2 rounded-md font-semibold text-xs transition ${
            activeStep === 1
              ? 'bg-purple-600 text-white shadow-sm'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center text-[10px]">
            1
          </span>
          Basic Trial Details
        </button>

        <span className="text-slate-300">→</span>

        <button
          type="button"
          onClick={() => {
            if (qualityId) {
              setActiveStep(2);
            } else {
              setError('Please select a Fabric Quality in Step 1 first.');
            }
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-md font-semibold text-xs transition ${
            activeStep === 2
              ? 'bg-purple-600 text-white shadow-sm'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center text-[10px]">
            2
          </span>
          Process Step Route ({steps.length})
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-50 text-red-700 rounded-lg border border-red-200 text-sm">
          {error}
        </div>
      )}

      {/* STEP 1: Basic Trial Details */}
      {activeStep === 1 && (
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
                <option value="">-- Select Quality --</option>
                {qualities.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.quality_name} ({q.quality_code})
                  </option>
                ))}
              </select>
            </div>

            {/* Color */}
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
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-xs transition flex items-center gap-2"
            >
              <span>Continue to Process Steps</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {/* STEP 2: Process Steps Setup */}
      {activeStep === 2 && (
        <div className="bg-white rounded-lg shadow-xs border border-slate-200 p-6 space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Layers className="w-5 h-5 text-blue-600" />
                <span>Step 2: Configure Process Route Sequence</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Add, configure, and reorder the required sequence of unit operations for this formulation.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenAddStep}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs transition flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add Process Step</span>
            </button>
          </div>

          {/* Steps List */}
          {steps.length === 0 ? (
            <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-lg bg-slate-50 space-y-3">
              <Settings2 className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">No process steps added yet.</p>
              <p className="text-xs text-slate-400">
                A Lab Trial requires at least one process step (e.g. Scouring, Dyeing, Washing).
              </p>
              <button
                type="button"
                onClick={handleOpenAddStep}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs transition inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add First Step</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {steps.map((step, idx) => {
                const applicableIds: string[] = step.applicable_parameters || [];
                const scalarIds = applicableIds.filter((pId) => pId !== 'COLOR_COMPOSITION');

                const configuredScalars = scalarIds.filter((pId) => {
                  const val =
                    pId === 'TEMP_TARGET'
                      ? step.temperature_target || step.parameters?.[pId]
                      : pId === 'RAMP_RATE'
                      ? step.ramp_rate || step.parameters?.[pId]
                      : pId === 'DWELL_TIME'
                      ? step.dwell_time || step.parameters?.[pId]
                      : step.parameters?.[pId];
                  return val !== undefined && val !== null && val !== '';
                });

                return (
                  <div
                    key={step.tempId}
                    draggable
                    onDragStart={() => handleDragStart(idx)}
                    onDragOver={(e) => handleDragOver(e, idx)}
                    onDrop={(e) => handleDrop(e, idx)}
                    onDragEnd={handleDragEnd}
                    className={`border rounded-lg p-4 bg-slate-50 space-y-2.5 transition ${
                      draggedIndex === idx ? 'opacity-40 border-dashed border-blue-500' : 'border-slate-200'
                    } ${dragOverIndex === idx && draggedIndex !== idx ? 'border-2 border-blue-600 bg-blue-50/30' : ''}`}
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-3">
                        <div
                          className="cursor-grab active:cursor-grabbing p-1 text-slate-400 hover:text-slate-600"
                          title="Drag to reorder"
                        >
                          <GripVertical className="w-5 h-5" />
                        </div>
                        <span className="w-7 h-7 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0 shadow-2xs">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 text-sm">{step.process_name}</span>
                            {step.required_machine_class && (
                              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-200">
                                {step.required_machine_class}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveStep(idx, idx - 1)}
                          title="Move step up"
                          className="p-1.5 text-slate-500 hover:text-slate-800 disabled:opacity-30 rounded-lg hover:bg-slate-200 transition"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === steps.length - 1}
                          onClick={() => handleMoveStep(idx, idx + 1)}
                          title="Move step down"
                          className="p-1.5 text-slate-500 hover:text-slate-800 disabled:opacity-30 rounded-lg hover:bg-slate-200 transition"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEditStep(idx)}
                          className="p-1.5 text-blue-600 hover:text-blue-800 rounded-lg hover:bg-blue-50 transition"
                          title="Edit Parameters"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveStep(idx)}
                          className="p-1.5 text-red-500 hover:text-red-700 rounded-lg hover:bg-red-50 transition"
                          title="Remove Step"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Technical Parameters Table Rendered */}
                    {(() => {
                      const stepRows: Record<string, string>[] =
                        step.technical_parameters && Array.isArray(step.technical_parameters) && step.technical_parameters.length > 0
                          ? step.technical_parameters
                          : (step.temperature_target || step.ramp_rate || step.dwell_time || (step.parameters && Object.keys(step.parameters).length > 0))
                          ? [{
                              ...(step.temperature_target ? { TEMP_TARGET: String(step.temperature_target) } : {}),
                              ...(step.ramp_rate ? { RAMP_RATE: String(step.ramp_rate) } : {}),
                              ...(step.dwell_time ? { DWELL_TIME: String(step.dwell_time) } : {}),
                              ...(step.parameters || {}),
                            }]
                          : [];

                      const paramCols = configuredScalars.length > 0
                        ? configuredScalars
                        : ['TEMP_TARGET', 'RAMP_RATE', 'DWELL_TIME'];

                      return stepRows.length > 0 ? (
                        <div className="overflow-x-auto rounded border border-slate-200 bg-white shadow-2xs">
                          <table className="w-full text-xs text-left border-collapse">
                            <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200 uppercase text-[10px]">
                              <tr>
                                <th className="py-1 px-2 w-8 text-center text-slate-400">#</th>
                                {paramCols.map((pId) => {
                                  const def = paramMap[pId] || PARAMETER_MAP[pId] || { name: pId.replace(/_/g, ' '), unit: '' };
                                  return (
                                    <th key={pId} className="py-1 px-2">
                                      {def.name}{def.unit ? ` (${def.unit})` : ''}
                                    </th>
                                  );
                                })}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {stepRows.map((r, rIdx) => (
                                <tr key={rIdx} className="hover:bg-slate-50/50">
                                  <td className="py-1 px-2 text-center font-bold text-slate-400 text-[10px]">{rIdx + 1}</td>
                                  {paramCols.map((pId) => (
                                    <td key={pId} className="py-1 px-2 font-mono font-medium text-slate-900 text-[11px]">
                                      {r[pId] || '-'}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="p-2 bg-slate-50 rounded border border-slate-200 text-slate-400 italic text-[11px]">
                          No technical parameters configured
                        </div>
                      );
                    })()}

                      {/* Step Colors Summary */}
                      {step.colors && step.colors.length > 0 && (
                        <div className="p-2 bg-purple-50/70 border border-purple-200 rounded text-xs space-y-1">
                          <span className="font-bold text-purple-900 uppercase text-[10px] tracking-wider">
                            Colors ({step.colors.length}):
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {step.colors.map((col: any, clI: number) => {
                              const cObj = colors.find((c) => c.id === col.color_id);
                              const name = col.color_name || cObj?.color_name || 'Color';
                              const swatch = getSwatchColor(cObj?.color_code, cObj?.color_name);
                              return (
                                <span
                                  key={clI}
                                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white text-purple-900 border border-purple-200 font-semibold text-[11px]"
                                >
                                  <span
                                    className="w-3 h-3 rounded-full border border-slate-300 shadow-2xs shrink-0"
                                    style={{ backgroundColor: swatch }}
                                  />
                                  <span>{name}:</span>
                                  <strong className="font-mono text-purple-700">{col.dosage} {col.unit}</strong>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Step Chemicals Summary */}
                      {step.chemicals && step.chemicals.length > 0 && (
                        <div className="p-2 bg-emerald-50/70 border border-emerald-200 rounded text-xs space-y-1">
                          <span className="font-bold text-emerald-900 uppercase text-[10px] tracking-wider">
                            Chemicals ({step.chemicals.length}):
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {step.chemicals.map((chem: any, chI: number) => {
                              const cObj = chemicals.find((c) => c.id === chem.chemical_id);
                              const name = chem.chemical_name || cObj?.chemical_name || 'Chemical';
                              return (
                                <span
                                  key={chI}
                                  className="px-2 py-0.5 rounded bg-white text-emerald-900 border border-emerald-200 font-semibold text-[11px]"
                                >
                                  {name}: <strong className="font-mono text-emerald-700">{chem.dosage} {chem.unit}</strong>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Step GSM & GLM Summary */}
                      {(step.gsm || step.glm) && (
                        <div className="p-2 bg-blue-50/70 border border-blue-200 rounded text-xs space-y-1">
                          <span className="font-bold text-blue-900 uppercase text-[10px] tracking-wider">
                            Target Fabric Weight:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {step.gsm && (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white text-blue-900 border border-blue-200 font-semibold text-[11px]">
                                <span>GSM:</span>
                                <strong className="font-mono text-blue-700">{step.gsm} g/m²</strong>
                              </span>
                            )}
                            {step.glm && (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white text-indigo-900 border border-indigo-200 font-semibold text-[11px]">
                                <span>GLM:</span>
                                <strong className="font-mono text-indigo-700">{step.glm} g/m</strong>
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Step Sub-Processes Summary */}
                      {step.sub_processes && step.sub_processes.length > 0 && (
                        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-2">
                          <span className="font-bold text-slate-800 uppercase text-[10px] tracking-wider flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-blue-600 inline-block" />
                            Ordered Sub-Processes ({step.sub_processes.length}):
                          </span>
                          <div className="space-y-1.5 pl-2 border-l-2 border-blue-400">
                            {step.sub_processes.map((sp: any, spIdx: number) => (
                              <div key={spIdx} className="bg-white p-2 rounded border border-slate-200 space-y-1">
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold text-slate-900 text-[11px]">
                                    {sp.sequence_no || spIdx + 1}. {sp.sub_process_name}
                                  </span>
                                  <div className="flex items-center gap-2 text-[10px] text-slate-600 font-mono">
                                    {sp.temperature_target && <span className="bg-slate-100 px-1.5 py-0.5 rounded">Temp: {sp.temperature_target} °C</span>}
                                    {sp.dwell_time && <span className="bg-slate-100 px-1.5 py-0.5 rounded">Time: {sp.dwell_time} min</span>}
                                  </div>
                                </div>
                                {sp.chemicals && sp.chemicals.length > 0 && (
                                  <div className="flex flex-wrap gap-1 pt-0.5">
                                    {sp.chemicals.map((ch: any, chI: number) => {
                                      const cObj = chemicals.find((c) => c.id === ch.chemical_id);
                                      const name = ch.chemical_name || cObj?.chemical_name || 'Chemical';
                                      return (
                                        <span key={chI} className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-medium">
                                          {name}: <strong className="font-mono font-bold">{ch.dosage} {ch.unit}</strong>
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                    </div>
                  );
                })}
            </div>
          )}

          {/* Action Footer */}
          <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 pt-4 border-t">
            <button
              type="button"
              onClick={() => setActiveStep(1)}
              className="px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg text-sm transition"
            >
              ← Back to Details
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmitTrial('DRAFT')}
                className="px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg text-sm transition disabled:opacity-50 flex items-center gap-1.5"
              >
                <Save className="w-4 h-4 text-slate-500" />
                <span>Save as Draft</span>
              </button>

              {user?.role === 'MILL_MASTER' ? (
                <button
                  type="button"
                  disabled={submitting || steps.length === 0}
                  onClick={() => handleSubmitTrial('DIRECT_APPROVE')}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-sm shadow-xs transition disabled:opacity-50 flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submitting ? 'Approving...' : 'Approve & Generate Recipe'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting || steps.length === 0}
                  onClick={() => handleSubmitTrial('SUBMIT_FOR_APPROVAL')}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-sm shadow-xs transition disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'Submitting...' : 'Send for Approval'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Step Setup / Parameter Configuration Modal */}
      {isStepModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-xl w-full p-6 animate-in zoom-in-95 duration-150 my-8 max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingStepIndex !== null ? 'Configure Process Step' : 'Add Process Step to Route'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select the process operation and customize the technical parameters.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsStepModalOpen(false);
                  setEditingStepIndex(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {stepModalError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
                {stepModalError}
              </div>
            )}

            <form onSubmit={handleSaveStep} className="space-y-4 overflow-y-auto flex-1 pr-1">
              {/* Process Selection */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Process Operation *
                  </label>
                  <AddNewButton
                    onAddNew={() =>
                      navigateToCreate('/processes/new', 'selectedProcessId', {
                        ...getCurrentFormData(),
                        isStepModalOpen: true,
                        editingStepIndex,
                        selectedProcessId,
                        stepParams,
                        stepChemicals,
                        stepColors,
                      })
                    }
                    allowedRoles={['MILL_MASTER', 'PRODUCTION_PLANNER']}
                  />
                </div>
                <select
                  value={selectedProcessId}
                  onChange={(e) => setSelectedProcessId(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm bg-white"
                >
                  <option value="">Select Process</option>
                  {processes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.process_name} ({p.process_code}) — {p.required_machine_class}
                    </option>
                  ))}
                </select>
              </div>

              {/* Technical Parameters — Excel-Like Table */}
              {(() => {
                const paramCols = applicableParamIds.length > 0
                  ? applicableParamIds.filter((p: string) => p !== 'COLOR_COMPOSITION')
                  : ['TEMP_TARGET', 'RAMP_RATE', 'DWELL_TIME'];

                return (
                  <div className="p-3.5 rounded-lg border border-slate-300 bg-slate-50/70 space-y-3">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-indigo-600 inline-block" />
                          Technical Parameters ({paramCols.length} Column{paramCols.length !== 1 ? 's' : ''}, {stepParamRows.length} Row{stepParamRows.length !== 1 ? 's' : ''})
                        </span>
                        <p className="text-[11px] text-slate-600">
                          Excel-like parameter table. Each row represents a condition / stage (e.g. 50–70 °C, 0.5 °C/min, 20 min).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStepParamRows([...stepParamRows, {}])}
                        className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs transition flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ Add Row</span>
                      </button>
                    </div>

                    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-2xs">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead className="bg-slate-100/90 text-slate-700 font-bold border-b border-slate-200 uppercase text-[10px] tracking-wider">
                          <tr>
                            <th className="py-2 px-2.5 w-10 text-center text-slate-400">#</th>
                            {paramCols.map((pId) => {
                              const def = paramMap[pId] || PARAMETER_MAP[pId] || { name: pId.replace(/_/g, ' '), unit: '' };
                              return (
                                <th key={pId} className="py-2 px-2.5 min-w-[130px]">
                                  <div className="flex items-center gap-1">
                                    <span>{def.name}</span>
                                    {def.unit && (
                                      <span className="text-[10px] font-normal font-mono text-slate-500 lowercase">
                                        ({def.unit})
                                      </span>
                                    )}
                                  </div>
                                </th>
                              );
                            })}
                            <th className="py-2 px-2 w-10 text-center"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {stepParamRows.map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-slate-50/60 transition">
                              <td className="py-2 px-2.5 text-center font-bold font-mono text-slate-400 text-[11px]">
                                {rIdx + 1}
                              </td>
                              {paramCols.map((pId) => {
                                const def = paramMap[pId] || PARAMETER_MAP[pId] || { name: pId.replace(/_/g, ' '), unit: '' };
                                return (
                                  <td key={pId} className="py-1.5 px-2">
                                    <input
                                      type="text"
                                      value={row[pId] || ''}
                                      onChange={(e) => {
                                        const updated = [...stepParamRows];
                                        updated[rIdx] = { ...updated[rIdx], [pId]: e.target.value };
                                        setStepParamRows(updated);
                                      }}
                                      placeholder={def.unit ? `e.g. 50–70 (${def.unit})` : 'e.g. 50–70 or value'}
                                      className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs text-slate-900 bg-white font-mono font-medium focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
                                    />
                                  </td>
                                );
                              })}
                              <td className="py-1.5 px-2 text-center">
                                <button
                                  type="button"
                                  disabled={stepParamRows.length <= 1}
                                  onClick={() => {
                                    if (stepParamRows.length <= 1) return;
                                    setStepParamRows(stepParamRows.filter((_, i) => i !== rIdx));
                                  }}
                                  className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-20 rounded hover:bg-red-50 transition cursor-pointer"
                                  title={stepParamRows.length <= 1 ? "At least one row required" : "Delete row"}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* Optional Step Colors Section */}
              <div className="p-3.5 rounded-lg border border-purple-200 bg-purple-50/30 space-y-3">
                <div className="flex justify-between items-center">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-purple-900">
                      Colors (Optional)
                    </span>
                    <p className="text-[11px] text-purple-700">
                      Add individual color components, dye formulations, and dynamic dosing for this step.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setStepColors([
                        ...stepColors,
                        { color_id: colors[0]?.id || '', dosage: '', unit: 'g/L' },
                      ])
                    }
                    className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold shadow-xs transition flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add Color</span>
                  </button>
                </div>

                {stepColors.length > 0 && (
                  <div className="space-y-2">
                    {stepColors.map((col, cIdx) => (
                      <div key={cIdx} className="flex items-center gap-2 bg-white p-2 rounded border border-purple-200">
                        <div className="flex-1">
                          <div className="flex justify-between items-center mb-0.5">
                            <label className="block text-[10px] font-semibold text-slate-500">Color *</label>
                            <button
                              type="button"
                              onClick={() => {
                                const formData = getCurrentFormData({
                                  isStepModalOpen: true,
                                  editingStepIndex,
                                  selectedProcessId,
                                  stepParams,
                                  stepChemicals,
                                  stepColors,
                                  targetColorRowIndex: cIdx,
                                });
                                setIsStepModalOpen(false);
                                navigateToCreate(
                                  '/colors/new',
                                  `stepColors[${cIdx}].color_id`,
                                  formData
                                );
                              }}
                              className="inline-flex items-center gap-0.5 text-xs font-semibold text-purple-600 hover:text-purple-800 hover:underline cursor-pointer transition"
                              title="Create and add new color"
                            >
                              + Add New Color
                            </button>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex-1">
                              <select
                                value={col.color_id}
                                onChange={(e) => {
                                  const updated = [...stepColors];
                                  updated[cIdx].color_id = e.target.value;
                                  setStepColors(updated);
                                }}
                                required
                                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 font-medium"
                              >
                                <option value="">-- Select Color --</option>
                                {colors.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.color_name} ({c.color_code})
                                  </option>
                                ))}
                              </select>
                            </div>
                            {col.color_id && (
                              <span
                                className="w-5 h-5 rounded-full border border-slate-300 shadow-2xs shrink-0 inline-block"
                                style={{
                                  backgroundColor: getSwatchColor(
                                    colors.find((c) => c.id === col.color_id)?.color_code,
                                    colors.find((c) => c.id === col.color_id)?.color_name
                                  ),
                                }}
                                title="Color Preview"
                              />
                            )}
                          </div>
                        </div>

                        <div className="w-28">
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Amount / Dosage *</label>
                          <input
                            type="number"
                            step="0.001"
                            min="0.001"
                            placeholder="e.g. 2.50"
                            value={col.dosage}
                            onChange={(e) => {
                              const updated = [...stepColors];
                              updated[cIdx].dosage = e.target.value;
                              setStepColors(updated);
                            }}
                            required
                            className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-900 bg-white font-mono text-right font-bold"
                          />
                        </div>

                        <div className="w-28">
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Basis / Unit *</label>
                          <select
                            value={col.unit}
                            onChange={(e) => {
                              if (e.target.value === '__ADD_NEW_UNIT__') {
                                setTargetUnitRowType('COLOR');
                                setTargetUnitRowIndex(cIdx);
                                setAddUnitError('');
                                setNewUnitName('');
                                setNewUnitDesc('');
                                setShowAddUnitModal(true);
                                return;
                              }
                              const updated = [...stepColors];
                              updated[cIdx].unit = e.target.value;
                              setStepColors(updated);
                            }}
                            required
                            className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs bg-white text-slate-900 font-medium"
                          >
                            <option value="">-- Select Unit --</option>
                            {chemicalUnits.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                            <option value="__ADD_NEW_UNIT__" className="text-purple-600 font-semibold bg-purple-50">
                              + Add Unit
                            </option>
                          </select>
                        </div>

                        <div className="pt-4">
                          <button
                            type="button"
                            onClick={() => setStepColors(stepColors.filter((_, i) => i !== cIdx))}
                            className="p-1.5 text-red-500 hover:text-red-700 rounded-lg hover:bg-red-50 transition cursor-pointer"
                            title="Remove color"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Optional Step Chemicals Section */}
              <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50/30 space-y-3">
                <div className="flex justify-between items-center">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                      Chemicals (Optional)
                    </span>
                    <p className="text-[11px] text-emerald-700">
                      Add chemical dosing and auxiliaries configured for this specific step.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setStepChemicals([
                        ...stepChemicals,
                        { chemical_id: chemicals[0]?.id || '', dosage: '', unit: '%' },
                      ])
                    }
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add Chemical</span>
                  </button>
                </div>

                {stepChemicals.length > 0 && (
                  <div className="space-y-2">
                    {stepChemicals.map((chem, cIdx) => (
                      <div key={cIdx} className="flex items-center gap-2 bg-white p-2 rounded border border-emerald-200">
                        <div className="flex-1">
                          <div className="flex justify-between items-center mb-0.5">
                            <label className="block text-[10px] font-semibold text-slate-500">Chemical *</label>
                            <button
                              type="button"
                              onClick={() => {
                                const formData = getCurrentFormData({
                                  isStepModalOpen: true,
                                  editingStepIndex,
                                  selectedProcessId,
                                  stepParams,
                                  stepChemicals,
                                  stepColors,
                                  targetChemRowIndex: cIdx,
                                });
                                setIsStepModalOpen(false);
                                navigateToCreate(
                                  '/chemicals/new',
                                  `stepChemicals[${cIdx}].chemical_id`,
                                  formData
                                );
                              }}
                              className="inline-flex items-center gap-0.5 text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer transition"
                              title="Create and add new chemical"
                            >
                              + Add New
                            </button>
                          </div>
                          <select
                            value={chem.chemical_id}
                            onChange={(e) => {
                              const updated = [...stepChemicals];
                              updated[cIdx].chemical_id = e.target.value;
                              setStepChemicals(updated);
                            }}
                            required
                            className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 font-medium"
                          >
                            <option value="">-- Select Chemical --</option>
                            {chemicals.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.chemical_name} {c.chemical_code ? `(${c.chemical_code})` : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="w-28">
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Amount / Dosage *</label>
                          <input
                            type="number"
                            step="0.001"
                            min="0.001"
                            placeholder="e.g. 2.00"
                            value={chem.dosage}
                            onChange={(e) => {
                              const updated = [...stepChemicals];
                              updated[cIdx].dosage = e.target.value;
                              setStepChemicals(updated);
                            }}
                            required
                            className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-900 bg-white font-mono text-right font-bold"
                          />
                        </div>

                        <div className="w-28">
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Basis / Unit *</label>
                          <select
                            value={chem.unit}
                            onChange={(e) => {
                              if (e.target.value === '__ADD_NEW_UNIT__') {
                                setTargetUnitRowType('CHEMICAL');
                                setTargetUnitRowIndex(cIdx);
                                setAddUnitError('');
                                setNewUnitName('');
                                setNewUnitDesc('');
                                setShowAddUnitModal(true);
                                return;
                              }
                              const updated = [...stepChemicals];
                              updated[cIdx].unit = e.target.value;
                              setStepChemicals(updated);
                            }}
                            required
                            className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs bg-white text-slate-900 font-medium"
                          >
                            <option value="">-- Select Unit --</option>
                            {chemicalUnits.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                            <option value="__ADD_NEW_UNIT__" className="text-purple-600 font-semibold bg-purple-50">
                              + Add Unit
                            </option>
                          </select>
                        </div>

                        <div className="pt-4">
                          <button
                            type="button"
                            onClick={() => setStepChemicals(stepChemicals.filter((_, i) => i !== cIdx))}
                            className="p-1.5 text-red-500 hover:text-red-700 rounded-lg hover:bg-red-50 transition cursor-pointer"
                            title="Remove chemical"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Optional Ordered Sub-Processes Section */}
              <div className="p-3.5 rounded-lg border border-slate-300 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-blue-600 inline-block" />
                      Ordered Sub-Processes (Optional)
                    </span>
                    <p className="text-[11px] text-slate-600">
                      Sequential sub-processes inside this main step (e.g. Cold Wash → Hot Wash → Neutralization → Cold Wash).
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddSubProcessModal(true)}
                      className="px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold shadow-2xs transition flex items-center gap-1 cursor-pointer"
                      title="Add a new Sub-Process to Master"
                    >
                      <Plus className="w-3.5 h-3.5 text-slate-500" />
                      <span>+ New Master</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddSubProcessTop}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition flex items-center gap-1 cursor-pointer"
                      title="Add a sub-process to the beginning"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Add Sub-Process (Top)</span>
                    </button>
                  </div>
                </div>

                {stepSubProcesses.length > 0 && (
                  <div className="space-y-3">
                    {stepSubProcesses.map((sp, spIdx) => (
                      <div key={sp.id || spIdx} className="bg-white p-3 rounded-lg border border-slate-200 space-y-2.5 shadow-2xs">
                        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                          <div className="flex items-center gap-2 flex-1">
                            <span className="w-5 h-5 bg-blue-600 text-white rounded-full flex items-center justify-center text-[11px] font-bold shrink-0">
                              {spIdx + 1}
                            </span>
                            <div className="flex-1 max-w-xs">
                              <select
                                value={sp.sub_process_name}
                                onChange={(e) => {
                                  const updated = [...stepSubProcesses];
                                  const match = subProcessesMaster.find((m) => m.sub_process_name === e.target.value);
                                  updated[spIdx].sub_process_name = e.target.value;
                                  updated[spIdx].sub_process_id = match?.id || undefined;
                                  setStepSubProcesses(updated);
                                }}
                                className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs bg-white text-slate-900 font-bold"
                              >
                                {subProcessesMaster.map((m) => (
                                  <option key={m.id || m.sub_process_name} value={m.sub_process_name}>
                                    {m.sub_process_name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={spIdx === 0}
                              onClick={() => {
                                if (spIdx === 0) return;
                                const updated = [...stepSubProcesses];
                                const [moved] = updated.splice(spIdx, 1);
                                updated.splice(spIdx - 1, 0, moved);
                                setStepSubProcesses(updated.map((item, idx) => ({ ...item, sequence_no: idx + 1 })));
                              }}
                              className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 rounded hover:bg-slate-100 cursor-pointer"
                              title="Move Up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={spIdx === stepSubProcesses.length - 1}
                              onClick={() => {
                                if (spIdx === stepSubProcesses.length - 1) return;
                                const updated = [...stepSubProcesses];
                                const [moved] = updated.splice(spIdx, 1);
                                updated.splice(spIdx + 1, 0, moved);
                                setStepSubProcesses(updated.map((item, idx) => ({ ...item, sequence_no: idx + 1 })));
                              }}
                              className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 rounded hover:bg-slate-100 cursor-pointer"
                              title="Move Down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const updated = stepSubProcesses.filter((_, i) => i !== spIdx);
                                setStepSubProcesses(updated.map((item, idx) => ({ ...item, sequence_no: idx + 1 })));
                              }}
                              className="p-1 text-red-500 hover:text-red-700 rounded hover:bg-red-50 ml-1 cursor-pointer"
                              title="Delete Sub-Process instance"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Parameters: Temp & Time */}
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Temperature (°C)
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              placeholder="e.g. 50"
                              value={sp.temperature_target || ''}
                              onChange={(e) => {
                                const updated = [...stepSubProcesses];
                                updated[spIdx].temperature_target = e.target.value;
                                setStepSubProcesses(updated);
                              }}
                              className="w-full border border-slate-300 rounded px-2 py-1 text-xs text-slate-900 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Dwell Time (min)
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              placeholder="e.g. 15"
                              value={sp.dwell_time || ''}
                              onChange={(e) => {
                                const updated = [...stepSubProcesses];
                                updated[spIdx].dwell_time = e.target.value;
                                setStepSubProcesses(updated);
                              }}
                              className="w-full border border-slate-300 rounded px-2 py-1 text-xs text-slate-900 bg-white"
                            />
                          </div>
                        </div>

                        {/* Sub-Process Independent Chemicals */}
                        <div className="pt-1 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-emerald-900 uppercase tracking-wide">
                              Chemicals ({sp.chemicals?.length || 0})
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const updated = [...stepSubProcesses];
                                const currentChems = updated[spIdx].chemicals || [];
                                updated[spIdx].chemicals = [
                                  ...currentChems,
                                  { chemical_id: chemicals[0]?.id || '', dosage: '', unit: 'g/L' },
                                ];
                                setStepSubProcesses(updated);
                              }}
                              className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 hover:underline flex items-center gap-0.5 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>+ Add Chemical</span>
                            </button>
                          </div>

                          {sp.chemicals && sp.chemicals.length > 0 && (
                            <div className="space-y-1.5 bg-emerald-50/50 p-2 rounded border border-emerald-100">
                              {sp.chemicals.map((cRow, cI) => (
                                <div key={cI} className="flex items-center gap-1.5 bg-white p-1.5 rounded border border-emerald-200">
                                  <div className="flex-1">
                                    <select
                                      value={cRow.chemical_id}
                                      onChange={(e) => {
                                        const updated = [...stepSubProcesses];
                                        updated[spIdx].chemicals![cI].chemical_id = e.target.value;
                                        setStepSubProcesses(updated);
                                      }}
                                      className="w-full border border-slate-300 rounded px-2 py-1 text-xs bg-white text-slate-900 font-medium"
                                    >
                                      <option value="">-- Select Chemical --</option>
                                      {chemicals.map((c) => (
                                        <option key={c.id} value={c.id}>
                                          {c.chemical_name} {c.chemical_code ? `(${c.chemical_code})` : ''}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div className="w-20">
                                    <input
                                      type="number"
                                      step="0.001"
                                      min="0.001"
                                      placeholder="Dosage"
                                      value={cRow.dosage}
                                      onChange={(e) => {
                                        const updated = [...stepSubProcesses];
                                        updated[spIdx].chemicals![cI].dosage = e.target.value;
                                        setStepSubProcesses(updated);
                                      }}
                                      className="w-full border border-slate-300 rounded px-2 py-1 text-xs text-slate-900 bg-white font-mono text-right font-bold"
                                    />
                                  </div>

                                  <div className="w-24">
                                    <select
                                      value={cRow.unit}
                                      onChange={(e) => {
                                        if (e.target.value === '__ADD_NEW_UNIT__') {
                                          setTargetUnitRowType('CHEMICAL');
                                          setTargetUnitRowIndex(null);
                                          setTargetSubProcessIndex(spIdx);
                                          setTargetSubProcessChemIndex(cI);
                                          setAddUnitError('');
                                          setNewUnitName('');
                                          setNewUnitDesc('');
                                          setShowAddUnitModal(true);
                                          return;
                                        }
                                        const updated = [...stepSubProcesses];
                                        updated[spIdx].chemicals![cI].unit = e.target.value;
                                        setStepSubProcesses(updated);
                                      }}
                                      className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs bg-white text-slate-900 font-medium"
                                    >
                                      {chemicalUnits.map((u) => (
                                        <option key={u} value={u}>
                                          {u}
                                        </option>
                                      ))}
                                      <option value="__ADD_NEW_UNIT__" className="text-emerald-700 font-semibold">
                                        + Add Unit
                                      </option>
                                    </select>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = [...stepSubProcesses];
                                      updated[spIdx].chemicals = updated[spIdx].chemicals!.filter((_, i) => i !== cI);
                                      setStepSubProcesses(updated);
                                    }}
                                    className="p-1 text-red-500 hover:text-red-700 rounded hover:bg-red-50 cursor-pointer"
                                    title="Remove chemical"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}

                    {/* Bottom Add Sub-Process Button */}
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={handleAddSubProcessBottom}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition flex items-center gap-1 cursor-pointer"
                        title="Add a sub-process to the end"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ Add Sub-Process</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setIsStepModalOpen(false);
                    setEditingStepIndex(null);
                  }}
                  className="px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg text-xs sm:text-sm transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs sm:text-sm shadow-xs transition"
                >
                  {editingStepIndex !== null ? 'Update Step' : 'Add Step to Route'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add New Chemical Unit */}
      {showAddUnitModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <h2 className="text-lg font-bold text-slate-900">New Chemical Dosing Unit</h2>
              <button
                type="button"
                onClick={() => {
                  setShowAddUnitModal(false);
                  setNewUnitName('');
                  setNewUnitDesc('');
                  setAddUnitError('');
                  setTargetUnitRowIndex(null);
                  setTargetSubProcessIndex(null);
                  setTargetSubProcessChemIndex(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {addUnitError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
                {addUnitError}
              </div>
            )}

            <form onSubmit={handleSaveNewUnit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Unit Name *
                </label>
                <input
                  type="text"
                  value={newUnitName}
                  onChange={(e) => setNewUnitName(e.target.value)}
                  placeholder="e.g. ppm, mg/L, g/Kg, cc/L"
                  autoFocus
                  required
                  maxLength={32}
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Saved directly to master data and automatically selected.
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={newUnitDesc}
                  onChange={(e) => setNewUnitDesc(e.target.value)}
                  placeholder="e.g. Parts per million"
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddUnitModal(false);
                    setNewUnitName('');
                    setNewUnitDesc('');
                    setAddUnitError('');
                    setTargetUnitRowIndex(null);
                    setTargetSubProcessIndex(null);
                    setTargetSubProcessChemIndex(null);
                  }}
                  className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 text-xs sm:text-sm transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingUnit || !newUnitName.trim()}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs sm:text-sm shadow-xs transition disabled:opacity-50"
                >
                  {savingUnit ? 'Saving...' : 'Save Unit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add New Master Sub-Process */}
      {showAddSubProcessModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <h2 className="text-lg font-bold text-slate-900">New Sub-Process Master</h2>
              <button
                type="button"
                onClick={() => {
                  setShowAddSubProcessModal(false);
                  setNewSubProcessName('');
                  setNewSubProcessDesc('');
                  setAddSubProcessError('');
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {addSubProcessError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
                {addSubProcessError}
              </div>
            )}

            <form onSubmit={handleSaveNewSubProcess} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Sub-Process Name *
                </label>
                <input
                  type="text"
                  value={newSubProcessName}
                  onChange={(e) => setNewSubProcessName(e.target.value)}
                  placeholder="e.g. Acid Wash, Softening, Bio-Polishing"
                  autoFocus
                  required
                  maxLength={128}
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Adds a reusable sub-process definition selectable in all trials and recipes.
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={newSubProcessDesc}
                  onChange={(e) => setNewSubProcessDesc(e.target.value)}
                  placeholder="e.g. Standard intermediate acid neutralization wash"
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddSubProcessModal(false);
                    setNewSubProcessName('');
                    setNewSubProcessDesc('');
                    setAddSubProcessError('');
                  }}
                  className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-300 text-xs sm:text-sm transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSubProcess || !newSubProcessName.trim()}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs sm:text-sm shadow-xs transition disabled:opacity-50"
                >
                  {savingSubProcess ? 'Saving...' : 'Save Sub-Process'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
