/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, Suspense, useCallback } from 'react';
import { api } from '@/lib/api';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  GripVertical,
  ArrowUp,
  ArrowDown,
  Edit2,
  Trash2,
  Plus,
  Layers,
  FlaskConical,
  Settings2,
  AlertTriangle,
  RotateCcw,
  Copy,
  X,
  Printer,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { Autocomplete } from '@/components/ui/Autocomplete';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';
import { PARAMETER_MAP } from '@/lib/process-parameters.catalog';
import { ProcessBuilder } from '@/components/lab/ProcessBuilder';
import { LabTrialAttachments } from '@/components/lab/LabTrialAttachments';
import { PrintDocumentModal, LabTrialPrintDocument } from '@/components/print';

const DEFAULT_CHEMICAL_DOSING_UNITS = ['%', 'ml/Kg', 'ml/ml', 'g/L', 'KG', 'kg', 'L', 'mL'];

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

function LabTrialDetailContent() {
  const params = useParams();
  const id = params.id as string;
  const { user } = useAuth();

  const [trial, setTrial] = useState<any>(null);
  const [processes, setProcesses] = useState<any[]>([]);
  const [chemicals, setChemicals] = useState<any[]>([]);
  const [chemicalUnits, setChemicalUnits] = useState<string[]>(DEFAULT_CHEMICAL_DOSING_UNITS);
  const [colors, setColors] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [weavers, setWeavers] = useState<any[]>([]);
  const [qualities, setQualities] = useState<any[]>([]);
  const [paramMap, setParamMap] = useState<Record<string, any>>(PARAMETER_MAP);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Modals state
  const [showStepModal, setShowStepModal] = useState(false);
  const [editingStep, setEditingStep] = useState<any | null>(null);
  const [showChemicalModal, setShowChemicalModal] = useState(false);
  const [activeStepId, setActiveStepId] = useState('');
  const [showEditBasicModal, setShowEditBasicModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);

  // Edit Basic Details Form state
  const [basicForm, setBasicForm] = useState({
    customer_id: '',
    weaver_id: '',
    quality_id: '',
    color_id: '',
    target_color: '',
    color_density_percent: '0.00',
    gsm: '',
    glm: '',
  });
  const [basicSubmitting, setBasicSubmitting] = useState(false);
  const [basicError, setBasicError] = useState('');

  // Step Form state (Dynamic parameters based on selected process)
  const [sequenceNo, setSequenceNo] = useState('1');
  const [selectedProcessId, setSelectedProcessId] = useState('');
  const [stepParams, setStepParams] = useState<Record<string, string>>({});
  const [stepParamRows, setStepParamRows] = useState<Record<string, string>[]>([{}]);
  const [stepChemicals, setStepChemicals] = useState<{ id?: string; chemical_id: string; dosage: string; unit: string }[]>([]);
  const [stepColors, setStepColors] = useState<{ id?: string; color_id: string; dosage: string; unit: string }[]>([]);
  const [stepGsm, setStepGsm] = useState<string | null>(null);
  const [stepGlm, setStepGlm] = useState<string | null>(null);
  const [stepSubProcesses, setStepSubProcesses] = useState<any[]>([]);
  const [stepSubmitting, setStepSubmitting] = useState(false);
  const [stepError, setStepError] = useState('');

  // Add New Master Sub-Process modal state
  const [subProcessesMaster, setSubProcessesMaster] = useState<any[]>([
    { id: '1', sub_process_name: 'Cold Wash' },
    { id: '2', sub_process_name: 'Hot Wash' },
    { id: '3', sub_process_name: 'Neutralization' },
  ]);
  const [showAddSubProcessModal, setShowAddSubProcessModal] = useState(false);
  const [newSubProcessName, setNewSubProcessName] = useState('');
  const [newSubProcessDesc, setNewSubProcessDesc] = useState('');
  const [addSubProcessError, setAddSubProcessError] = useState('');
  const [savingSubProcess, setSavingSubProcess] = useState(false);

  // Add New Unit modal state
  const [showAddUnitModal, setShowAddUnitModal] = useState(false);
  const [targetUnitRowType, setTargetUnitRowType] = useState<'CHEMICAL' | 'COLOR'>('CHEMICAL');
  const [targetUnitRowIndex, setTargetUnitRowIndex] = useState<number | null>(null);
  const [targetSubProcessIndex, setTargetSubProcessIndex] = useState<number | null>(null);
  const [targetSubProcessChemIndex, setTargetSubProcessChemIndex] = useState<number | null>(null);
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitDesc, setNewUnitDesc] = useState('');
  const [addUnitError, setAddUnitError] = useState('');
  const [savingUnit, setSavingUnit] = useState(false);

  // Chemical Form state
  const [selectedChemicalId, setSelectedChemicalId] = useState('');
  const [dosage, setDosage] = useState('');
  const [unit, setUnit] = useState('g/L');
  const [chemSubmitting, setChemSubmitting] = useState(false);
  const [chemError, setChemError] = useState('');

  // Drag & drop state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [reordering, setReordering] = useState(false);

  // Approval/Rejection/Resubmission state
  const [approvalSubmitting, setApprovalSubmitting] = useState(false);
  const [resubmitting, setResubmitting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);

  const fetchTrialData = useCallback((silent = false) => {
    if (!silent) setLoading(true);
    api.get(`/lab-trials/${id}`)
      .then((res: any) => {
        setTrial(res.data);
        setError('');
        if (res.data.steps) {
          setSequenceNo(String(res.data.steps.length + 1));
        }
      })
      .catch((err: any) => {
        setError(err.response?.data?.message || 'Failed to load lab trial detail');
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, [id]);

  const handleRestoreLabTrialForm = useCallback((restored: any) => {
    fetchTrialData();
    api.get('/chemicals').then((res: any) => {
      const active = Array.isArray(res.data) ? res.data.filter((c: any) => c.is_active !== false) : [];
      setChemicals(active);
    }).catch(() => {});
    api.get('/processes/sub-processes').then((res: any) => {
      if (Array.isArray(res.data) && res.data.length > 0) setSubProcessesMaster(res.data);
    }).catch(() => {});

    if (restored.showStepModal) {
      setShowStepModal(true);
      if (restored.editingStep !== undefined) setEditingStep(restored.editingStep);
      if (restored.sequenceNo !== undefined) setSequenceNo(restored.sequenceNo);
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
    if (restored.showChemicalModal) {
      setShowChemicalModal(true);
      if (restored.activeStepId !== undefined) setActiveStepId(restored.activeStepId);
      if (restored.selectedChemicalId !== undefined) setSelectedChemicalId(restored.selectedChemicalId);
      if (restored.dosage !== undefined) setDosage(restored.dosage);
      if (restored.unit !== undefined) setUnit(restored.unit);
    }
    if (restored.showEditBasicModal && restored.basicForm) {
      setShowEditBasicModal(true);
      setBasicForm(restored.basicForm);
    }
  }, [fetchTrialData]);

  const { navigateToCreate } = useFormStatePreservation({
    formKey: `lab_trial_detail_${id}`,
    onRestore: handleRestoreLabTrialForm,
  });

  const isMillMaster = user && user.role === 'MILL_MASTER';
  const isLabAssistant = user && user.role === 'LAB_ASSISTANT';
  const isDraft = trial && trial.status === 'DRAFT';
  const isPending = trial && trial.status === 'PENDING';
  const isRejected = trial && trial.status === 'REJECTED';
  const isApproved = trial && trial.status === 'APPROVED';
  // Pending is frozen for editing. Approved is read-only. Draft and Rejected are editable.
  const canEdit = Boolean(!isApproved && !isPending && (isMillMaster || isLabAssistant));
  const isV2 = Boolean(trial && trial.structure_version === 'v2');
  const hasStepsOrV2 = Boolean(isV2 || (trial && trial.steps && trial.steps.length > 0));

  useEffect(() => {
    if (id) {
      fetchTrialData();
      api.get('/processes').then((res: any) => setProcesses(res.data.filter((p: any) => p.is_active !== false))).catch(() => {});
      api.get('/processes/sub-processes').then((res: any) => {
        if (Array.isArray(res.data) && res.data.length > 0) setSubProcessesMaster(res.data);
      }).catch(() => {});
      api.get('/processes/parameter-catalog').then((res: any) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          const mapped = res.data.reduce((acc: any, p: any) => {
            acc[p.id] = p;
            return acc;
          }, { ...PARAMETER_MAP });
          setParamMap(mapped);
        }
      }).catch(() => {});
      const getList = (r: any) => (Array.isArray(r?.data) ? r.data : (r?.data?.data || []));
      api.get('/chemicals?all=true').then((res: any) => setChemicals(getList(res).filter((c: any) => c.is_active !== false))).catch(() => {});
      api.get('/chemicals/units').then((res: any) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          const unitNames = res.data.map((u: any) => u.unit_name || u.name || u).filter(Boolean);
          setChemicalUnits(Array.from(new Set([...DEFAULT_CHEMICAL_DOSING_UNITS, ...unitNames])));
        }
      }).catch(() => {});
      api.get('/colors?all=true').then((res: any) => setColors(getList(res).filter((col: any) => col.is_active !== false))).catch(() => {});
      api.get('/customers?all=true').then((res: any) => setCustomers(getList(res).filter((c: any) => c.is_active !== false))).catch(() => {});
      api.get('/weavers?all=true').then((res: any) => setWeavers(getList(res).filter((w: any) => w.is_active !== false))).catch(() => {});
      api.get('/qualities?all=true').then((res: any) => setQualities(getList(res).filter((q: any) => q.is_active !== false))).catch(() => {});
    }
  }, [id, fetchTrialData]);

  const handleOpenEditBasic = () => {
    if (!trial) return;
    setBasicForm({
      customer_id: trial.customer_id || '',
      weaver_id: trial.weaver_id || '',
      quality_id: trial.quality_id || '',
      color_id: trial.color_id || '',
      target_color: trial.target_color || '',
      color_density_percent: trial.color_density_percent || '0.00',
      gsm: trial.gsm || '',
      glm: trial.glm || '',
    });
    setBasicError('');
    setShowEditBasicModal(true);
  };

  const handleSaveBasic = async (e: React.FormEvent) => {
    e.preventDefault();
    setBasicSubmitting(true);
    setBasicError('');

    try {
      await api.put(`/lab-trials/${id}`, {
        customer_id: basicForm.customer_id || null,
        weaver_id: basicForm.weaver_id || null,
        quality_id: basicForm.quality_id,
        color_id: basicForm.color_id || null,
        target_color: basicForm.target_color ? basicForm.target_color.trim() : null,
        color_density_percent: basicForm.color_density_percent || '0.00',
        gsm: basicForm.gsm || null,
        glm: basicForm.glm || null,
      });
      setShowEditBasicModal(false);
      setActionSuccess('Lab trial details updated successfully.');
      fetchTrialData();
    } catch (err: any) {
      setBasicError(err.response?.data?.message || 'Failed to update lab trial details');
    } finally {
      setBasicSubmitting(false);
    }
  };

  const handleOpenAddStep = () => {
    setEditingStep(null);
    setSequenceNo(String((trial?.steps?.length || 0) + 1));
    const initialProcId = processes[0]?.id || '';
    setSelectedProcessId(initialProcId);
    setStepParams({});
    setStepParamRows([{}]);
    setStepChemicals([]);
    setStepColors([]);
    setStepSubProcesses([]);
    setStepGsm(null);
    setStepGlm(null);
    setStepError('');
    setShowStepModal(true);
  };

  const handleOpenEditStep = (step: any) => {
    setEditingStep(step);
    setSequenceNo(String(step.sequence_no));
    setSelectedProcessId(step.process_id);

    const initialParams: Record<string, string> = { ...(step.parameters || {}) };
    if (step.temperature_target) initialParams['TEMP_TARGET'] = String(step.temperature_target);
    if (step.ramp_rate) initialParams['RAMP_RATE'] = String(step.ramp_rate);
    if (step.dwell_time) initialParams['DWELL_TIME'] = String(step.dwell_time);

    let initialRows: Record<string, string>[] = [];
    if (step.technical_parameters && Array.isArray(step.technical_parameters) && step.technical_parameters.length > 0) {
      initialRows = step.technical_parameters.map((r: any) => ({ ...r }));
    } else if (step.temperature_target || step.ramp_rate || step.dwell_time || (step.parameters && Object.keys(step.parameters).length > 0)) {
      initialRows = [{
        ...(step.temperature_target ? { TEMP_TARGET: String(step.temperature_target) } : {}),
        ...(step.ramp_rate ? { RAMP_RATE: String(step.ramp_rate) } : {}),
        ...(step.dwell_time ? { DWELL_TIME: String(step.dwell_time) } : {}),
        ...(step.parameters || {}),
      }];
    } else {
      initialRows = [{}];
    }

    setStepParams(initialParams);
    setStepParamRows(initialRows);
    setStepGsm(step.gsm ? String(step.gsm) : null);
    setStepGlm(step.glm ? String(step.glm) : null);

    setStepChemicals(
      step.chemicals && Array.isArray(step.chemicals)
        ? step.chemicals.map((c: any) => ({
            id: c.id,
            chemical_id: c.chemical_id,
            dosage: String(c.dosage || ''),
            unit: c.unit || '%',
          }))
        : []
    );

    setStepColors(
      step.colors && Array.isArray(step.colors)
        ? step.colors.map((col: any) => ({
            id: col.id,
            color_id: col.color_id,
            dosage: String(col.dosage || ''),
            unit: col.unit || 'g/L',
          }))
        : []
    );

    setStepSubProcesses(
      step.sub_processes && Array.isArray(step.sub_processes)
        ? step.sub_processes.map((sp: any, spIdx: number) => ({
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

    setStepError('');
    setShowStepModal(true);
  };

  const handleAddSubProcessTop = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const defaultMaster = subProcessesMaster && subProcessesMaster.length > 0 ? subProcessesMaster[0] : null;
    const defaultName = defaultMaster?.sub_process_name || 'Cold Wash';
    const defaultId = defaultMaster?.id || undefined;

    const newSp = {
      id: `sp-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      sub_process_name: defaultName,
      sub_process_id: defaultId,
      sequence_no: 1,
      temperature_target: '',
      dwell_time: '',
      chemicals: [],
    };

    setStepSubProcesses((prev: any[]) => {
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

    setStepSubProcesses((prev: any[]) => {
      const currentList = Array.isArray(prev) ? prev : [];
      const newSp = {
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

  const handleSaveStep = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepSubmitting(true);
    setStepError('');

    const proc = processes.find((p) => p.id === selectedProcessId);
    if (!proc) {
      setStepError('Please select a valid process operation');
      setStepSubmitting(false);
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
        setStepError('Step GSM must be a valid non-negative number.');
        setStepSubmitting(false);
        return;
      }
      validatedGsm = stepGsm.trim();
    }

    // Validate GLM if provided
    let validatedGlm: string | null = null;
    if (stepGlm !== null && stepGlm.trim() !== '') {
      const gVal = parseFloat(stepGlm);
      if (isNaN(gVal) || gVal < 0) {
        setStepError('Step GLM must be a valid non-negative number.');
        setStepSubmitting(false);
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
          setStepError(`Please select a chemical for chemical row #${i + 1}.`);
          setStepSubmitting(false);
          return;
        }
        const dosageVal = parseFloat(chem.dosage);
        if (isNaN(dosageVal) || dosageVal <= 0) {
          setStepError(`Chemical dosage in row #${i + 1} must be a valid number greater than zero.`);
          setStepSubmitting(false);
          return;
        }
        if (!chem.unit || !chem.unit.trim()) {
          setStepError(`Please select a valid unit for chemical row #${i + 1}.`);
          setStepSubmitting(false);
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
          setStepError(`Please select a color for color row #${i + 1}.`);
          setStepSubmitting(false);
          return;
        }
        const dosageVal = parseFloat(col.dosage);
        if (isNaN(dosageVal) || dosageVal <= 0) {
          setStepError(`Color dosage in row #${i + 1} must be a valid number greater than zero.`);
          setStepSubmitting(false);
          return;
        }
        if (!col.unit || !col.unit.trim()) {
          setStepError(`Please select a valid unit for color row #${i + 1}.`);
          setStepSubmitting(false);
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
    const validatedSubProcesses: any[] = [];
    if (stepSubProcesses.length > 0) {
      for (let i = 0; i < stepSubProcesses.length; i++) {
        const sp = stepSubProcesses[i];
        if (!sp.sub_process_name || !sp.sub_process_name.trim()) {
          setStepError(`Please enter or select a name for sub-process #${i + 1}.`);
          setStepSubmitting(false);
          return;
        }

        const spChems: { chemical_id: string; dosage: string; unit: string }[] = [];
        if (sp.chemicals && Array.isArray(sp.chemicals)) {
          for (let j = 0; j < sp.chemicals.length; j++) {
            const chem = sp.chemicals[j];
            if (!chem.chemical_id) {
              setStepError(`Please select a chemical for sub-process #${i + 1} (${sp.sub_process_name}) row #${j + 1}.`);
              setStepSubmitting(false);
              return;
            }
            const dosageVal = parseFloat(chem.dosage);
            if (isNaN(dosageVal) || dosageVal <= 0) {
              setStepError(`Chemical dosage in sub-process #${i + 1} (${sp.sub_process_name}) row #${j + 1} must be greater than zero.`);
              setStepSubmitting(false);
              return;
            }
            if (!chem.unit || !chem.unit.trim()) {
              setStepError(`Please select a unit for sub-process #${i + 1} (${sp.sub_process_name}) chemical row #${j + 1}.`);
              setStepSubmitting(false);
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

    const tempTarget = editingStep?.temperature_target ?? (finalParamRows[0]?.['TEMP_TARGET'] || filteredParams['TEMP_TARGET'] || undefined);
    const rampRate = editingStep?.ramp_rate ?? (finalParamRows[0]?.['RAMP_RATE'] || filteredParams['RAMP_RATE'] || undefined);
    const dwellTime = editingStep?.dwell_time ?? (finalParamRows[0]?.['DWELL_TIME'] || filteredParams['DWELL_TIME'] || undefined);

    try {
      if (editingStep) {
        // Update existing step
        await api.put(`/lab-trials/${id}/steps/${editingStep.id}`, {
          process_id: selectedProcessId,
          temperature_target: tempTarget,
          ramp_rate: rampRate,
          dwell_time: dwellTime,
          gsm: validatedGsm,
          glm: validatedGlm,
          technical_parameters: finalParamRows,
          chemicals: validatedChemicals,
          colors: validatedColors,
          sub_processes: validatedSubProcesses,
        });
        setActionSuccess('Process step updated successfully.');
      } else {
        // Add new step
        await api.post(`/lab-trials/${id}/steps`, {
          sequence_no: parseInt(sequenceNo, 10),
          process_id: selectedProcessId,
          temperature_target: tempTarget,
          ramp_rate: rampRate,
          dwell_time: dwellTime,
          gsm: validatedGsm,
          glm: validatedGlm,
          technical_parameters: finalParamRows,
          chemicals: validatedChemicals,
          colors: validatedColors,
          sub_processes: validatedSubProcesses,
        });
        setActionSuccess('Process step added to route.');
      }

      setShowStepModal(false);
      setEditingStep(null);
      fetchTrialData();
    } catch (err: any) {
      setStepError(err.response?.data?.message || 'Failed to save process step');
    } finally {
      setStepSubmitting(false);
    }
  };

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
      } else {
        setUnit(createdUnitName);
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


  const handleOpenChemicalModal = (stepId: string) => {
    setActiveStepId(stepId);
    setSelectedChemicalId(chemicals[0]?.id || '');
    setDosage('');
    setUnit(chemicalUnits[0] || 'g/L');
    setChemError('');
    setShowChemicalModal(true);
  };

  const handleAddChemical = async (e: React.FormEvent) => {
    e.preventDefault();
    setChemSubmitting(true);
    setChemError('');

    try {
      await api.post(`/lab-trials/${id}/steps/${activeStepId}/chemicals`, {
        chemical_id: selectedChemicalId,
        dosage,
        unit,
      });

      setShowChemicalModal(false);
      setSelectedChemicalId('');
      setDosage('');
      setUnit('g/L');
      setActionSuccess('Chemical dosing registered.');
      fetchTrialData();
    } catch (err: any) {
      setChemError(err.response?.data?.message || 'Failed to add chemical');
    } finally {
      setChemSubmitting(false);
    }
  };

  const handleRemoveStep = async (stepId: string) => {
    if (!confirm('Are you sure you want to remove this step and its chemicals?')) return;
    try {
      await api.delete(`/lab-trials/${id}/steps/${stepId}`);
      setActionSuccess('Step removed from trial route.');
      fetchTrialData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to remove step');
    }
  };

  // Step Reordering Logic
  const handleReorderSteps = async (newSteps: any[]) => {
    setReordering(true);
    // Optimistic UI update
    setTrial((prev: any) => ({
      ...prev,
      steps: newSteps.map((s, idx) => ({ ...s, sequence_no: idx + 1 })),
    }));

    try {
      const stepIds = newSteps.map((s) => s.id);
      await api.put(`/lab-trials/${id}/steps/reorder`, { step_ids: stepIds });
      setActionSuccess('Process step sequence reordered successfully.');
      fetchTrialData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to persist reordered sequence');
      fetchTrialData();
    } finally {
      setReordering(false);
    }
  };

  const handleMoveStep = (fromIndex: number, toIndex: number) => {
    if (!trial?.steps || toIndex < 0 || toIndex >= trial.steps.length) return;
    const updated = [...trial.steps];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    handleReorderSteps(updated);
  };

  // Drag & drop handlers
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

  const handleApprove = async () => {
    if (!confirm('Approve this Lab Trial and atomically generate a permanent Master Recipe?')) return;

    setApprovalSubmitting(true);
    setError('');

    try {
      const res = await api.post(`/lab-trials/${id}/approve`, {});
      setActionSuccess(`Lab trial approved! Permanent Master Recipe generated: ${res.data.recipe_id}`);
      fetchTrialData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Approval failed');
    } finally {
      setApprovalSubmitting(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    setApprovalSubmitting(true);
    setError('');

    try {
      await api.post(`/lab-trials/${id}/reject`, { reason: rejectReason });
      setShowRejectModal(false);
      setActionSuccess('Lab trial rejected.');
      fetchTrialData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Rejection failed');
    } finally {
      setApprovalSubmitting(false);
    }
  };

  const handleSendForApproval = async () => {
    if (!trial) return;
    if (!trial.quality_id) {
      setError('Please select a Fabric Quality before sending for approval.');
      return;
    }

    if (!hasStepsOrV2) {
      setError('Please add at least one Process Step or Main Process before sending for approval.');
      return;
    }

    if (!confirm('Submit this Lab Trial for Mill Master review?')) return;

    setResubmitting(true);
    setError('');
    setActionSuccess('');

    try {
      await api.post(`/lab-trials/${id}/submit-for-approval`, {});
      setActionSuccess('Lab trial successfully submitted for Mill Master review.');
      fetchTrialData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to submit lab trial for approval');
    } finally {
      setResubmitting(false);
    }
  };

  const selectedProc = processes.find((p) => p.id === selectedProcessId);
  const applicableParamIds: string[] = Array.isArray(selectedProc?.applicable_parameters)
    ? selectedProc.applicable_parameters
    : [];

  if (loading) {
    return (
      <div className="p-12 text-center text-slate-500">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600 mx-auto mb-3"></div>
        Loading lab trial details...
      </div>
    );
  }

  if (!trial) {
    return (
      <div className="p-6 text-center text-red-600">
        <p>Lab trial not found or could not be loaded.</p>
        <Link href="/lab" className="text-blue-600 hover:underline">← Back to Lab Trials</Link>
      </div>
    );
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED': return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'REJECTED': return 'bg-red-100 text-red-800 border-red-300';
      case 'DRAFT': return 'bg-slate-100 text-slate-800 border-slate-300';
      case 'PENDING':
      default: return 'bg-amber-100 text-amber-800 border-amber-300';
    }
  };

  const customerObj = customers.find((c) => c.id === trial.customer_id);
  const customerDisplay = customerObj ? `${customerObj.company_name} (${customerObj.customer_code})` : (trial.customer_id ? 'Assigned' : 'Not Assigned');

  const weaverObj = weavers.find((w) => w.id === trial.weaver_id);
  const weaverDisplay = weaverObj ? `${weaverObj.weaver_name} (${weaverObj.weaver_code})` : (trial.weaver_id ? 'Assigned' : 'Not Assigned');

  const qualityObj = qualities.find((q) => q.id === trial.quality_id);
  const qualityDisplay = qualityObj ? `${qualityObj.quality_name} (${qualityObj.quality_code})` : '—';

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900 font-mono">{trial.lab_process_id}</h1>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusBadge(trial.status)}`}>
              {trial.status}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Customer: <strong className="text-slate-800">{customerDisplay}</strong> | Weaver: <strong className="text-slate-800">{weaverDisplay}</strong> | Fabric Quality: <strong className="text-slate-800">{qualityDisplay}</strong>
          </p>
          <p className="text-sm text-slate-500 mt-1">Target Shade: <span className="font-bold text-slate-800">{trial.target_color || '—'}</span></p>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          {/* Quick actions in header */}
          {isDraft && isLabAssistant && (
            <button
              type="button"
              onClick={handleSendForApproval}
              disabled={resubmitting || !hasStepsOrV2}
              className="px-4 py-1.5 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700 transition flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              {resubmitting ? 'Submitting...' : 'Send for Approval'}
            </button>
          )}
          {isDraft && isMillMaster && (
            <button
              type="button"
              onClick={handleApprove}
              disabled={approvalSubmitting || !hasStepsOrV2}
              className="px-4 py-1.5 bg-emerald-600 text-white rounded text-xs font-bold hover:bg-emerald-700 transition flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              {approvalSubmitting ? 'Finalizing...' : '✔ Approve & Generate Recipe'}
            </button>
          )}
          {isRejected && isLabAssistant && (
            <button
              type="button"
              onClick={handleSendForApproval}
              disabled={resubmitting || !hasStepsOrV2}
              className="px-4 py-1.5 bg-purple-600 text-white rounded text-xs font-bold hover:bg-purple-700 transition flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {resubmitting ? 'Submitting...' : 'Send for Approval'}
            </button>
          )}
          {isRejected && isMillMaster && (
            <button
              type="button"
              onClick={handleApprove}
              disabled={approvalSubmitting || !hasStepsOrV2}
              className="px-4 py-1.5 bg-emerald-600 text-white rounded text-xs font-bold hover:bg-emerald-700 transition flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              {approvalSubmitting ? 'Finalizing...' : '✔ Approve & Generate Recipe'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold border border-slate-300 transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            title="Print Lab Trial Report"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            <span>Print</span>
          </button>

          {user && ['MILL_MASTER', 'LAB_ASSISTANT'].includes(user.role) && (
            <Link
              href={`/lab/new?duplicateTrialId=${trial.id}`}
              className="px-3.5 py-1.5 bg-purple-50 text-purple-700 border border-purple-300 rounded text-xs font-semibold hover:bg-purple-100 transition flex items-center gap-1.5 shadow-xs"
            >
              <Copy className="w-3.5 h-3.5" />
              Duplicate Recipe / Trial
            </Link>
          )}
          <Link href="/lab" className="text-sm text-slate-600 hover:text-slate-900 font-medium">
            ← Back to Lab Trials
          </Link>
        </div>
      </div>

      {actionSuccess && <div className="p-4 bg-emerald-50 text-emerald-800 rounded border border-emerald-200 font-semibold">{actionSuccess}</div>}
      {error && <div className="p-4 bg-red-50 text-red-700 rounded border border-red-200">{error}</div>}

      {/* PENDING Trial Read-Only Notice */}
      {isPending && !isMillMaster && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-lg p-5 flex items-start gap-3 shadow-sm">
          <div className="p-2 bg-amber-100 text-amber-700 rounded-full shrink-0 mt-0.5">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-amber-900">Submitted for Mill Master Approval — Awaiting Review</h3>
            <p className="text-xs text-amber-800 mt-1">
              This lab trial has been submitted and is currently locked for editing while pending Mill Master sign-off.
            </p>
          </div>
        </div>
      )}

      {/* DRAFT Trial Banner */}
      {isDraft && (
        <div className="bg-slate-50 border-2 border-slate-300 rounded-lg p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-slate-200 text-slate-700 rounded-full shrink-0 mt-0.5">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">Draft Lab Process Trial</h3>
                <span className="text-xs bg-slate-200 text-slate-800 font-semibold px-2 py-0.5 rounded">Unsubmitted</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Unfinished work saved as draft. You can configure process steps and chemicals, then click &quot;Send for Approval&quot; when ready.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {isMillMaster ? (
              <button
                type="button"
                onClick={handleApprove}
                disabled={approvalSubmitting || !hasStepsOrV2}
                className="px-5 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-bold hover:bg-emerald-700 transition shadow flex items-center gap-2 disabled:opacity-50"
              >
                {approvalSubmitting ? 'Finalizing...' : '✔ Approve & Generate Recipe'}
              </button>
            ) : isLabAssistant ? (
              <button
                type="button"
                onClick={handleSendForApproval}
                disabled={resubmitting || !hasStepsOrV2}
                className="px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 transition shadow flex items-center gap-2 disabled:opacity-50"
              >
                {resubmitting ? 'Submitting...' : 'Send for Approval'}
              </button>
            ) : null}
          </div>
        </div>
      )}

      {/* REJECTED Trial Banner & Resubmission Workflow */}
      {isRejected && (
        <div className="bg-red-50 border-2 border-red-300 rounded-lg p-5 space-y-3 shadow-sm">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-red-100 text-red-700 rounded-full shrink-0 mt-0.5">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-red-900">Lab Process Trial Rejected</h3>
                  <span className="text-xs bg-red-200 text-red-800 font-semibold px-2 py-0.5 rounded">Editable Draft</span>
                </div>
                {trial.latest_rejection_reason ? (
                  <p className="text-sm text-red-800 bg-white/70 p-2.5 rounded border border-red-200">
                    <strong>Rejection Reason:</strong> {trial.latest_rejection_reason}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {isMillMaster ? (
                <button
                  type="button"
                  onClick={handleApprove}
                  disabled={approvalSubmitting || !hasStepsOrV2}
                  className="px-5 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-bold hover:bg-emerald-700 transition shadow flex items-center gap-2 disabled:opacity-50"
                >
                  {approvalSubmitting ? 'Finalizing...' : '✔ Approve & Generate Recipe'}
                </button>
              ) : isLabAssistant ? (
                <button
                  type="button"
                  onClick={handleSendForApproval}
                  disabled={resubmitting || !hasStepsOrV2}
                  className="px-5 py-2.5 bg-purple-600 text-white rounded-lg text-sm font-bold hover:bg-purple-700 transition shadow flex items-center gap-2 disabled:opacity-50"
                >
                  <RotateCcw className="w-4 h-4" />
                  {resubmitting ? 'Submitting...' : 'Send for Approval'}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Trial Overview Card */}
      <div className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-4">
        <div className="flex justify-between items-center border-b pb-3">
          <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Lab Trial Bindings</h2>
          {canEdit && (
            <button
              onClick={handleOpenEditBasic}
              className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 hover:underline"
            >
              <Edit2 className="w-3.5 h-3.5" />
              Edit Basic Details
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Customer</span>
            <p className="text-sm font-semibold text-slate-900 mt-1">{customerDisplay}</p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Weaver</span>
            <p className="text-sm font-semibold text-slate-900 mt-1">{weaverDisplay}</p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Fabric Quality</span>
            <p className="text-sm font-bold text-slate-900 mt-1">{qualityDisplay}</p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Target Shade</span>
            <p className="text-base font-bold text-slate-900 mt-1">{trial.target_color || '—'}</p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Color Density</span>
            <p className="text-base font-bold text-purple-700 mt-1">{trial.color_density_percent}%</p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">GSM (g/m²)</span>
            <p className="text-base font-bold text-slate-900 mt-1 font-mono">{trial.gsm ? `${trial.gsm} g/m²` : '—'}</p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">GLM (g/m)</span>
            <p className="text-base font-bold text-slate-900 mt-1 font-mono">{trial.glm ? `${trial.glm} g/m` : '—'}</p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Lab Assistant</span>
            <p className="text-sm font-semibold text-slate-900 mt-1">{trial.lab_assistant_id ? 'Assigned' : 'N/A'}</p>
          </div>
          <div>
            <span className="text-xs uppercase font-semibold text-slate-400">Approval Status</span>
            <p className="text-sm font-bold text-slate-900 mt-1">{trial.status}</p>
          </div>
        </div>
      </div>

      {/* Mill Master Approval Action Panel (Only when PENDING) */}
      {isMillMaster && isPending && (
        <div className="bg-gradient-to-r from-slate-900 to-blue-950 text-white rounded-lg p-6 flex flex-col sm:flex-row justify-between items-center gap-4 shadow-lg">
          <div>
            <h3 className="text-lg font-bold">Mill Master Sign-Off Required</h3>
            <p className="text-sm text-slate-300 mt-0.5">
              Approving this trial will atomically clone the steps and chemicals into an active permanent Master Recipe.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowRejectModal(true)}
              disabled={approvalSubmitting}
              className="px-4 py-2 bg-red-600 text-white rounded font-medium hover:bg-red-700 transition disabled:opacity-50 text-sm"
            >
              Reject Trial
            </button>
            <button
              onClick={handleApprove}
              disabled={approvalSubmitting}
              className="px-6 py-2 bg-emerald-500 text-white rounded font-bold hover:bg-emerald-600 transition disabled:opacity-50 text-sm shadow"
            >
              {approvalSubmitting ? 'Approving...' : '✔ Approve & Generate Recipe'}
            </button>
          </div>
        </div>
      )}

      {/* Process Route Section */}
      {isV2 ? (
        <ProcessBuilder
          trialId={trial.id}
          status={trial.status}
        />
      ) : (
        <div className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-6">
        <div className="flex justify-between items-center border-b pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-5 h-5 text-purple-600" />
              Process Route Sequence ({trial.steps?.length || 0} Steps)
            </h2>
            <p className="text-xs text-slate-500">
              Ordered unit operations with dynamic technical parameters. {canEdit ? 'Drag cards or use arrows to adjust sequence order.' : ''}
            </p>
          </div>
          {canEdit && (
            <button
              onClick={handleOpenAddStep}
              className="px-4 py-2 bg-blue-600 text-white rounded text-sm font-semibold hover:bg-blue-700 transition flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Add Process Step
            </button>
          )}
        </div>

        {!trial.steps || trial.steps.length === 0 ? (
          <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-lg bg-slate-50 space-y-3">
            <Settings2 className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">No process steps defined for this trial yet.</p>
            {canEdit && (
              <button
                onClick={handleOpenAddStep}
                className="px-4 py-2 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700 transition"
              >
                + Add First Process Step
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {trial.steps.map((step: any, idx: number) => {
              const proc = processes.find((p) => p.id === step.process_id);
              const processName =
                step.process_name ||
                proc?.process_name ||
                step.process_id;
              const machineClass =
                step.required_machine_class ||
                proc?.required_machine_class;

              const applicableIds: string[] =
                step.applicable_parameters || proc?.applicable_parameters || [];
              const scalarIds = applicableIds.filter((pId: string) => pId !== 'COLOR_COMPOSITION');

              const configuredScalars = scalarIds.filter((pId: string) => {
                const v =
                  pId === 'TEMP_TARGET'
                    ? step.temperature_target || step.parameters?.[pId]
                    : pId === 'RAMP_RATE'
                    ? step.ramp_rate || step.parameters?.[pId]
                    : pId === 'DWELL_TIME'
                    ? step.dwell_time || step.parameters?.[pId]
                    : step.parameters?.[pId];
                return v !== undefined && v !== null && v !== '';
              });

              return (
                <div
                  key={step.id}
                  draggable={canEdit}
                  onDragStart={() => handleDragStart(idx)}
                  onDragOver={(e) => handleDragOver(e, idx)}
                  onDrop={(e) => handleDrop(e, idx)}
                  onDragEnd={handleDragEnd}
                  className={`border rounded-lg p-4 bg-slate-50 space-y-3 transition ${
                    draggedIndex === idx ? 'opacity-40 border-dashed border-purple-500' : 'border-slate-200'
                  } ${dragOverIndex === idx && draggedIndex !== idx ? 'border-2 border-purple-600 bg-purple-50/30' : ''}`}
                >
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-3">
                      {canEdit && (
                        <div
                          className="cursor-grab active:cursor-grabbing p-1 text-slate-400 hover:text-slate-600"
                          title="Drag to reorder"
                        >
                          <GripVertical className="w-5 h-5" />
                        </div>
                      )}
                      <span className="w-7 h-7 bg-purple-600 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">
                        {step.sequence_no || idx + 1}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-base">{processName}</span>
                          {machineClass && (
                            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-200">
                              {machineClass}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            disabled={idx === 0 || reordering}
                            onClick={() => handleMoveStep(idx, idx - 1)}
                            title="Move step up"
                            className="p-1.5 text-slate-500 hover:text-slate-800 disabled:opacity-30 rounded hover:bg-slate-200"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === trial.steps.length - 1 || reordering}
                            onClick={() => handleMoveStep(idx, idx + 1)}
                            title="Move step down"
                            className="p-1.5 text-slate-500 hover:text-slate-800 disabled:opacity-30 rounded hover:bg-slate-200"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleOpenEditStep(step)}
                            className="px-2.5 py-1 bg-slate-200 text-slate-800 rounded text-xs font-semibold hover:bg-slate-300 transition flex items-center gap-1"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            onClick={() => handleOpenChemicalModal(step.id)}
                            className="px-3 py-1 bg-purple-600 text-white rounded text-xs font-semibold hover:bg-purple-700 transition flex items-center gap-1"
                          >
                            <FlaskConical className="w-3.5 h-3.5" />
                            + Chemical
                          </button>
                          <button
                            onClick={() => handleRemoveStep(step.id)}
                            className="p-1 text-red-600 hover:text-red-800 rounded hover:bg-red-50"
                            title="Remove Step"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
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
                              {paramCols.map((pId: string) => {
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
                                {paramCols.map((pId: string) => (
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
                        No parameters configured for this operation
                      </div>
                    );
                  })()}

                  {/* Step Color Dosings Sub-list */}
                  {step.colors && step.colors.length > 0 && (
                    <div className="pl-4 border-l-2 border-purple-300 space-y-1 text-xs">
                      <span className="font-semibold text-purple-900 uppercase">Color Dosing:</span>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {step.colors.map((c: any) => {
                          const colorObj = colors.find((col) => col.id === c.color_id);
                          const colorName = c.color_name || colorObj?.color_name || c.color_id;
                          const swatch = getSwatchColor(colorObj?.color_code, colorObj?.color_name);
                          return (
                            <span
                              key={c.id || c.color_id}
                              className="inline-flex items-center gap-1.5 bg-purple-50 text-purple-900 px-2.5 py-1 rounded font-semibold border border-purple-200"
                            >
                              <span
                                className="w-3 h-3 rounded-full border border-slate-300 shadow-2xs shrink-0"
                                style={{ backgroundColor: swatch }}
                              />
                              <span>{colorName} — </span>
                              <strong className="font-mono text-purple-700">{c.dosage} {c.unit}</strong>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Chemical Dosings Sub-list */}
                  {step.chemicals && step.chemicals.length > 0 && (
                    <div className="pl-4 border-l-2 border-emerald-300 space-y-1 text-xs">
                      <span className="font-semibold text-emerald-900 uppercase">Chemical Dosing:</span>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {step.chemicals.map((c: any) => {
                          const chemName =
                            c.chemical_name ||
                            chemicals.find((ch) => ch.id === c.chemical_id)?.chemical_name ||
                            c.chemical_id;
                          return (
                            <span
                              key={c.id}
                              className="bg-emerald-50 text-emerald-900 px-2.5 py-1 rounded font-semibold border border-emerald-200"
                            >
                              {chemName} — <span className="font-mono text-emerald-700">{c.dosage} {c.unit}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Step GSM & GLM Summary */}
                  {(step.gsm || step.glm) && (
                    <div className="pl-4 border-l-2 border-blue-300 space-y-1 text-xs">
                      <span className="font-semibold text-blue-900 uppercase">Target Fabric Weight:</span>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {step.gsm && (
                          <span className="inline-flex items-center gap-1.5 bg-blue-50 text-blue-900 px-2.5 py-1 rounded font-semibold border border-blue-200">
                            <span>GSM:</span>
                            <strong className="font-mono text-blue-700">{step.gsm} g/m²</strong>
                          </span>
                        )}
                        {step.glm && (
                          <span className="inline-flex items-center gap-1.5 bg-indigo-50 text-indigo-900 px-2.5 py-1 rounded font-semibold border border-indigo-200">
                            <span>GLM:</span>
                            <strong className="font-mono text-indigo-700">{step.glm} g/m</strong>
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Step Sub-Processes Summary */}
                  {step.sub_processes && step.sub_processes.length > 0 && (
                    <div className="p-2.5 bg-white border border-slate-200 rounded text-xs space-y-2 shadow-2xs">
                      <span className="font-bold text-slate-800 uppercase text-[10px] tracking-wider flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-blue-600 inline-block" />
                        Ordered Sub-Processes ({step.sub_processes.length}):
                      </span>
                      <div className="space-y-1.5 pl-2 border-l-2 border-blue-400">
                        {step.sub_processes.map((sp: any, spIdx: number) => (
                          <div key={spIdx} className="bg-slate-50/70 p-2 rounded border border-slate-200 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-900 text-[11px]">
                                {sp.sequence_no || spIdx + 1}. {sp.sub_process_name}
                              </span>
                              <div className="flex items-center gap-2 text-[10px] text-slate-600 font-mono">
                                {sp.temperature_target && <span className="bg-white px-1.5 py-0.5 rounded border border-slate-200">Temp: {sp.temperature_target} °C</span>}
                                {sp.dwell_time && <span className="bg-white px-1.5 py-0.5 rounded border border-slate-200">Time: {sp.dwell_time} min</span>}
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
      </div>
      )}

      {/* Dedicated Trial-Level Attachments Section */}
      <LabTrialAttachments
        trialId={trial.id}
        trialStatus={trial.status}
      />

      {/* Modal: Edit Basic Details */}
      {showEditBasicModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-lg w-full space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-blue-600" />
                Edit Lab Trial Details
              </h3>
              <button
                type="button"
                onClick={() => setShowEditBasicModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            {basicError && <div className="p-3 bg-red-50 text-red-700 text-xs rounded font-semibold">{basicError}</div>}

            <form onSubmit={handleSaveBasic} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Customer (Optional)</label>
                    <AddNewButton
                      onAddNew={() =>
                        navigateToCreate('/customers/new', 'basicForm.customer_id', {
                          showEditBasicModal: true,
                          basicForm,
                        })
                      }
                      allowedRoles={['MILL_MASTER', 'GATE_CLERK']}
                    />
                  </div>
                  <Autocomplete
                    value={basicForm.customer_id}
                    onChange={(val) => setBasicForm({ ...basicForm, customer_id: val || '' })}
                    placeholder="-- Select Customer (Optional) --"
                    allValue=""
                    size="sm"
                    staticOptions={customers.map((c) => ({
                      id: c.id,
                      label: c.company_name,
                      subLabel: `(${c.customer_code})`,
                    }))}
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Weaver (Optional)</label>
                    <AddNewButton
                      onAddNew={() =>
                        navigateToCreate('/weavers/new', 'basicForm.weaver_id', {
                          showEditBasicModal: true,
                          basicForm,
                        })
                      }
                      allowedRoles={['MILL_MASTER', 'GATE_CLERK']}
                    />
                  </div>
                  <Autocomplete
                    value={basicForm.weaver_id}
                    onChange={(val) => setBasicForm({ ...basicForm, weaver_id: val || '' })}
                    placeholder="-- Select Weaver (Optional) --"
                    allValue=""
                    size="sm"
                    staticOptions={weavers.map((w) => ({
                      id: w.id,
                      label: w.weaver_name,
                      subLabel: `(${w.weaver_code})`,
                    }))}
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Fabric Quality *</label>
                    <AddNewButton
                      onAddNew={() =>
                        navigateToCreate('/qualities/new', 'basicForm.quality_id', {
                          showEditBasicModal: true,
                          basicForm,
                        })
                      }
                      allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT']}
                    />
                  </div>
                  <Autocomplete
                    value={basicForm.quality_id}
                    onChange={(val) => setBasicForm({ ...basicForm, quality_id: val || '' })}
                    placeholder="Select Quality"
                    allValue=""
                    size="sm"
                    staticOptions={qualities.map((q) => ({
                      id: q.id,
                      label: q.quality_name,
                      subLabel: `(${q.quality_code})`,
                    }))}
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Target Color Master (Optional)</label>
                    <AddNewButton
                      onAddNew={() =>
                        navigateToCreate('/colors/new', 'basicForm.color_id', {
                          showEditBasicModal: true,
                          basicForm,
                        })
                      }
                      allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT']}
                    />
                  </div>
                  <Autocomplete
                    value={basicForm.color_id}
                    onChange={(val) => setBasicForm({ ...basicForm, color_id: val || '' })}
                    placeholder="-- Select Color (Optional) --"
                    allValue=""
                    size="sm"
                    staticOptions={colors.map((col) => ({
                      id: col.id,
                      label: col.color_name,
                      subLabel: `(${col.color_code})`,
                    }))}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Color / Shade Name (Optional)</label>
                <input
                  type="text"
                  value={basicForm.target_color}
                  onChange={(e) => setBasicForm({ ...basicForm, target_color: e.target.value })}
                  placeholder="e.g. Royal Blue 403 (Optional)"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-900 bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">GSM (g/m²) (Optional)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={basicForm.gsm}
                    onChange={(e) => setBasicForm({ ...basicForm, gsm: e.target.value })}
                    placeholder="e.g. 220.00 (Optional)"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-900 bg-white font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">GLM (g/m) (Optional)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={basicForm.glm}
                    onChange={(e) => setBasicForm({ ...basicForm, glm: e.target.value })}
                    placeholder="e.g. 350.00 (Optional)"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-900 bg-white font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowEditBasicModal(false)}
                  className="px-4 py-1.5 border border-slate-300 rounded text-xs text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={basicSubmitting}
                  className="px-4 py-1.5 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
                >
                  {basicSubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add or Edit Step with Dynamic Process Parameters */}
      {!isV2 && showStepModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-lg w-full space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Settings2 className="w-5 h-5 text-blue-600" />
                {editingStep ? `Edit Step ${editingStep.sequence_no}` : 'Add Process Step'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowStepModal(false);
                  setEditingStep(null);
                }}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            {stepError && <div className="p-3 bg-red-50 text-red-700 text-sm rounded">{stepError}</div>}

            <form onSubmit={handleSaveStep} className="space-y-4 text-xs">
              {!editingStep && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Sequence Order *</label>
                  <input
                    type="number"
                    value={sequenceNo}
                    onChange={(e) => setSequenceNo(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm"
                  />
                </div>
              )}

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Process Unit Operation *</label>
                  <AddNewButton
                    onAddNew={() =>
                      navigateToCreate('/processes/new', 'selectedProcessId', {
                        showStepModal: true,
                        sequenceNo,
                        selectedProcessId,
                        stepParams,
                        stepChemicals,
                        stepColors,
                      })
                    }
                    allowedRoles={['MILL_MASTER', 'PRODUCTION_PLANNER']}
                  />
                </div>
                <Autocomplete
                  value={selectedProcessId}
                  onChange={(val) => setSelectedProcessId(val || '')}
                  placeholder="Select Process"
                  allValue=""
                  staticOptions={processes.map((p) => ({
                    id: p.id,
                    label: `${p.process_name} (${p.process_code})`,
                    subLabel: `— ${p.required_machine_class}`,
                  }))}
                />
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
                    className="px-2.5 py-1 bg-purple-600 text-white rounded text-xs font-semibold hover:bg-purple-700 transition flex items-center gap-1 shadow-xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    + Add Color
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
                                const preserved = {
                                  showStepModal: true,
                                  editingStep,
                                  sequenceNo,
                                  selectedProcessId,
                                  stepParams,
                                  stepChemicals,
                                  stepColors,
                                };
                                setShowStepModal(false);
                                navigateToCreate(
                                  '/colors/new',
                                  `stepColors[${cIdx}].color_id`,
                                  preserved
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
                              <Autocomplete
                                value={col.color_id}
                                onChange={(val) => {
                                  const updated = [...stepColors];
                                  updated[cIdx].color_id = val || '';
                                  setStepColors(updated);
                                }}
                                placeholder="-- Select Color --"
                                allValue=""
                                size="sm"
                                staticOptions={colors.map((c) => ({
                                  id: c.id,
                                  label: c.color_name,
                                  subLabel: `(${c.color_code})`,
                                }))}
                              />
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
                            className="p-1.5 text-red-500 hover:text-red-700 rounded hover:bg-red-50 cursor-pointer"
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
                          <div className="flex justify-between items-center mb-0.5">
                            <label className="block text-[10px] font-semibold text-slate-500">Chemical *</label>
                            <button
                              type="button"
                              onClick={() => {
                                const preserved = {
                                  showStepModal: true,
                                  editingStep,
                                  sequenceNo,
                                  selectedProcessId,
                                  stepParams,
                                  stepChemicals,
                                  stepColors,
                                };
                                setShowStepModal(false);
                                navigateToCreate(
                                  '/chemicals/new',
                                  `stepChemicals[${cIdx}].chemical_id`,
                                  preserved
                                );
                              }}
                              className="inline-flex items-center gap-0.5 text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer transition"
                              title="Create and add new chemical"
                            >
                              + Add New
                            </button>
                          </div>
                          <Autocomplete
                            value={chem.chemical_id}
                            onChange={(val) => {
                              const updated = [...stepChemicals];
                              updated[cIdx].chemical_id = val || '';
                              setStepChemicals(updated);
                            }}
                            placeholder="-- Select Chemical --"
                            allValue=""
                            size="sm"
                            staticOptions={chemicals.map((c) => ({
                              id: c.id,
                              label: c.chemical_name,
                              subLabel: c.chemical_code ? `(${c.chemical_code})` : undefined,
                            }))}
                          />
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
                      className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded text-xs font-semibold shadow-2xs transition flex items-center gap-1 cursor-pointer"
                      title="Add a new Sub-Process to Master"
                    >
                      <Plus className="w-3.5 h-3.5 text-slate-500" />
                      <span>+ New Master</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddSubProcessTop}
                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold shadow-xs transition flex items-center gap-1 cursor-pointer"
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
                              <Autocomplete
                                value={sp.sub_process_name}
                                onChange={(val) => {
                                  const updated = [...stepSubProcesses];
                                  const match = subProcessesMaster.find((m) => m.sub_process_name === val);
                                  updated[spIdx].sub_process_name = val || '';
                                  updated[spIdx].sub_process_id = match?.id || undefined;
                                  setStepSubProcesses(updated);
                                }}
                                placeholder="Select Sub-process"
                                allValue=""
                                size="sm"
                                staticOptions={subProcessesMaster.map((m) => ({
                                  id: m.sub_process_name,
                                  label: m.sub_process_name,
                                }))}
                              />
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
                                setStepSubProcesses(updated.map((item: any, idx: number) => ({ ...item, sequence_no: idx + 1 })));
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
                                setStepSubProcesses(updated.map((item: any, idx: number) => ({ ...item, sequence_no: idx + 1 })));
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
                                setStepSubProcesses(updated.map((item: any, idx: number) => ({ ...item, sequence_no: idx + 1 })));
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
                              {sp.chemicals.map((cRow: any, cI: number) => (
                                <div key={cI} className="flex items-center gap-1.5 bg-white p-1.5 rounded border border-emerald-200">
                                  <div className="flex-1">
                                    <Autocomplete
                                      value={cRow.chemical_id}
                                      onChange={(val) => {
                                        const updated = [...stepSubProcesses];
                                        updated[spIdx].chemicals[cI].chemical_id = val || '';
                                        setStepSubProcesses(updated);
                                      }}
                                      placeholder="-- Select Chemical --"
                                      allValue=""
                                      size="sm"
                                      staticOptions={chemicals.map((c) => ({
                                        id: c.id,
                                        label: c.chemical_name,
                                        subLabel: c.chemical_code ? `(${c.chemical_code})` : undefined,
                                      }))}
                                    />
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
                                        updated[spIdx].chemicals[cI].dosage = e.target.value;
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
                                        updated[spIdx].chemicals[cI].unit = e.target.value;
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
                                      updated[spIdx].chemicals = updated[spIdx].chemicals.filter((_: any, i: number) => i !== cI);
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
                        className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold shadow-xs transition flex items-center gap-1 cursor-pointer"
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
                    setShowStepModal(false);
                    setEditingStep(null);
                  }}
                  className="px-4 py-1.5 border border-slate-300 rounded text-sm text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={stepSubmitting}
                  className="px-4 py-1.5 bg-blue-600 text-white rounded text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
                >
                  {stepSubmitting ? 'Saving...' : editingStep ? 'Update Step' : 'Add Step'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* Modal: Add Chemical */}
      {!isV2 && showChemicalModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <FlaskConical className="w-5 h-5 text-purple-600" />
                Add Chemical Dosing
              </h3>
              <button
                type="button"
                onClick={() => setShowChemicalModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            {chemError && <div className="p-3 bg-red-50 text-red-700 text-sm rounded">{chemError}</div>}

            <form onSubmit={handleAddChemical} className="space-y-4">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Chemical Master *</label>
                  <AddNewButton
                    onAddNew={() =>
                      navigateToCreate('/chemicals/new', 'selectedChemicalId', {
                        showChemicalModal: true,
                        activeStepId,
                        selectedChemicalId,
                        dosage,
                        unit,
                      })
                    }
                    allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT', 'STORE_MANAGER']}
                  />
                </div>
                <Autocomplete
                  value={selectedChemicalId}
                  onChange={(val) => setSelectedChemicalId(val || '')}
                  placeholder="Select Chemical"
                  allValue=""
                  staticOptions={chemicals.map((c) => ({
                    id: c.id,
                    label: c.chemical_name,
                    subLabel: c.chemical_code ? `(${c.chemical_code})` : undefined,
                  }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Dosage *</label>
                  <input
                    type="number"
                    step="0.001"
                    placeholder="e.g. 1.25"
                    value={dosage}
                    onChange={(e) => setDosage(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Unit *</label>
                  <select
                    value={unit}
                    onChange={(e) => {
                      if (e.target.value === '__ADD_NEW_UNIT__') {
                        setTargetUnitRowIndex(null);
                        setAddUnitError('');
                        setNewUnitName('');
                        setNewUnitDesc('');
                        setShowAddUnitModal(true);
                        return;
                      }
                      setUnit(e.target.value);
                    }}
                    required
                    className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm bg-white"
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
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setShowChemicalModal(false)}
                  className="px-4 py-1.5 border border-slate-300 rounded text-sm text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={chemSubmitting}
                  className="px-4 py-1.5 bg-purple-600 text-white rounded text-sm font-semibold hover:bg-purple-700 disabled:opacity-50"
                >
                  {chemSubmitting ? 'Adding...' : 'Add Chemical'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add New Chemical Unit */}
      {showAddUnitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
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

            <form onSubmit={handleSaveNewUnit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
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
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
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
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-lg border border-slate-300 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingUnit || !newUnitName.trim()}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs rounded-lg shadow-xs transition disabled:opacity-50"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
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


      {/* Modal: Mill Master Reject Trial */}
      {showRejectModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-red-900">Reject Lab Process Trial</h3>
            <p className="text-xs text-slate-600">
              Please specify the technical rationale for rejecting this trial.
            </p>

            <form onSubmit={handleReject} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Rejection Reason *</label>
                <textarea
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Shade deviation above 1.5 delta-E under D65 light source."
                  className="w-full border border-slate-300 rounded p-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setShowRejectModal(false)}
                  className="px-4 py-1.5 border border-slate-300 rounded text-sm text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={approvalSubmitting}
                  className="px-4 py-1.5 bg-red-600 text-white rounded text-sm font-medium hover:bg-red-700 disabled:opacity-50"
                >
                  {approvalSubmitting ? 'Rejecting...' : 'Reject Trial'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reusable Print Document Modal */}
      <PrintDocumentModal
        isOpen={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        title="Lab Trial Print Preview"
        documentNumber={trial.lab_process_id}
      >
        <LabTrialPrintDocument
          trial={trial}
          customerDisplay={customerDisplay}
          weaverDisplay={weaverDisplay}
          qualityDisplay={qualityDisplay}
        />
      </PrintDocumentModal>
    </div>
  );
}

export default function LabTrialDetailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading trial detail...</div>}>
      <LabTrialDetailContent />
    </Suspense>
  );
}
