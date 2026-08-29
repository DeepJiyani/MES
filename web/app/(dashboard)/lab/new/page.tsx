/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, Suspense, useCallback } from 'react';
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
  ArrowLeft,
  Settings2,
  Copy,
} from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';
import { PARAMETER_MAP } from '@/lib/process-parameters.catalog';

const DEFAULT_CHEMICAL_DOSING_UNITS = ['%', 'ml/Kg', 'ml/ml', 'g/L', 'KG', 'kg', 'L', 'mL'];

interface ColorCompositionItem {
  color_id: string;
  percentage: string;
}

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
  parameters?: Record<string, string>;
  chemicals?: any[];
}

interface LabTrialFormState {
  currentStep: number;
  customerId: string;
  weaverId: string;
  qualityId: string;
  colorId: string;
  targetColor: string;
  colorDensityPercent: string;
  steps: ProcessStepDraft[];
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
  const [paramMap, setParamMap] = useState<Record<string, any>>(PARAMETER_MAP);

  // Step modal state
  const [isStepModalOpen, setIsStepModalOpen] = useState(false);
  const [editingStepIndex, setEditingStepIndex] = useState<number | null>(null);
  const [selectedProcessId, setSelectedProcessId] = useState('');
  const [stepParams, setStepParams] = useState<Record<string, string>>({});
  const [colorComposition, setColorComposition] = useState<ColorCompositionItem[]>([
    { color_id: '', percentage: '100' },
  ]);
  const [stepChemicals, setStepChemicals] = useState<{ chemical_id: string; dosage: string; unit: string }[]>([]);
  const [stepModalError, setStepModalError] = useState('');

  // Add New Unit Modal State
  const [showAddUnitModal, setShowAddUnitModal] = useState(false);
  const [targetUnitRowIndex, setTargetUnitRowIndex] = useState<number | null>(null);
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitDesc, setNewUnitDesc] = useState('');
  const [addUnitError, setAddUnitError] = useState('');
  const [savingUnit, setSavingUnit] = useState(false);

  // Add New Chemical Modal State
  const [showAddChemModal, setShowAddChemModal] = useState(false);
  const [targetChemRowIndex, setTargetChemRowIndex] = useState<number | null>(null);
  const [newChemName, setNewChemName] = useState('');
  const [newChemUnit, setNewChemUnit] = useState('kg');
  const [newChemColorTag, setNewChemColorTag] = useState('');
  const [addChemError, setAddChemError] = useState('');
  const [savingChem, setSavingChem] = useState(false);


  const [loadingMasters, setLoadingMasters] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const fetchMasters = useCallback(() => {
    return Promise.all([
      api.get('/customers'),
      api.get('/weavers'),
      api.get('/qualities'),
      api.get('/colors'),
      api.get('/processes').catch(() => ({ data: [] })),
      api.get('/processes/parameter-catalog').catch(() => ({ data: [] })),
      api.get('/chemicals').catch(() => ({ data: [] })),
      api.get('/chemicals/units').catch(() => ({ data: [] })),
    ])
      .then(([cRes, wRes, qRes, colRes, pRes, paramRes, chemRes, unitRes]: any) => {
        const activeCustomers = cRes.data.filter((i: any) => i.is_active !== false);
        const activeWeavers = wRes.data.filter((i: any) => i.is_active !== false);
        const activeQualities = qRes.data.filter((i: any) => i.is_active !== false);
        const activeColors = colRes.data.filter((i: any) => i.is_active !== false);
        const activeProcesses = pRes.data.filter((i: any) => i.is_active !== false);
        const activeChemicals = Array.isArray(chemRes?.data) ? chemRes.data.filter((i: any) => i.is_active !== false) : [];

        setCustomers(activeCustomers);
        setWeavers(activeWeavers);
        setQualities(activeQualities);
        setColors(activeColors);
        setProcesses(activeProcesses);
        setChemicals(activeChemicals);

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

      if (targetUnitRowIndex !== null && targetUnitRowIndex >= 0) {
        const updated = [...stepChemicals];
        if (updated[targetUnitRowIndex]) {
          updated[targetUnitRowIndex].unit = createdUnitName;
          setStepChemicals(updated);
        }
      }

      setShowAddUnitModal(false);
      setNewUnitName('');
      setNewUnitDesc('');
      setTargetUnitRowIndex(null);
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
                parameters: pParams,
                chemicals: s.chemicals || [],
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
    if (restored.currentStep !== undefined) setActiveStep((restored.currentStep as 1 | 2) || 1);
    if (restored.customerId !== undefined) setCustomerId(restored.customerId);
    if (restored.weaverId !== undefined) setWeaverId(restored.weaverId);
    if (restored.qualityId !== undefined) setQualityId(restored.qualityId);
    if (restored.colorId !== undefined) setColorId(restored.colorId);
    if (restored.targetColor !== undefined) setTargetColor(restored.targetColor);
    if (restored.colorDensityPercent !== undefined) setColorDensityPercent(restored.colorDensityPercent);
    if (restored.steps !== undefined && Array.isArray(restored.steps)) setSteps(restored.steps);
  }, []);

  const { navigateToCreate } = useFormStatePreservation<LabTrialFormState>({
    formKey: 'lab_trial_new',
    onRestore: handleRestoreForm,
  });

  const getCurrentFormData = (): LabTrialFormState => ({
    currentStep: activeStep,
    customerId,
    weaverId,
    qualityId,
    colorId,
    targetColor,
    colorDensityPercent,
    steps,
  });

  // Step modal open for add
  const handleOpenAddStep = () => {
    setEditingStepIndex(null);
    const initialProcId = processes[0]?.id || '';
    setSelectedProcessId(initialProcId);
    setStepParams({});
    setColorComposition([{ color_id: colors[0]?.id || '', percentage: '100' }]);
    setStepChemicals([]);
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

    setStepParams(initialParams);

    // Initialize Color Composition if present
    if (initialParams['COLOR_COMPOSITION']) {
      try {
        const parsed = JSON.parse(initialParams['COLOR_COMPOSITION']);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setColorComposition(
            parsed.map((r: any) => ({
              color_id: r.color_id,
              percentage: String(r.percentage || ''),
            }))
          );
        } else {
          setColorComposition([{ color_id: colors[0]?.id || '', percentage: '100' }]);
        }
      } catch {
        setColorComposition([{ color_id: colors[0]?.id || '', percentage: '100' }]);
      }
    } else {
      setColorComposition([{ color_id: colors[0]?.id || '', percentage: '100' }]);
    }

    setStepChemicals(
      s.chemicals && Array.isArray(s.chemicals)
        ? s.chemicals.map((c: any) => ({
            chemical_id: c.chemical_id,
            dosage: String(c.dosage || ''),
            unit: c.unit || '%',
          }))
        : []
    );

    setStepModalError('');
    setIsStepModalOpen(true);
  };

  // Save new Chemical in Chemical Master
  const handleSaveNewChemical = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddChemError('');
    if (!newChemName.trim()) {
      setAddChemError('Chemical Name is required.');
      return;
    }
    setSavingChem(true);
    try {
      const res = await api.post('/chemicals', {
        chemical_name: newChemName.trim(),
        unit: newChemUnit,
        color_tag: newChemColorTag.trim() || undefined,
      });
      const created = res.data;
      setChemicals((prev) => [...prev, created]);
      if (targetChemRowIndex !== null && stepChemicals[targetChemRowIndex]) {
        const updated = [...stepChemicals];
        updated[targetChemRowIndex].chemical_id = created.id;
        setStepChemicals(updated);
      }
      setShowAddChemModal(false);
      setNewChemName('');
      setNewChemColorTag('');
    } catch (err: any) {
      setAddChemError(err.response?.data?.message || 'Failed to create chemical record.');
    } finally {
      setSavingChem(false);
    }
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

    // Validate and process Color Composition if applicable
    if (applicableParamIds.includes('COLOR_COMPOSITION')) {
      if (colorComposition.length === 0) {
        setStepModalError('Please configure at least one color/dye component for Color Composition.');
        return;
      }

      for (let i = 0; i < colorComposition.length; i++) {
        const item = colorComposition[i];
        if (!item.color_id) {
          setStepModalError(`Please select a color for component row #${i + 1}.`);
          return;
        }
        const pct = parseFloat(item.percentage);
        if (isNaN(pct) || pct < 0) {
          setStepModalError(`Component percentage in row #${i + 1} must be a valid number >= 0.`);
          return;
        }
      }

      // Check duplicates
      const chosenColorIds = colorComposition.map((r) => r.color_id);
      if (new Set(chosenColorIds).size !== chosenColorIds.length) {
        setStepModalError('Duplicate color selections are not allowed in the same Color Composition.');
        return;
      }

      // Total must equal exactly 100.00%
      const totalPct = colorComposition.reduce((sum, r) => sum + (parseFloat(r.percentage) || 0), 0);
      if (Math.abs(totalPct - 100) > 0.001) {
        setStepModalError(`Total Color Composition percentage must equal exactly 100.00% (currently ${totalPct.toFixed(2)}%).`);
        return;
      }

      filteredParams['COLOR_COMPOSITION'] = JSON.stringify(
        colorComposition.map((r) => ({
          color_id: r.color_id,
          color_name: colors.find((c) => c.id === r.color_id)?.color_name || '',
          percentage: parseFloat(r.percentage) || 0,
        }))
      );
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

    const tempTarget = applicableParamIds.includes('TEMP_TARGET')
      ? filteredParams['TEMP_TARGET'] || null
      : null;
    const rampRate = applicableParamIds.includes('RAMP_RATE')
      ? filteredParams['RAMP_RATE'] || null
      : null;
    const dwellTime = applicableParamIds.includes('DWELL_TIME')
      ? filteredParams['DWELL_TIME'] || null
      : null;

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
        parameters: filteredParams,
        chemicals: validatedChemicals,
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
        parameters: filteredParams,
        chemicals: validatedChemicals,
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
    if (!customerId || !weaverId || !qualityId || !colorId || !targetColor.trim()) {
      setError('Please fill in all required basic details before configuring process steps.');
      return;
    }
    setError('');
    setActiveStep(2);
  };

  const handleSubmitTrial = async () => {
    if (!customerId || !weaverId || !qualityId || !colorId || !targetColor.trim()) {
      setError('Basic details are missing.');
      setActiveStep(1);
      return;
    }

    if (steps.length === 0) {
      setError('Please add at least one process step before creating the Lab Trial.');
      return;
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
        chemicals: s.chemicals && Array.isArray(s.chemicals) && s.chemicals.length > 0
          ? s.chemicals.map((c: any) => ({
              chemical_id: c.chemical_id,
              dosage: String(c.dosage),
              unit: c.unit,
            }))
          : undefined,
      }));

      const res = await api.post('/lab-trials', {
        customer_id: customerId,
        weaver_id: weaverId,
        quality_id: qualityId,
        color_id: colorId,
        target_color: targetColor.trim(),
        color_density_percent: colorDensityPercent || '0.00',
        steps: payloadSteps,
      });

      if (returnUrl) {
        const delim = returnUrl.includes('?') ? '&' : '?';
        router.push(`${returnUrl}${delim}created_entity_id=${res.data.id}&target_key=${encodeURIComponent(targetKey || '')}`);
      } else if (fromInwardId) {
        router.push(`/inward/${fromInwardId}`);
      } else {
        router.push(`/lab/${res.data.id}`);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create lab trial');
      setSubmitting(false);
    }
  };

  const cancelHref = returnUrl || (fromInwardId ? `/inward/${fromInwardId}` : '/lab');

  const selectedProc = processes.find((p) => p.id === selectedProcessId);
  const applicableParamIds: string[] = Array.isArray(selectedProc?.applicable_parameters)
    ? selectedProc.applicable_parameters
    : [];

  const scalarParamIds = applicableParamIds.filter((pId) => pId !== 'COLOR_COMPOSITION');
  const hasColorComposition = applicableParamIds.includes('COLOR_COMPOSITION');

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
            if (customerId && weaverId && qualityId && colorId && targetColor.trim()) {
              setActiveStep(2);
            } else {
              setError('Please complete Step 1 basic details first.');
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
              Select the customer, fabric, and target shade configuration for this recipe formulation.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Customer */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-xs font-semibold text-slate-700">Customer *</label>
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
                required
                disabled={loadingMasters}
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-900 bg-white"
              >
                <option value="">-- Select Customer --</option>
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
                <label className="block text-xs font-semibold text-slate-700">Weaver *</label>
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
                required
                disabled={loadingMasters}
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-900 bg-white"
              >
                <option value="">-- Select Weaver --</option>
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
                <label className="block text-xs font-semibold text-slate-700">Target Color Master *</label>
                <AddNewButton
                  onAddNew={() =>
                    navigateToCreate('/colors/new', 'colorId', getCurrentFormData())
                  }
                  allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT']}
                />
              </div>
              <select
                value={colorId}
                onChange={(e) => setColorId(e.target.value)}
                required
                disabled={loadingMasters}
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-900 bg-white"
              >
                <option value="">-- Select Target Color --</option>
                {colors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.color_name} ({c.color_code})
                  </option>
                ))}
              </select>
            </div>

            {/* Target Shade Name */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Shade Name / Description *
              </label>
              <input
                type="text"
                value={targetColor}
                onChange={(e) => setTargetColor(e.target.value)}
                placeholder="e.g. Royal Navy 402, Deep Maroon"
                required
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm text-slate-900 bg-white"
              />
            </div>
          </div>

          <div className="flex justify-between items-center pt-4 border-t">
            <Link href={cancelHref} className="text-xs text-slate-500 hover:text-slate-800">
              Cancel
            </Link>
            <button
              type="submit"
              className="px-6 py-2 bg-purple-600 text-white rounded text-sm font-semibold hover:bg-purple-700 transition flex items-center gap-2 shadow"
            >
              Continue to Process Steps
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {/* STEP 2: Process Steps Setup */}
      {activeStep === 2 && (
        <div className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Layers className="w-5 h-5 text-purple-600" />
                Step 2: Configure Process Route Sequence
              </h2>
              <p className="text-xs text-slate-500">
                Add, configure, and reorder the required sequence of unit operations for this formulation.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenAddStep}
              className="px-4 py-2 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700 transition flex items-center gap-1.5 shadow"
            >
              <Plus className="w-4 h-4" />
              Add Process Step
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
                className="px-4 py-2 bg-purple-600 text-white rounded text-xs font-semibold hover:bg-purple-700 transition inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add First Step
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

                // Parse Color Composition if present
                let compItems: any[] = [];
                if (applicableIds.includes('COLOR_COMPOSITION') && step.parameters?.['COLOR_COMPOSITION']) {
                  try {
                    const parsed = JSON.parse(step.parameters['COLOR_COMPOSITION']);
                    if (Array.isArray(parsed)) compItems = parsed;
                  } catch {
                    compItems = [];
                  }
                }

                return (
                  <div
                    key={step.tempId}
                    draggable
                    onDragStart={() => handleDragStart(idx)}
                    onDragOver={(e) => handleDragOver(e, idx)}
                    onDrop={(e) => handleDrop(e, idx)}
                    onDragEnd={handleDragEnd}
                    className={`border rounded-lg p-4 bg-slate-50 space-y-2.5 transition ${
                      draggedIndex === idx ? 'opacity-40 border-dashed border-purple-500' : 'border-slate-200'
                    } ${dragOverIndex === idx && draggedIndex !== idx ? 'border-2 border-purple-600 bg-purple-50/30' : ''}`}
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-3">
                        <div
                          className="cursor-grab active:cursor-grabbing p-1 text-slate-400 hover:text-slate-600"
                          title="Drag to reorder"
                        >
                          <GripVertical className="w-5 h-5" />
                        </div>
                        <span className="w-7 h-7 bg-purple-600 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">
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
                          className="p-1 text-slate-500 hover:text-slate-800 disabled:opacity-30 rounded hover:bg-slate-200"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === steps.length - 1}
                          onClick={() => handleMoveStep(idx, idx + 1)}
                          title="Move step down"
                          className="p-1 text-slate-500 hover:text-slate-800 disabled:opacity-30 rounded hover:bg-slate-200"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEditStep(idx)}
                          className="p-1.5 text-blue-600 hover:text-blue-800 rounded hover:bg-blue-50"
                          title="Edit Parameters"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveStep(idx)}
                          className="p-1.5 text-red-500 hover:text-red-700 rounded hover:bg-red-50"
                          title="Remove Step"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Dynamic Step Parameters Rendered */}
                    <div className="p-2.5 bg-white rounded border border-slate-200 text-xs space-y-2">
                      {configuredScalars.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {configuredScalars.map((pId) => {
                            const def = paramMap[pId] || PARAMETER_MAP[pId] || { name: pId.replace(/_/g, ' '), unit: '' };
                            const val =
                              pId === 'TEMP_TARGET'
                                ? step.temperature_target || step.parameters?.[pId]
                                : pId === 'RAMP_RATE'
                                ? step.ramp_rate || step.parameters?.[pId]
                                : pId === 'DWELL_TIME'
                                ? step.dwell_time || step.parameters?.[pId]
                                : step.parameters?.[pId];
                            return (
                              <span
                                key={pId}
                                className="px-2 py-0.5 rounded bg-slate-50 text-slate-800 border border-slate-200 font-medium text-[11px]"
                              >
                                {def.name}: <strong className="text-slate-900">{val}</strong>
                                {def.unit ? ` ${def.unit}` : ''}
                              </span>
                            );
                          })}
                        </div>
                      ) : compItems.length === 0 ? (
                        <span className="text-slate-400 italic">No parameters configured</span>
                      ) : null}

                      {/* Color Composition Summary */}
                      {compItems.length > 0 && (
                        <div className="p-2 bg-purple-50/70 border border-purple-200 rounded text-xs space-y-1">
                          <span className="font-bold text-purple-900 uppercase text-[10px] tracking-wider">
                            Color Composition (100%):
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {compItems.map((item: any, cI: number) => (
                              <span
                                key={cI}
                                className="px-2 py-0.5 rounded bg-white text-purple-900 border border-purple-200 font-semibold text-[11px]"
                              >
                                {item.color_name || colors.find((c) => c.id === item.color_id)?.color_name || 'Color'}:{' '}
                                <strong className="font-mono text-purple-700">{item.percentage}%</strong>
                              </span>
                            ))}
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
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Action Footer */}
          <div className="flex justify-between items-center pt-4 border-t">
            <button
              type="button"
              onClick={() => setActiveStep(1)}
              className="px-4 py-2 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Basic Details
            </button>
            <button
              type="button"
              onClick={handleSubmitTrial}
              disabled={submitting || steps.length === 0}
              className="px-6 py-2.5 bg-emerald-600 text-white rounded text-sm font-bold hover:bg-emerald-700 transition flex items-center gap-2 shadow disabled:opacity-50"
            >
              {submitting ? 'Creating Lab Trial...' : 'Create & Submit Lab Trial'}
            </button>
          </div>
        </div>
      )}

      {/* Modal: Add or Edit Step with Dynamic Process Parameters */}
      {isStepModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-lg w-full space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Settings2 className="w-5 h-5 text-blue-600" />
                {editingStepIndex !== null ? `Edit Step ${editingStepIndex + 1}` : 'Add Process Step'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsStepModalOpen(false);
                  setEditingStepIndex(null);
                }}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            {stepModalError && (
              <div className="p-3 bg-red-50 text-red-700 text-xs rounded font-semibold">
                {stepModalError}
              </div>
            )}

            <form onSubmit={handleSaveStep} className="space-y-4 text-xs">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Process Unit Operation *</label>
                  <AddNewButton
                    onAddNew={() =>
                      navigateToCreate('/processes/new', 'selectedProcessId', getCurrentFormData())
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

              {/* Dynamic Parameter Inputs based on Selected Process */}
              {applicableParamIds.length === 0 ? (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-center text-slate-500">
                  <p className="font-semibold text-slate-700">No Technical Parameters Configured</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    This process operation has no technical parameters assigned in the Process master.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Scalar Parameters */}
                  {scalarParamIds.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                        <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                          Technical Parameters ({scalarParamIds.length})
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">
                          Configured for {selectedProc?.process_name}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {scalarParamIds.map((paramId) => {
                          const def = paramMap[paramId] || PARAMETER_MAP[paramId] || {
                            id: paramId,
                            name: paramId.replace(/_/g, ' '),
                            unit: '',
                            dataType: 'DECIMAL',
                            description: '',
                          };
                          const val = stepParams[paramId] || '';

                          return (
                            <div key={paramId} className="bg-slate-50/70 p-2.5 rounded-lg border border-slate-200 space-y-1">
                              <div className="flex justify-between items-baseline">
                                <label className="block font-semibold text-slate-700 text-xs truncate" title={def.name}>
                                  {def.name}
                                </label>
                                {def.unit && (
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white text-slate-600 border border-slate-200">
                                    {def.unit}
                                  </span>
                                )}
                              </div>
                              <input
                                type={def.dataType === 'TEXT' ? 'text' : 'number'}
                                step={def.dataType === 'INTEGER' ? '1' : '0.01'}
                                placeholder={`e.g. value in ${def.unit || 'units'}`}
                                value={val}
                                onChange={(e) => setStepParams((prev) => ({ ...prev, [paramId]: e.target.value }))}
                                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm text-slate-900 bg-white"
                              />
                              {def.description && (
                                <p className="text-[10px] text-slate-400 truncate" title={def.description}>
                                  {def.description}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Dedicated Color Composition Section */}
                  {hasColorComposition && (
                    <div className="p-3.5 rounded-lg border border-purple-200 bg-purple-50/40 space-y-3">
                      <div className="flex justify-between items-center">
                        <div>
                          <span className="text-xs font-bold uppercase tracking-wider text-purple-900">
                            Color Composition
                          </span>
                          <p className="text-[11px] text-purple-700">
                            Formulate individual color/dye components. Total must equal exactly 100.00%.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setColorComposition([...colorComposition, { color_id: '', percentage: '' }])}
                          className="px-2.5 py-1 bg-purple-600 text-white rounded text-xs font-semibold hover:bg-purple-700 transition flex items-center gap-1 shadow-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add Color
                        </button>
                      </div>

                      <div className="space-y-2">
                        {colorComposition.map((comp, cIdx) => (
                          <div key={cIdx} className="flex items-center gap-2">
                            <div className="flex-1">
                              <select
                                value={comp.color_id}
                                onChange={(e) => {
                                  const updated = [...colorComposition];
                                  updated[cIdx].color_id = e.target.value;
                                  setColorComposition(updated);
                                }}
                                required
                                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900"
                              >
                                <option value="">-- Select Color / Dye Component --</option>
                                {colors.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.color_name} ({c.color_code})
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="w-32 flex items-center gap-1">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                max="100"
                                placeholder="0.00"
                                value={comp.percentage}
                                onChange={(e) => {
                                  const updated = [...colorComposition];
                                  updated[cIdx].percentage = e.target.value;
                                  setColorComposition(updated);
                                }}
                                required
                                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-900 bg-white font-mono text-right font-bold"
                              />
                              <span className="text-xs font-semibold text-slate-500">%</span>
                            </div>

                            <button
                              type="button"
                              disabled={colorComposition.length <= 1}
                              onClick={() => setColorComposition(colorComposition.filter((_, i) => i !== cIdx))}
                              className="p-1.5 text-red-500 hover:text-red-700 disabled:opacity-30 rounded hover:bg-red-50"
                              title="Remove color component"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Running Total & Status Indicator */}
                      {(() => {
                        const total = colorComposition.reduce((sum, r) => sum + (parseFloat(r.percentage) || 0), 0);
                        const isExact = Math.abs(total - 100) < 0.001;
                        const isOver = total > 100 && !isExact;

                        return (
                          <div
                            className={`flex items-center justify-between px-3 py-2 rounded-md border text-xs font-bold transition ${
                              isExact
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : isOver
                                ? 'bg-red-50 text-red-800 border-red-300'
                                : 'bg-amber-50 text-amber-800 border-amber-300'
                            }`}
                          >
                            <span>Total Formulation:</span>
                            <span className="font-mono text-sm">
                              {total.toFixed(2)}%{' '}
                              {isExact
                                ? '✓ (100.00% Balanced)'
                                : isOver
                                ? `(Exceeds 100% by +${(total - 100).toFixed(2)}%)`
                                : `(Need +${(100 - total).toFixed(2)}% more)`}
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}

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
                    className="px-2.5 py-1 bg-emerald-600 text-white rounded text-xs font-semibold hover:bg-emerald-700 transition flex items-center gap-1 shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    + Add Chemical
                  </button>
                </div>

                {stepChemicals.length > 0 && (
                  <div className="space-y-2">
                    {stepChemicals.map((chem, cIdx) => (
                      <div key={cIdx} className="flex items-center gap-2 bg-white p-2 rounded border border-emerald-200">
                        <div className="flex-1">
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Chemical *</label>
                          <select
                            value={chem.chemical_id}
                            onChange={(e) => {
                              if (e.target.value === '__ADD_NEW_CHEM__') {
                                setTargetChemRowIndex(cIdx);
                                setAddChemError('');
                                setNewChemName('');
                                setNewChemColorTag('');
                                setShowAddChemModal(true);
                                return;
                              }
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
                            <option value="__ADD_NEW_CHEM__" className="text-blue-600 font-semibold bg-blue-50">
                              + Add New Chemical
                            </option>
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
                            className="p-1.5 text-red-500 hover:text-red-700 rounded hover:bg-red-50"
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

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setIsStepModalOpen(false);
                    setEditingStepIndex(null);
                  }}
                  className="px-4 py-1.5 border border-slate-300 rounded text-sm text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-blue-600 text-white rounded text-sm font-semibold hover:bg-blue-700"
                >
                  {editingStepIndex !== null ? 'Update Step' : 'Add Step to Route'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add New Chemical Master Record */}
      {showAddChemModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-slate-900">New Chemical</h2>
              <button
                type="button"
                onClick={() => setShowAddChemModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 rounded transition"
              >
                ✕
              </button>
            </div>

            {addChemError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
                {addChemError}
              </div>
            )}

            <form onSubmit={handleSaveNewChemical} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Chemical Name *
                </label>
                <input
                  type="text"
                  value={newChemName}
                  onChange={(e) => setNewChemName(e.target.value)}
                  placeholder="e.g. Softener, Acetic Acid, Wetting Agent"
                  autoFocus
                  required
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Default Unit of Measure *
                </label>
                <select
                  value={newChemUnit}
                  onChange={(e) => setNewChemUnit(e.target.value)}
                  required
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                >
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="L">L</option>
                  <option value="mL">mL</option>
                  <option value="%">%</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Color Tag / Category (Optional)
                </label>
                <input
                  type="text"
                  value={newChemColorTag}
                  onChange={(e) => setNewChemColorTag(e.target.value)}
                  placeholder="e.g. Auxiliary, Acid, Dye, Softener"
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddChemModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg border border-slate-300 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingChem || !newChemName.trim()}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-xs transition disabled:opacity-50"
                >
                  {savingChem ? 'Saving...' : 'Save Chemical'}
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
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-slate-900">New Chemical Dosing Unit</h2>
              <button
                type="button"
                onClick={() => {
                  setShowAddUnitModal(false);
                  setNewUnitName('');
                  setNewUnitDesc('');
                  setAddUnitError('');
                  setTargetUnitRowIndex(null);
                }}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 rounded transition"
              >
                ✕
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
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 shadow-xs"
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
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 shadow-xs"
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
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg border border-slate-300 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingUnit || !newUnitName.trim()}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-semibold rounded-lg shadow-xs transition disabled:opacity-50"
                >
                  {savingUnit ? 'Saving...' : 'Save Unit'}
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
