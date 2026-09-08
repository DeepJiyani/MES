/* eslint-disable */
'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth/AuthContext';
import { planningSocket } from '@/lib/websocket/planning-socket';
import { PlayCircle, CheckCircle, AlertTriangle, FlaskConical, RefreshCw, Layers, Wrench, Clock, ShieldAlert, Eye, Sparkles, FileText } from 'lucide-react';
import { ProcessDetailsModal } from '@/components/programs/ProcessDetailsModal';
import { Autocomplete } from '@/components/ui/Autocomplete';

interface ExecutionItem {
  execution: {
    id: string;
    machine_id: string;
    program_step_id: string;
    status: 'ALLOCATED' | 'IN_PROGRESS' | 'COMPLETED' | 'PAUSED' | 'CANCELLED';
    operator_id: string | null;
    started_at: string | null;
    completed_at: string | null;
    actual_temperature: string | null;
    actual_speed: string | null;
    input_meters: string | null;
    output_meters: string | null;
    notes: string | null;
  };
  step: {
    id: string;
    program_id: string;
    sequence_no: number;
    required_machine_class: string;
    status: string;
  };
  program: {
    id: string;
    program_id: string;
    assigned_shade_meters: string;
    expected_completion_date: string;
    priority: number;
    status: string;
    is_recipe_customized?: boolean;
    recipe_id?: string;
    recipe?: any;
  };
  process: {
    id: string;
    process_name: string;
    required_machine_class: string;
    visual_icon?: string;
  };
  machine: {
    id: string;
    machine_name: string;
    machine_class: string;
    status: string;
    is_operational: boolean;
  };
  customer?: {
    company_name: string;
  };
  shadeSplit?: {
    shade_code: string;
  };
  lot?: {
    lot_number: string;
  };
  weaver?: any;
  quality?: any;
  color?: any;
}

interface ChemicalItem {
  id: string;
  chemical_code: string;
  chemical_name: string;
  unit: string;
  is_active: boolean;
}

export default function ExecutionPage() {
  const { user } = useAuth();
  const [executions, setExecutions] = useState<ExecutionItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Complete Step Form State
  const [completeForm, setCompleteForm] = useState({
    actual_temperature: '',
    actual_speed: '',
    input_meters: '',
    output_meters: '',
    notes: '',
  });

  // Chemical Request Modal State
  const [isChemModalOpen, setIsChemModalOpen] = useState(false);
  const [chemicals, setChemicals] = useState<ChemicalItem[]>([]);
  const [chemForm, setChemForm] = useState({
    chemical_id: '',
    quantity: '',
    unit: 'KG',
  });

  // Breakdown Modal State
  const [isBreakdownModalOpen, setIsBreakdownModalOpen] = useState(false);
  const [breakdownForm, setBreakdownForm] = useState({
    breakdown_type: 'MECHANICAL',
    description: '',
  });

  // Process Details Modal State
  const [selectedProcessStep, setSelectedProcessStep] = useState<any | null>(null);

  const fetchWorkstationState = useCallback(async () => {
    try {
      const res = await api.get('/planning/kanban');
      const items: ExecutionItem[] = [];

      if (res.data && res.data.machines) {
        for (const col of res.data.machines) {
          if (col.activeExecution) {
            items.push({
              ...col.activeExecution,
              machine: col.machine,
            });
          }
        }
      }

      setExecutions(items);
      if (items.length > 0 && (!selectedId || !items.some(i => i.execution.id === selectedId))) {
        setSelectedId(items[0].execution.id);
      }
    } catch (err: any) {
      console.error('Failed to load executions', err);
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to load workstation data' });
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  const fetchChemicals = async () => {
    try {
      const res = await api.get('/chemicals?all=true');
      const list: ChemicalItem[] = Array.isArray(res?.data) ? res.data : (res?.data?.data || []);
      const activeList = list.filter((c: ChemicalItem) => c.is_active);
      setChemicals(activeList);
      if (activeList.length > 0) {
        setChemForm(prev => ({ ...prev, chemical_id: activeList[0].id, unit: activeList[0].unit || 'KG' }));
      }
    } catch (err) {
      console.error('Failed to load chemicals', err);
    }
  };

  useEffect(() => {
    fetchWorkstationState();
    fetchChemicals();

    planningSocket.connect();

    planningSocket.on('PROCESS_STARTED', fetchWorkstationState);
    planningSocket.on('PROCESS_COMPLETED', fetchWorkstationState);
    planningSocket.on('MACHINE_ALLOCATED', fetchWorkstationState);
    planningSocket.on('MACHINE_DEALLOCATED', fetchWorkstationState);
    planningSocket.on('BREAKDOWN_REPORTED', fetchWorkstationState);
    planningSocket.on('PROGRAM_REROUTED', fetchWorkstationState);
    planningSocket.on('MACHINE_RESOLVED', fetchWorkstationState);

    return () => {
      planningSocket.off('PROCESS_STARTED', fetchWorkstationState);
      planningSocket.off('PROCESS_COMPLETED', fetchWorkstationState);
      planningSocket.off('MACHINE_ALLOCATED', fetchWorkstationState);
      planningSocket.off('MACHINE_DEALLOCATED', fetchWorkstationState);
      planningSocket.off('BREAKDOWN_REPORTED', fetchWorkstationState);
      planningSocket.off('PROGRAM_REROUTED', fetchWorkstationState);
      planningSocket.off('MACHINE_RESOLVED', fetchWorkstationState);
    };
  }, [fetchWorkstationState]);

  const selectedItem = executions.find(i => i.execution.id === selectedId);

  // Pre-fill input_meters default when selecting an item
  useEffect(() => {
    if (selectedItem) {
      setCompleteForm(prev => ({
        ...prev,
        input_meters: selectedItem.execution.input_meters || selectedItem.program.assigned_shade_meters || '',
        output_meters: selectedItem.execution.output_meters || '',
        actual_temperature: selectedItem.execution.actual_temperature || '',
        actual_speed: selectedItem.execution.actual_speed || '',
        notes: selectedItem.execution.notes || '',
      }));
    }
  }, [selectedId, selectedItem]);

  const handleStartStep = async () => {
    if (!selectedItem) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await api.post(`/executions/${selectedItem.execution.id}/start`);
      setMessage({ type: 'success', text: `Step execution started for ${selectedItem.program.program_id}` });
      await fetchWorkstationState();
    } catch (err: any) {
      const errMsg = err.response?.data?.message || 'Failed to start execution';
      setMessage({ type: 'error', text: errMsg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResumeStep = async () => {
    if (!selectedItem) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await api.post(`/executions/${selectedItem.execution.id}/resume`);
      setMessage({ type: 'success', text: `Step execution resumed for ${selectedItem.program.program_id}` });
      await fetchWorkstationState();
    } catch (err: any) {
      const errMsg = err.response?.data?.message || 'Failed to resume execution';
      setMessage({ type: 'error', text: errMsg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    setSubmitting(true);
    setMessage(null);

    const trimmedInput = completeForm.input_meters.trim();
    const trimmedOutput = completeForm.output_meters.trim();

    const inputMeters = trimmedInput ? parseFloat(trimmedInput) : undefined;
    const outputMeters = trimmedOutput ? parseFloat(trimmedOutput) : undefined;

    if (trimmedInput && (inputMeters === undefined || isNaN(inputMeters) || inputMeters <= 0)) {
      setMessage({ type: 'error', text: 'Input meters must be a positive number if provided' });
      setSubmitting(false);
      return;
    }

    if (trimmedOutput && (outputMeters === undefined || isNaN(outputMeters) || outputMeters <= 0)) {
      setMessage({ type: 'error', text: 'Output meters must be a positive number if provided' });
      setSubmitting(false);
      return;
    }

    if (inputMeters !== undefined && outputMeters !== undefined && outputMeters > inputMeters) {
      setMessage({ type: 'error', text: 'Output meters cannot exceed input meters (OUTPUT_EXCEEDS_INPUT)' });
      setSubmitting(false);
      return;
    }

    if (inputMeters !== undefined && selectedItem.program.assigned_shade_meters) {
      const assigned = parseFloat(selectedItem.program.assigned_shade_meters);
      if (inputMeters > assigned) {
        setMessage({ type: 'error', text: `Input meters (${inputMeters}m) exceeds assigned shade meters (${assigned}m)` });
        setSubmitting(false);
        return;
      }
    }

    try {
      const payload: any = {};
      if (inputMeters !== undefined) payload.input_meters = inputMeters;
      if (outputMeters !== undefined) payload.output_meters = outputMeters;
      if (completeForm.actual_temperature.trim()) {
        const temp = parseFloat(completeForm.actual_temperature);
        if (!isNaN(temp)) payload.actual_temperature = temp;
      }
      if (completeForm.actual_speed.trim()) {
        const speed = parseFloat(completeForm.actual_speed);
        if (!isNaN(speed)) payload.actual_speed = speed;
      }
      if (completeForm.notes.trim()) {
        payload.notes = completeForm.notes.trim();
      }

      await api.post(`/executions/${selectedItem.execution.id}/complete`, payload);

      setMessage({ type: 'success', text: `Step completed successfully!` });
      await fetchWorkstationState();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to complete execution' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleChemicalRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    setSubmitting(true);

    try {
      await api.post('/store/request', {
        chemical_id: chemForm.chemical_id,
        quantity: parseFloat(chemForm.quantity),
        unit: chemForm.unit,
        program_step_id: selectedItem.step.id,
        execution_id: selectedItem.execution.id,
      });
      setMessage({ type: 'success', text: 'Chemical requisition submitted to store successfully.' });
      setIsChemModalOpen(false);
      setChemForm(prev => ({ ...prev, quantity: '' }));
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to request chemical' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportBreakdown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    setSubmitting(true);

    try {
      await api.post('/breakdowns', {
        machine_id: selectedItem.machine.id,
        program_step_id: selectedItem.step.id,
        breakdown_type: breakdownForm.breakdown_type,
        description: breakdownForm.description || undefined,
      });
      setMessage({ type: 'success', text: `Breakdown reported for ${selectedItem.machine.machine_name}. Execution PAUSED.` });
      setIsBreakdownModalOpen(false);
      setBreakdownForm({ breakdown_type: 'MECHANICAL', description: '' });
      await fetchWorkstationState();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to report breakdown' });
    } finally {
      setSubmitting(false);
    }
  };

  const isOperatorOrMaster = user?.role === 'MILL_MASTER' || user?.role === 'MACHINE_OPERATOR';

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Wrench className="w-6 h-6 text-blue-600" />
            Shop-Floor Execution Workstation
          </h1>
          <p className="text-sm text-gray-600">Start operations, capture process parameters, request chemicals, and complete execution runs.</p>
        </div>
        <button
          onClick={fetchWorkstationState}
          disabled={loading}
          className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none"
        >
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Global Alert Notification */}
      {message && (
        <div className={`p-4 rounded-md text-sm font-medium border flex items-start justify-between ${
          message.type === 'success'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-red-50 text-red-800 border-red-200'
        }`}>
          <div className="flex items-center gap-2">
            {message.type === 'success' ? <CheckCircle className="w-5 h-5 text-emerald-600" /> : <AlertTriangle className="w-5 h-5 text-red-600" />}
            <span>{message.text}</span>
          </div>
          <button onClick={() => setMessage(null)} className="text-gray-400 hover:text-gray-600 font-bold ml-4">✕</button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-pulse">
          <div className="h-96 bg-gray-200 rounded-lg"></div>
          <div className="md:col-span-2 h-96 bg-gray-200 rounded-lg"></div>
        </div>
      ) : executions.length === 0 ? (
        <div className="bg-white border border-dashed border-gray-300 rounded-xl p-12 text-center text-gray-500 space-y-3">
          <Layers className="w-12 h-12 mx-auto text-gray-400" />
          <h3 className="text-lg font-semibold text-gray-800">No Active Machine Executions</h3>
          <p className="text-sm text-gray-500 max-w-md mx-auto">
            There are currently no machine steps allocated or in progress. Allocate programs from the Planning Kanban board to begin execution.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Workstation Queue */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-500 flex items-center justify-between">
              <span>Active Workstations</span>
              <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full">{executions.length}</span>
            </h2>

            <div className="space-y-2">
              {executions.map(item => {
                const isSelected = item.execution.id === selectedId;
                const isAllocated = item.execution.status === 'ALLOCATED';
                const isInProgress = item.execution.status === 'IN_PROGRESS';

                return (
                  <button
                    key={item.execution.id}
                    onClick={() => setSelectedId(item.execution.id)}
                    className={`w-full text-left p-4 rounded-lg border transition-all ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/50 shadow-sm ring-1 ring-blue-600'
                        : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold text-gray-900 text-sm">{item.machine.machine_name}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wide ${
                        isInProgress
                          ? 'bg-amber-100 text-amber-800 border border-amber-200'
                          : isAllocated
                          ? 'bg-blue-100 text-blue-800 border border-blue-200'
                          : 'bg-gray-100 text-gray-800'
                      }`}>
                        {item.execution.status}
                      </span>
                    </div>

                    <div className="text-xs text-gray-600 space-y-0.5">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-gray-800">Program: {item.program.program_id}</span>
                        {item.program?.is_recipe_customized && (
                          <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-1.5 py-0.2 rounded flex items-center gap-0.5">
                            <Sparkles className="w-2.5 h-2.5 text-amber-600" />
                            Custom
                          </span>
                        )}
                      </div>
                      <div>Process: {item.process.process_name} ({item.step.required_machine_class})</div>
                      <div>Assigned: {item.program.assigned_shade_meters} m</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Execution Control Panel */}
          {selectedItem && (
            <div className="lg:col-span-2 bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden flex flex-col">
              {/* Card Header */}
              <div className="bg-gray-50 border-b border-gray-200 p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-gray-900">{selectedItem.machine.machine_name}</h2>
                    <span className="text-xs px-2 py-0.5 bg-gray-200 text-gray-700 rounded font-mono">
                      {selectedItem.machine.machine_class}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Program {selectedItem.program.program_id} · Step sequence #{selectedItem.step.sequence_no}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedProcessStep({
                        step: selectedItem.step,
                        program: selectedItem.program,
                        process: selectedItem.process,
                        machine: selectedItem.machine,
                        execution: selectedItem.execution,
                        customer: selectedItem.customer,
                        weaver: selectedItem.weaver,
                        quality: selectedItem.quality,
                        shadeSplit: selectedItem.shadeSplit,
                        color: selectedItem.color,
                        recipe: selectedItem.program?.recipe || { id: selectedItem.program?.recipe_id },
                      })
                    }
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 shadow-2xs"
                    title="View effective recipe details and process sheet for this step"
                  >
                    <Eye className="w-3.5 h-3.5 text-blue-600" />
                    <span>View Process Details / Recipe Sheet</span>
                  </button>

                  <span className={`text-xs font-bold px-2.5 py-1 rounded uppercase tracking-wide ${
                    selectedItem.execution.status === 'IN_PROGRESS'
                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                      : 'bg-blue-100 text-blue-800 border border-blue-300'
                  }`}>
                    {selectedItem.execution.status}
                  </span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-6 space-y-6 flex-1">
                {/* Meta details grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-gray-50 p-4 rounded-lg border border-gray-100 text-xs">
                  <div>
                    <span className="text-gray-500 block">Customer</span>
                    <span className="font-semibold text-gray-800">{selectedItem.customer?.company_name || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 block">Shade</span>
                    <span className="font-semibold text-gray-800">{selectedItem.shadeSplit?.shade_code || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 block">Lot Number</span>
                    <span className="font-semibold text-gray-800">{selectedItem.lot?.lot_number || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 block">Assigned Shade Meters</span>
                    <span className="font-bold text-blue-700">{selectedItem.program.assigned_shade_meters} m</span>
                  </div>
                </div>

                {/* Workflow State 1: ALLOCATED */}
                {selectedItem.execution.status === 'ALLOCATED' && (
                  <div className="border border-blue-200 bg-blue-50/40 rounded-xl p-6 text-center space-y-4">
                    <Clock className="w-10 h-10 text-blue-600 mx-auto" />
                    <div>
                      <h3 className="text-base font-bold text-gray-900">Workstation Ready to Start</h3>
                      <p className="text-xs text-gray-600 mt-1 max-w-md mx-auto">
                        This step is allocated to {selectedItem.machine.machine_name}. The operator will be assigned upon starting the execution run.
                      </p>
                    </div>

                    {isOperatorOrMaster ? (
                      <button
                        onClick={handleStartStep}
                        disabled={submitting}
                        className="inline-flex items-center px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg shadow-sm transition disabled:opacity-50"
                      >
                        <PlayCircle className="w-5 h-5 mr-2" />
                        {submitting ? 'Starting...' : 'Start Execution Step'}
                      </button>
                    ) : (
                      <p className="text-xs text-amber-700 font-medium">
                        Only Machine Operators and Mill Masters can start step execution.
                      </p>
                    )}
                  </div>
                )}

                {/* Workflow State 2: IN_PROGRESS */}
                {selectedItem.execution.status === 'IN_PROGRESS' && (
                  <div className="space-y-6">
                    {/* Action Bar (Chemicals / Breakdowns) */}
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-gray-100 rounded-lg border border-gray-200">
                      <span className="text-xs font-semibold text-gray-700">Auxiliary Actions:</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setIsChemModalOpen(true)}
                          className="inline-flex items-center px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium rounded shadow-sm transition"
                        >
                          <FlaskConical className="w-4 h-4 mr-1.5" />
                          Request Chemical
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsBreakdownModalOpen(true)}
                          className="inline-flex items-center px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-medium rounded shadow-sm transition"
                        >
                          <ShieldAlert className="w-4 h-4 mr-1.5" />
                          Report Breakdown
                        </button>
                      </div>
                    </div>

                    {/* Completion Form */}
                    <form onSubmit={handleCompleteStep} className="space-y-4">
                      <h3 className="text-sm font-bold text-gray-900 border-b pb-2">Record Actual Process Parameters</h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">
                            Input Meters
                          </label>
                          <input
                            type="number"
                            step="0.001"
                            value={completeForm.input_meters}
                            onChange={e => setCompleteForm({ ...completeForm, input_meters: e.target.value })}
                            placeholder="e.g. 1000"
                            className="w-full text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 text-gray-900 p-2 border"
                          />
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            Max allowed: {selectedItem.program.assigned_shade_meters} m
                          </p>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">
                            Output Meters
                          </label>
                          <input
                            type="number"
                            step="0.001"
                            value={completeForm.output_meters}
                            onChange={e => setCompleteForm({ ...completeForm, output_meters: e.target.value })}
                            placeholder="e.g. 985"
                            className="w-full text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 text-gray-900 p-2 border"
                          />
                          <p className="text-[11px] text-gray-500 mt-0.5">Must be &le; input meters</p>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Actual Temperature (°C)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={completeForm.actual_temperature}
                            onChange={e => setCompleteForm({ ...completeForm, actual_temperature: e.target.value })}
                            placeholder="e.g. 95.5"
                            className="w-full text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 text-gray-900 p-2 border"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Actual Speed (m/min)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={completeForm.actual_speed}
                            onChange={e => setCompleteForm({ ...completeForm, actual_speed: e.target.value })}
                            placeholder="e.g. 30.0"
                            className="w-full text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 text-gray-900 p-2 border"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Operator Notes / Remarks</label>
                        <textarea
                          rows={2}
                          value={completeForm.notes}
                          onChange={e => setCompleteForm({ ...completeForm, notes: e.target.value })}
                          placeholder="Optional observations regarding shade absorption, tension, or dwell time..."
                          className="w-full text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 text-gray-900 p-2 border"
                        />
                      </div>

                      <div className="pt-3 border-t flex justify-end">
                        <button
                          type="submit"
                          disabled={submitting || !isOperatorOrMaster}
                          className="inline-flex items-center px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-sm transition disabled:opacity-50"
                        >
                          <CheckCircle className="w-5 h-5 mr-2" />
                          {submitting ? 'Completing...' : 'Complete & Advance Step'}
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {/* Workflow State 3: PAUSED */}
                {selectedItem.execution.status === 'PAUSED' && (
                  <div className="border border-amber-200 bg-amber-50/40 rounded-xl p-6 text-center space-y-4">
                    <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto" />
                    <div>
                      <h3 className="text-base font-bold text-gray-900">Execution Paused</h3>
                      <p className="text-xs text-gray-600 mt-1 max-w-md mx-auto">
                        This execution is currently paused. Once the machine breakdown is resolved and the machine is IDLE, you can resume execution.
                      </p>
                    </div>

                    {isOperatorOrMaster ? (
                      <div className="flex justify-center gap-3">
                        <button
                          onClick={handleResumeStep}
                          disabled={submitting}
                          className="inline-flex items-center px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-sm transition disabled:opacity-50"
                        >
                          <PlayCircle className="w-5 h-5 mr-2" />
                          {submitting ? 'Resuming...' : 'Resume Execution'}
                        </button>
                        <Link
                          href="/breakdowns"
                          className="inline-flex items-center px-4 py-2.5 bg-amber-100 hover:bg-amber-200 text-amber-900 text-sm font-semibold rounded-lg shadow-sm transition"
                        >
                          View in Breakdowns
                        </Link>
                      </div>
                    ) : (
                      <p className="text-xs text-amber-700 font-medium">
                        Only Machine Operators and Mill Masters can resume step execution.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Chemical Requisition Modal */}
      {isChemModalOpen && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-amber-600" />
              Requisition Chemical from Store
            </h3>

            <form onSubmit={handleChemicalRequest} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-gray-700 mb-1">Select Chemical</label>
                <Autocomplete
                  value={chemForm.chemical_id}
                  onChange={(val) => {
                    const chem = chemicals.find((c) => c.id === val);
                    setChemForm({ ...chemForm, chemical_id: val || '', unit: chem?.unit || 'KG' });
                  }}
                  placeholder="-- Select Chemical --"
                  allValue=""
                  staticOptions={chemicals.map((c) => ({
                    id: c.id,
                    label: c.chemical_name,
                    subLabel: `(${c.chemical_code}) — ${c.unit}`,
                  }))}
                />
              </div>

              <div>
                <label className="block font-medium text-gray-700 mb-1">Quantity</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  min="0.01"
                  value={chemForm.quantity}
                  onChange={e => setChemForm({ ...chemForm, quantity: e.target.value })}
                  placeholder="e.g. 5.5"
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900"
                />
              </div>

              <div>
                <label className="block font-medium text-gray-700 mb-1">Unit</label>
                <input
                  type="text"
                  readOnly
                  value={chemForm.unit}
                  className="w-full bg-gray-100 border-gray-300 rounded p-2 text-sm border text-gray-700 font-mono"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsChemModalOpen(false)}
                  className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-amber-600 text-white rounded hover:bg-amber-700 text-sm font-medium"
                >
                  {submitting ? 'Submitting...' : 'Submit Requisition'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Breakdown Reporting Modal */}
      {isBreakdownModalOpen && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-600" />
              Report Machine Breakdown
            </h3>

            <p className="text-xs text-gray-600">
              Reporting a breakdown will immediately set {selectedItem.machine.machine_name} to <strong>DOWN</strong> and pause the active execution run.
            </p>

            <form onSubmit={handleReportBreakdown} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-gray-700 mb-1">Breakdown Type</label>
                <select
                  value={breakdownForm.breakdown_type}
                  onChange={e => setBreakdownForm({ ...breakdownForm, breakdown_type: e.target.value })}
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900"
                >
                  <option value="MECHANICAL">MECHANICAL</option>
                  <option value="ELECTRICAL">ELECTRICAL</option>
                  <option value="CHEMICAL_SPILL">CHEMICAL SPILL</option>
                  <option value="POWER_FAILURE">POWER FAILURE</option>
                  <option value="HYDRAULIC_LEAK">HYDRAULIC LEAK</option>
                  <option value="OTHER">OTHER</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-gray-700 mb-1">Description / Issue Symptoms</label>
                <textarea
                  rows={3}
                  value={breakdownForm.description}
                  onChange={e => setBreakdownForm({ ...breakdownForm, description: e.target.value })}
                  placeholder="Describe abnormal sound, temperature spike, sensor fault, or mechanical jam..."
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsBreakdownModalOpen(false)}
                  className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 text-sm font-medium"
                >
                  {submitting ? 'Reporting...' : 'Confirm Breakdown'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Process Details Modal */}
      {selectedProcessStep && (
        <ProcessDetailsModal
          step={selectedProcessStep}
          onClose={() => setSelectedProcessStep(null)}
        />
      )}
    </div>
  );
}
