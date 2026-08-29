/* eslint-disable */
'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth/AuthContext';
import { planningSocket } from '@/lib/websocket/planning-socket';
import {
  Play,
  Check,
  AlertTriangle,
  X,
  Wrench,
  Clock,
  ShieldAlert,
  Filter,
  AlertCircle,
  Eye,
  Layers,
  Cpu,
  FileText,
  FlaskConical,
  Search,
} from 'lucide-react';

export default function PlanningKanbanPage() {
  const { user } = useAuth();
  const [board, setBoard] = useState<{ pendingQueue: any[]; machines: any[]; processes: any[] }>({
    pendingQueue: [],
    machines: [],
    processes: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Filters & Search
  const [selectedProcessFilter, setSelectedProcessFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selected Step for Detail Modal (Process Details Popup)
  const [selectedDetailStep, setSelectedDetailStep] = useState<any | null>(null);

  // Active dragging step
  const [draggingStep, setDraggingStep] = useState<any | null>(null);

  // Technical parameter catalog
  const [paramCatalog, setParamCatalog] = useState<Record<string, { name: string; unit: string }>>({
    TEMP_TARGET: { name: 'Target Temperature', unit: '°C' },
    RAMP_RATE: { name: 'Ramp Rate', unit: '°C/min' },
    DWELL_TIME: { name: 'Dwell Time', unit: 'min' },
    MACHINE_SPEED: { name: 'Machine Speed', unit: 'm/min' },
    PRESSURE: { name: 'Operating Pressure', unit: 'bar' },
    LIQUOR_RATIO: { name: 'Liquor Ratio', unit: 'g/ml' },
  });

  // Finish Execution Modal
  const [finishModal, setFinishModal] = useState<{
    isOpen: boolean;
    execution: any;
    program: any;
    process: any;
    machine: any;
  } | null>(null);

  const [finishForm, setFinishForm] = useState({
    input_meters: '',
    output_meters: '',
    actual_temperature: '',
    actual_speed: '',
    notes: '',
  });

  // Machine Issue / Breakdown Modal
  const [issueModal, setIssueModal] = useState<{
    isOpen: boolean;
    machine: any;
    execution: any;
    program: any;
    process: any;
    step: any;
  } | null>(null);

  const [issueForm, setIssueForm] = useState({
    breakdown_type: 'MECHANICAL',
    description: '',
  });

  const canOperate = user && ['MILL_MASTER', 'MACHINE_OPERATOR'].includes(user.role);
  const canPlan = user && ['MILL_MASTER', 'PRODUCTION_PLANNER'].includes(user.role);

  const fetchKanbanState = async () => {
    try {
      const [kanbanRes, catalogRes] = await Promise.allSettled([
        api.get('/planning/kanban'),
        api.get('/processes/parameter-catalog'),
      ]);

      if (kanbanRes.status === 'fulfilled') {
        setBoard(kanbanRes.value.data);
      }
      if (catalogRes.status === 'fulfilled' && catalogRes.value.data?.catalog) {
        const cat: Record<string, { name: string; unit: string }> = { ...paramCatalog };
        for (const item of catalogRes.value.data.catalog) {
          cat[item.id] = { name: item.name, unit: item.unit || '' };
        }
        setParamCatalog(cat);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchKanbanState();

    planningSocket.connect();

    planningSocket.on('reconnect', () => {
      fetchKanbanState();
    });

    planningSocket.on('PROGRAM_CREATED', fetchKanbanState);
    planningSocket.on('MACHINE_ALLOCATED', fetchKanbanState);
    planningSocket.on('MACHINE_DEALLOCATED', fetchKanbanState);
    planningSocket.on('PROCESS_STARTED', fetchKanbanState);
    planningSocket.on('PROCESS_COMPLETED', fetchKanbanState);
    planningSocket.on('BREAKDOWN_REPORTED', fetchKanbanState);
    planningSocket.on('PROGRAM_REROUTED', fetchKanbanState);
    planningSocket.on('MACHINE_RESOLVED', fetchKanbanState);
    planningSocket.on('QC_PASS_RECORDED', fetchKanbanState);
    planningSocket.on('QC_RELEASED', fetchKanbanState);
    planningSocket.on('REWORK_APPROVED', fetchKanbanState);

    return () => {
      planningSocket.off('reconnect');
      planningSocket.off('PROGRAM_CREATED');
      planningSocket.off('MACHINE_ALLOCATED');
      planningSocket.off('MACHINE_DEALLOCATED');
      planningSocket.off('PROCESS_STARTED');
      planningSocket.off('PROCESS_COMPLETED');
      planningSocket.off('BREAKDOWN_REPORTED');
      planningSocket.off('PROGRAM_REROUTED');
      planningSocket.off('MACHINE_RESOLVED');
      planningSocket.off('QC_PASS_RECORDED');
      planningSocket.off('QC_RELEASED');
      planningSocket.off('REWORK_APPROVED');
      planningSocket.disconnect();
    };
  }, []);

  const showNotification = (msg: string, isError = false) => {
    if (isError) {
      setError(msg);
      setTimeout(() => setError(''), 4000);
    } else {
      setSuccessMsg(msg);
      setTimeout(() => setSuccessMsg(''), 4000);
    }
  };

  // Drag & Drop
  const handleDragStart = (e: React.DragEvent, item: any) => {
    setDraggingStep(item);
    e.dataTransfer.setData('stepId', item.step.id);
    e.dataTransfer.setData('requiredClass', item.step.required_machine_class || item.process?.required_machine_class);
  };

  const handleDragEnd = () => {
    setDraggingStep(null);
  };

  const handleDragOver = (e: React.DragEvent, isAvailable: boolean, isClassCompatible: boolean) => {
    if (!isAvailable || !isClassCompatible) return;
    e.preventDefault();
  };

  const handleDrop = async (e: React.DragEvent, machine: any) => {
    e.preventDefault();
    const stepId = e.dataTransfer.getData('stepId');
    const requiredClass = e.dataTransfer.getData('requiredClass');
    setDraggingStep(null);

    if (!stepId) return;

    if (requiredClass && machine.machine_class !== requiredClass) {
      showNotification(
        `Cannot allocate: Machine class ${machine.machine_class} does not match required ${requiredClass}`,
        true
      );
      return;
    }

    if (!machine.is_operational || machine.status !== 'IDLE') {
      showNotification(`Cannot allocate to ${machine.machine_name} (${machine.status})`, true);
      return;
    }

    try {
      setActionLoading(true);
      await api.post('/planning/allocate', { program_step_id: stepId, machine_id: machine.id });
      showNotification(`Allocated to ${machine.machine_name} successfully!`);
      await fetchKanbanState();
    } catch (err: any) {
      showNotification(err.response?.data?.message || 'Failed to allocate machine', true);
      await fetchKanbanState();
    } finally {
      setActionLoading(false);
    }
  };

  // Deallocate
  const handleDeallocate = async (executionId: string) => {
    if (!confirm('Are you sure you want to deallocate this program from the machine?')) return;
    try {
      setActionLoading(true);
      await api.post('/planning/deallocate', { execution_id: executionId });
      showNotification('Program deallocated and returned to pending queue.');
      await fetchKanbanState();
    } catch (err: any) {
      showNotification(err.response?.data?.message || 'Failed to deallocate', true);
      await fetchKanbanState();
    } finally {
      setActionLoading(false);
    }
  };

  // Start Task
  const handleStartTask = async (executionId: string, machineName: string) => {
    try {
      setActionLoading(true);
      await api.post(`/executions/${executionId}/start`);
      showNotification(`Task started on ${machineName}!`);
      await fetchKanbanState();
    } catch (err: any) {
      showNotification(err.response?.data?.message || 'Failed to start task', true);
      await fetchKanbanState();
    } finally {
      setActionLoading(false);
    }
  };

  // Resume Task
  const handleResumeTask = async (executionId: string, machineName: string) => {
    try {
      setActionLoading(true);
      await api.post(`/executions/${executionId}/resume`);
      showNotification(`Task resumed on ${machineName}!`);
      await fetchKanbanState();
    } catch (err: any) {
      showNotification(err.response?.data?.message || 'Failed to resume task', true);
      await fetchKanbanState();
    } finally {
      setActionLoading(false);
    }
  };

  // Open Finish Modal
  const openFinishModal = (machine: any, activeExec: any) => {
    const assignedMeters = activeExec.program?.assigned_shade_meters || '0';
    setFinishForm({
      input_meters: assignedMeters.toString(),
      output_meters: assignedMeters.toString(),
      actual_temperature: '',
      actual_speed: '',
      notes: '',
    });
    setFinishModal({
      isOpen: true,
      execution: activeExec.execution,
      program: activeExec.program,
      process: activeExec.process,
      machine: machine,
    });
  };

  // Submit Finish Task
  const handleFinishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!finishModal) return;

    const inputMeters = parseFloat(finishForm.input_meters);
    const outputMeters = parseFloat(finishForm.output_meters);

    if (isNaN(inputMeters) || inputMeters <= 0) {
      showNotification('Input meters must be greater than 0', true);
      return;
    }
    if (isNaN(outputMeters) || outputMeters <= 0) {
      showNotification('Output meters must be greater than 0', true);
      return;
    }
    if (outputMeters > inputMeters) {
      showNotification('Output meters cannot exceed input meters', true);
      return;
    }

    try {
      setActionLoading(true);
      const payload: any = {
        input_meters: inputMeters,
        output_meters: outputMeters,
        notes: finishForm.notes || undefined,
      };
      if (finishForm.actual_temperature.trim()) {
        payload.actual_temperature = parseFloat(finishForm.actual_temperature);
      }
      if (finishForm.actual_speed.trim()) {
        payload.actual_speed = parseFloat(finishForm.actual_speed);
      }

      await api.post(`/executions/${finishModal.execution.id}/complete`, payload);
      showNotification(`Task completed! Program ${finishModal.program.program_id} advanced.`);
      setFinishModal(null);
      await fetchKanbanState();
    } catch (err: any) {
      showNotification(err.response?.data?.message || 'Failed to complete task', true);
    } finally {
      setActionLoading(false);
    }
  };

  // Open Issue Modal
  const openIssueModal = (machine: any, activeExec: any) => {
    setIssueForm({
      breakdown_type: 'MECHANICAL',
      description: '',
    });
    setIssueModal({
      isOpen: true,
      machine: machine,
      execution: activeExec.execution,
      program: activeExec.program,
      process: activeExec.process,
      step: activeExec.step,
    });
  };

  // Submit Issue (Machine Breakdown)
  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueModal) return;

    try {
      setActionLoading(true);
      await api.post('/breakdowns', {
        machine_id: issueModal.machine.id,
        program_step_id: issueModal.step.id,
        breakdown_type: issueForm.breakdown_type,
        description: issueForm.description,
      });
      showNotification(`Breakdown reported for ${issueModal.machine.machine_name}. Status changed to MAINTENANCE.`);
      setIssueModal(null);
      await fetchKanbanState();
    } catch (err: any) {
      showNotification(err.response?.data?.message || 'Failed to report breakdown', true);
    } finally {
      setActionLoading(false);
    }
  };

  // Build Process Groups: PROCESS STEP -> SUPPORTED MACHINES
  const processGroups = useMemo(() => {
    const processMap = new Map<string, any>();

    // 1. Seed from board.processes
    if (board.processes && Array.isArray(board.processes)) {
      for (const p of board.processes) {
        processMap.set(p.id, {
          id: p.id,
          process_name: p.process_name,
          process_code: p.process_code,
          required_machine_class: p.required_machine_class,
          applicable_parameters: p.applicable_parameters,
          visual_icon: p.visual_icon,
        });
      }
    }

    // 2. Add any processes referenced in pendingQueue
    for (const item of board.pendingQueue) {
      if (item.process && !processMap.has(item.process.id)) {
        processMap.set(item.process.id, item.process);
      }
    }

    // 3. Add any processes referenced in active executions
    for (const m of board.machines) {
      if (m.activeExecution?.process && !processMap.has(m.activeExecution.process.id)) {
        processMap.set(m.activeExecution.process.id, m.activeExecution.process);
      }
    }

    // If no processes found yet, gather from machines
    if (processMap.size === 0) {
      for (const m of board.machines) {
        const pId = `proc-${m.machine.machine_class}`;
        if (!processMap.has(pId)) {
          processMap.set(pId, {
            id: pId,
            process_name: m.machine.machine_class.replace(/_/g, ' '),
            required_machine_class: m.machine.machine_class,
          });
        }
      }
    }

    const groups: {
      process: any;
      pendingJobs: any[];
      compatibleMachines: any[];
    }[] = [];

    const allProcessesList: any[] = Array.from(processMap.values());
    for (const process of allProcessesList) {
      // Pending jobs for this process
      let pendingJobs = board.pendingQueue.filter(
        (p) => p.step.process_id === process.id || p.process?.id === process.id
      );

      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        pendingJobs = pendingJobs.filter(
          (j) =>
            j.program?.program_id?.toLowerCase().includes(q) ||
            j.customer?.company_name?.toLowerCase().includes(q) ||
            j.weaver?.weaver_name?.toLowerCase().includes(q) ||
            j.quality?.quality_name?.toLowerCase().includes(q) ||
            j.shadeSplit?.shade_code?.toLowerCase().includes(q) ||
            j.color?.color_name?.toLowerCase().includes(q) ||
            j.recipe?.recipe_id?.toLowerCase().includes(q)
        );
      }

      // Compatible machines for this process (only machines whose machine_class matches required_machine_class)
      const compatibleMachines = board.machines.filter(
        (m) => m.machine.machine_class === process.required_machine_class
      );

      // Only include process group if matching filter
      if (selectedProcessFilter !== 'ALL' && process.id !== selectedProcessFilter) {
        continue;
      }

      groups.push({
        process,
        pendingJobs,
        compatibleMachines,
      });
    }

    // Sort: groups with pending jobs or active running machines first
    groups.sort((a, b) => {
      const aScore = a.pendingJobs.length * 10 + a.compatibleMachines.filter((m) => m.machine.status === 'RUNNING').length;
      const bScore = b.pendingJobs.length * 10 + b.compatibleMachines.filter((m) => m.machine.status === 'RUNNING').length;
      return bScore - aScore;
    });

    return groups;
  }, [board, selectedProcessFilter, searchQuery]);

  return (
    <div className="p-4 sm:p-6 min-h-screen flex flex-col space-y-5 bg-slate-50/50">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Planning &amp; Operations Kanban</h1>
            <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-xs font-bold rounded-full">
              Process-Centric
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Workstation control center organized by <strong>Process Step → Compatible Workstations</strong>
          </p>
        </div>

        {/* Global Notifications */}
        <div className="flex items-center gap-3">
          {error && (
            <div className="bg-red-600 text-white px-3.5 py-1.5 rounded-lg shadow text-xs sm:text-sm font-medium flex items-center gap-2 animate-bounce">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          )}
          {successMsg && (
            <div className="bg-emerald-600 text-white px-3.5 py-1.5 rounded-lg shadow text-xs sm:text-sm font-medium flex items-center gap-2">
              <Check className="w-4 h-4" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>
      </div>

      {/* Control / Filter Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-slate-500" />
          <span className="text-xs font-semibold text-slate-700">Filter by Process:</span>
          <select
            value={selectedProcessFilter}
            onChange={(e) => setSelectedProcessFilter(e.target.value)}
            className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 bg-white font-medium focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="ALL">All Processes ({board.processes?.length || processGroups.length})</option>
            {board.processes?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.process_name} ({p.required_machine_class})
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            placeholder="Search Program ID, Customer, Shade..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
      </div>

      {/* Main Process Groups Container */}
      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2].map((i) => (
            <div key={i} className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs space-y-4">
              <div className="h-6 bg-slate-200 rounded w-1/4"></div>
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
                <div className="h-36 bg-slate-100 rounded-lg"></div>
                <div className="h-36 bg-slate-100 rounded-lg"></div>
                <div className="h-36 bg-slate-100 rounded-lg"></div>
                <div className="h-36 bg-slate-100 rounded-lg"></div>
              </div>
            </div>
          ))}
        </div>
      ) : processGroups.length === 0 ? (
        <div className="bg-white rounded-xl p-12 text-center border border-slate-200 text-slate-400">
          <Layers className="w-12 h-12 mx-auto mb-2 text-slate-300" />
          <p className="font-semibold text-slate-600">No active process groups found</p>
          <p className="text-xs text-slate-400 mt-1">Configure processes and machines in Masters to start planning.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {processGroups.map((group) => {
            const { process, pendingJobs, compatibleMachines } = group;
            const idleCount = compatibleMachines.filter(
              (m) => m.machine.status === 'IDLE' && m.machine.is_operational !== false
            ).length;
            const runningCount = compatibleMachines.filter((m) => m.machine.status === 'RUNNING').length;
            const maintenanceCount = compatibleMachines.filter(
              (m) => m.machine.status === 'MAINTENANCE' || m.machine.status === 'DOWN'
            ).length;

            return (
              <div
                key={process.id}
                className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden transition"
              >
                {/* Process Group Header */}
                <div className="p-4 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-600/80 flex items-center justify-center font-bold text-sm text-white shadow-2xs">
                      {process.process_name?.charAt(0) || 'P'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-bold text-base text-white tracking-wide">{process.process_name}</h2>
                        {process.process_code && (
                          <span className="text-[10px] font-mono bg-slate-700 text-slate-300 px-1.5 py-0.5 rounded">
                            {process.process_code}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-300 flex items-center gap-2 mt-0.5">
                        <span>
                          Required Machine Class:{' '}
                          <strong className="font-mono text-blue-300 font-bold">
                            {process.required_machine_class}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Summary Badges */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-xs px-2.5 py-1 rounded-md font-semibold flex items-center gap-1 ${
                        pendingJobs.length > 0
                          ? 'bg-amber-400 text-amber-950 font-bold'
                          : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      <span>Pending Jobs:</span>
                      <strong>{pendingJobs.length}</strong>
                    </span>

                    <span className="text-xs px-2.5 py-1 rounded-md font-semibold bg-slate-700 text-slate-300 flex items-center gap-1.5">
                      <span>Workstations: {compatibleMachines.length}</span>
                      <span className="text-[11px] text-emerald-400">({idleCount} IDLE)</span>
                      {runningCount > 0 && (
                        <span className="text-[11px] text-blue-400 font-bold">({runningCount} RUNNING)</span>
                      )}
                      {maintenanceCount > 0 && (
                        <span className="text-[11px] text-red-400 font-bold">({maintenanceCount} DOWN)</span>
                      )}
                    </span>
                  </div>
                </div>

                {/* Process Group Body: 2-Column Responsive Layout */}
                <div className="p-4 sm:p-5 flex flex-col lg:flex-row gap-5 bg-slate-50/40">
                  {/* Left Column: Pending Jobs Queue for this Process */}
                  <div className="w-full lg:w-96 shrink-0 flex flex-col space-y-3">
                    <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-600" />
                        Pending Queue ({pendingJobs.length})
                      </span>
                      <span className="text-[10px] text-slate-400">Drag to allocate</span>
                    </div>

                    {pendingJobs.length === 0 ? (
                      <div className="p-6 rounded-lg border-2 border-dashed border-slate-200 bg-white text-center text-xs text-slate-400">
                        No pending jobs for {process.process_name}
                      </div>
                    ) : (
                      <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                        {pendingJobs.map((item) => {
                          const isRecipeBlocked =
                            item.program.status === 'PENDING_RECIPE_APPROVAL' ||
                            item.program.status === 'BLOCKED' ||
                            item.step.status === 'PENDING_RECIPE_APPROVAL';

                          return (
                            <div
                              key={item.step.id}
                              draggable={!isRecipeBlocked}
                              onDragStart={(e) => !isRecipeBlocked && handleDragStart(e, item)}
                              onDragEnd={handleDragEnd}
                              className={`border rounded-lg p-3 space-y-2 select-none transition bg-white shadow-2xs ${
                                isRecipeBlocked
                                  ? 'border-amber-300 bg-amber-50/60 opacity-90 cursor-not-allowed'
                                  : 'border-slate-200 hover:border-blue-400 hover:shadow-sm cursor-grab active:cursor-grabbing'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-xs text-slate-900">{item.program.program_id}</span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-amber-100 text-amber-800">
                                  Priority: {item.program.priority ?? 0}
                                </span>
                              </div>

                              <div className="space-y-0.5 text-[11px] text-slate-600">
                                <div>
                                  <span className="font-semibold text-slate-700">Customer:</span>{' '}
                                  {item.customer?.company_name || 'N/A'}
                                </div>
                                <div>
                                  <span className="font-semibold text-slate-700">Fabric Quality:</span>{' '}
                                  {item.quality?.quality_name || item.lot?.quality_name || 'N/A'}
                                </div>
                                <div>
                                  <span className="font-semibold text-slate-700">Shade:</span>{' '}
                                  {item.shadeSplit?.shade_code || item.color?.color_name || 'N/A'}
                                </div>
                                <div>
                                  <span className="font-semibold text-slate-700">Recipe:</span>{' '}
                                  <span className="font-mono text-purple-700 font-medium">
                                    {item.recipe?.recipe_id || 'N/A'}
                                  </span>
                                </div>
                              </div>

                              {isRecipeBlocked && (
                                <div className="text-[10px] font-semibold text-amber-900 bg-amber-100/90 px-2 py-1 rounded border border-amber-200 flex items-center gap-1">
                                  <span>⏳</span>
                                  <span>Recipe Pending Mill Master Approval</span>
                                </div>
                              )}

                              <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                                <span className="text-xs font-bold text-blue-700 font-mono">
                                  {item.program.assigned_shade_meters} m
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setSelectedDetailStep(item)}
                                  className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 hover:underline p-0.5"
                                  title="View process parameters and chemicals"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Process Details</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Right Column: Supported Workstations for this Process */}
                  <div className="flex-1 flex flex-col space-y-3">
                    <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <Cpu className="w-3.5 h-3.5 text-blue-600" />
                        Supported Workstations ({compatibleMachines.length})
                      </span>
                      <span className="text-[10px] text-slate-400">Class: {process.required_machine_class}</span>
                    </div>

                    {compatibleMachines.length === 0 ? (
                      <div className="p-6 rounded-lg border-2 border-dashed border-slate-200 bg-white text-center text-xs text-slate-400">
                        No machines currently configured with machine class{' '}
                        <strong className="text-slate-600 font-mono">{process.required_machine_class}</strong>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                        {compatibleMachines.map((m) => {
                          const isOperational = m.machine.is_operational !== false;
                          const isIdle = m.machine.status === 'IDLE';
                          const isRunning = m.machine.status === 'RUNNING';
                          const isBreakdown =
                            m.machine.status === 'MAINTENANCE' || m.machine.status === 'DOWN';
                          const isInactive = m.machine.status === 'INACTIVE';

                          const isAvailableForScheduling = isOperational && isIdle && !m.activeExecution;
                          const isExecutionPaused = m.activeExecution?.execution?.status === 'PAUSED';
                          const isBreakdownActive =
                            isExecutionPaused &&
                            (m.activeExecution?.breakdown?.status === 'OPEN' ||
                              m.machine.status === 'MAINTENANCE' ||
                              m.machine.status === 'DOWN');
                          const isBreakdownResolved =
                            isExecutionPaused &&
                            (m.activeExecution?.breakdown?.status === 'RESOLVED' ||
                              (m.machine.status === 'IDLE' &&
                                (!m.activeExecution?.breakdown ||
                                  m.activeExecution?.breakdown?.status !== 'OPEN')));

                          return (
                            <div
                              key={m.machine.id}
                              onDragOver={(e) => handleDragOver(e, isAvailableForScheduling, true)}
                              onDrop={(e) => handleDrop(e, m.machine)}
                              className={`bg-white rounded-lg shadow-2xs flex flex-col border transition ${
                                !isOperational || isBreakdown
                                  ? 'border-red-300'
                                  : isRunning
                                  ? 'border-blue-400 ring-1 ring-blue-200'
                                  : 'border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              {/* Machine Header */}
                              <div
                                className={`p-3 border-b rounded-t-lg flex items-center justify-between ${
                                  !isOperational || isBreakdown
                                    ? 'bg-red-700 text-white'
                                    : isRunning
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-slate-50 text-slate-800'
                                }`}
                              >
                                <div>
                                  <h3 className="font-bold text-xs">{m.machine.machine_name}</h3>
                                  <div
                                    className={`text-[10px] font-mono ${
                                      isRunning || isBreakdown || !isOperational
                                        ? 'text-white/80'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {m.machine.machine_code || m.machine.machine_class}
                                  </div>
                                </div>

                                <div>
                                  {!isOperational ? (
                                    <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 bg-red-800 text-white rounded">
                                      NON-OPERATIONAL
                                    </span>
                                  ) : isRunning ? (
                                    <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 bg-blue-100 text-blue-900 rounded flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-ping"></span>
                                      RUNNING
                                    </span>
                                  ) : isBreakdown ? (
                                    <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 bg-red-900 text-red-100 rounded flex items-center gap-1">
                                      <AlertTriangle className="w-3 h-3 text-red-300" />
                                      MAINTENANCE
                                    </span>
                                  ) : isInactive ? (
                                    <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 bg-slate-300 text-slate-700 rounded">
                                      INACTIVE
                                    </span>
                                  ) : (
                                    <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded">
                                      IDLE
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Machine Body */}
                              <div className="p-3 flex-1 flex flex-col justify-between text-xs">
                                {m.activeExecution ? (
                                  <div
                                    className={`rounded-lg p-3 space-y-2.5 relative border ${
                                      m.activeExecution.execution.status === 'IN_PROGRESS'
                                        ? 'bg-blue-50/60 border-blue-200'
                                        : isBreakdownActive
                                        ? 'bg-amber-50 border-amber-300'
                                        : isExecutionPaused
                                        ? 'bg-slate-50 border-slate-300'
                                        : 'bg-emerald-50/60 border-emerald-200'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="text-xs font-bold text-slate-900">
                                        {m.activeExecution.program?.program_id}
                                      </span>
                                      <span
                                        className={`text-[9px] uppercase font-bold px-1.5 py-0.5 rounded ${
                                          m.activeExecution.execution.status === 'IN_PROGRESS'
                                            ? 'bg-blue-200 text-blue-900'
                                            : isBreakdownActive
                                            ? 'bg-amber-200 text-amber-900'
                                            : isExecutionPaused
                                            ? 'bg-slate-200 text-slate-800'
                                            : 'bg-emerald-200 text-emerald-800'
                                        }`}
                                      >
                                        {m.activeExecution.execution.status}
                                      </span>
                                    </div>

                                    <div className="space-y-0.5 text-[11px] text-slate-600">
                                      <div>
                                        <span className="font-semibold text-slate-700">Customer:</span>{' '}
                                        {m.activeExecution.customer?.company_name || 'N/A'}
                                      </div>
                                      <div>
                                        <span className="font-semibold text-slate-700">Shade:</span>{' '}
                                        {m.activeExecution.shadeSplit?.shade_code ||
                                          m.activeExecution.color?.color_name ||
                                          'N/A'}
                                      </div>
                                      <div>
                                        <span className="font-semibold text-slate-700">Quantity:</span>{' '}
                                        <strong className="font-mono text-blue-700">
                                          {m.activeExecution.program?.assigned_shade_meters} m
                                        </strong>
                                      </div>
                                      {m.activeExecution.execution.started_at && (
                                        <div className="flex items-center gap-1 text-slate-500 text-[10px]">
                                          <Clock className="w-3 h-3" />
                                          <span>
                                            Started:{' '}
                                            {new Date(
                                              m.activeExecution.execution.started_at
                                            ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                          </span>
                                        </div>
                                      )}
                                    </div>

                                    {/* Breakdown Warnings */}
                                    {isBreakdownActive && (
                                      <div className="bg-amber-100 border border-amber-300 p-1.5 rounded text-[10px] text-amber-900 font-semibold flex items-center gap-1">
                                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                        <span>Breakdown — Execution PAUSED</span>
                                      </div>
                                    )}

                                    <div className="pt-1 flex items-center justify-between">
                                      <button
                                        type="button"
                                        onClick={() => setSelectedDetailStep(m.activeExecution)}
                                        className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 hover:underline"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>Process Details</span>
                                      </button>
                                    </div>

                                    {/* Operational Action Controls */}
                                    <div className="pt-2 border-t border-slate-200 space-y-1.5">
                                      {/* ALLOCATED State */}
                                      {m.activeExecution.execution.status === 'ALLOCATED' && (
                                        <div className="space-y-1.5">
                                          <div className="flex items-center gap-1.5">
                                            {canOperate && (
                                              <button
                                                onClick={() =>
                                                  handleStartTask(
                                                    m.activeExecution.execution.id,
                                                    m.machine.machine_name
                                                  )
                                                }
                                                disabled={actionLoading}
                                                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-1 px-2 rounded text-xs flex items-center justify-center gap-1 shadow-xs transition disabled:opacity-50"
                                              >
                                                <Play className="w-3 h-3 fill-current" />
                                                <span>START TASK</span>
                                              </button>
                                            )}
                                            {canPlan && (
                                              <button
                                                onClick={() =>
                                                  handleDeallocate(m.activeExecution.execution.id)
                                                }
                                                disabled={actionLoading}
                                                className="text-[11px] bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 font-semibold px-2 py-1 rounded transition disabled:opacity-50"
                                              >
                                                Deallocate
                                              </button>
                                            )}
                                          </div>
                                          {canOperate && (
                                            <button
                                              onClick={() => openIssueModal(m.machine, m.activeExecution)}
                                              disabled={actionLoading}
                                              className="w-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-semibold py-1 px-2 rounded text-[10px] flex items-center justify-center gap-1 transition"
                                            >
                                              <Wrench className="w-3 h-3 text-amber-600" />
                                              <span>RAISE ISSUE</span>
                                            </button>
                                          )}
                                        </div>
                                      )}

                                      {/* IN_PROGRESS State */}
                                      {m.activeExecution.execution.status === 'IN_PROGRESS' && (
                                        <div className="space-y-1.5">
                                          {canOperate && (
                                            <button
                                              onClick={() => openFinishModal(m.machine, m.activeExecution)}
                                              disabled={actionLoading}
                                              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1.5 px-2 rounded text-xs flex items-center justify-center gap-1 shadow-xs transition disabled:opacity-50"
                                            >
                                              <Check className="w-3.5 h-3.5" />
                                              <span>FINISH TASK</span>
                                            </button>
                                          )}
                                          {canOperate && (
                                            <button
                                              onClick={() => openIssueModal(m.machine, m.activeExecution)}
                                              disabled={actionLoading}
                                              className="w-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-semibold py-1 px-2 rounded text-[10px] flex items-center justify-center gap-1 transition"
                                            >
                                              <Wrench className="w-3 h-3 text-amber-600" />
                                              <span>RAISE ISSUE</span>
                                            </button>
                                          )}
                                        </div>
                                      )}

                                      {/* PAUSED Breakdown State */}
                                      {isBreakdownActive && (
                                        <Link
                                          href="/breakdowns"
                                          className="w-full bg-amber-600 hover:bg-amber-700 text-white font-bold py-1 px-2 rounded text-[11px] flex items-center justify-center gap-1 shadow-xs transition text-center"
                                        >
                                          <span>Resolve in Breakdowns →</span>
                                        </Link>
                                      )}

                                      {/* PAUSED Resume State */}
                                      {isExecutionPaused && !isBreakdownActive && (
                                        <div className="space-y-1">
                                          {canOperate && (
                                            <button
                                              onClick={() =>
                                                handleResumeTask(
                                                  m.activeExecution.execution.id,
                                                  m.machine.machine_name
                                                )
                                              }
                                              disabled={actionLoading}
                                              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-1 px-2 rounded text-xs flex items-center justify-center gap-1 shadow-xs transition disabled:opacity-50"
                                            >
                                              <Play className="w-3 h-3 fill-current" />
                                              <span>Resume Execution</span>
                                            </button>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ) : !isOperational || isBreakdown || isInactive ? (
                                  <div className="h-full min-h-[110px] flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-lg text-slate-400 text-xs text-center p-3 bg-slate-50 space-y-1">
                                    <ShieldAlert className="w-4 h-4 text-slate-400" />
                                    <span className="font-semibold text-slate-600 text-[11px]">Unavailable</span>
                                    <span className="text-[10px] text-slate-400 uppercase">
                                      Status: {m.machine.status}
                                    </span>
                                  </div>
                                ) : (
                                  <div
                                    className={`h-full min-h-[110px] flex flex-col items-center justify-center border-2 border-dashed rounded-lg text-xs text-center p-3 transition ${
                                      draggingStep
                                        ? 'border-emerald-400 bg-emerald-50/50 text-emerald-700 font-medium scale-[1.01]'
                                        : 'border-slate-300 text-slate-400 hover:border-blue-400 hover:text-blue-600'
                                    }`}
                                  >
                                    <span className="font-semibold text-[11px]">
                                      {draggingStep ? '✓ DROP HERE TO ALLOCATE' : 'READY / IDLE'}
                                    </span>
                                    <span className="text-[10px] mt-0.5 text-slate-500">
                                      Drag pending {process.process_name} job here
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* PROCESS DETAILS POPUP / MODAL (Sections 8-11) */}
      {/* ========================================================================= */}
      {selectedDetailStep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-slate-200 animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-start justify-between bg-slate-50/90 rounded-t-xl">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 uppercase tracking-wide">
                    {selectedDetailStep.process?.process_name || 'Process'}
                  </span>
                  <span className="text-xs font-semibold text-slate-600">
                    Step #{selectedDetailStep.step?.sequence_no || 1}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                      selectedDetailStep.step?.status === 'PENDING_RECIPE_APPROVAL'
                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                        : selectedDetailStep.step?.status === 'IN_PROGRESS' ||
                          selectedDetailStep.execution?.status === 'IN_PROGRESS'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {selectedDetailStep.execution?.status || selectedDetailStep.step?.status || 'PENDING'}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <span>Program: {selectedDetailStep.program?.program_id}</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Required Machine Class:{' '}
                  <strong className="text-blue-700 font-mono">
                    {selectedDetailStep.step?.required_machine_class ||
                      selectedDetailStep.process?.required_machine_class}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetailStep(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-5 text-xs text-slate-700">
              {/* Section 1: Program & Production Context */}
              <div className="rounded-lg border border-slate-200 p-3.5 bg-slate-50/60 space-y-2.5">
                <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-blue-600" />
                  Program Specifications
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold uppercase">Customer</span>
                    <span className="font-medium text-slate-900">
                      {selectedDetailStep.customer?.company_name || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold uppercase">Weaver</span>
                    <span className="font-medium text-slate-900">
                      {selectedDetailStep.weaver?.weaver_name || selectedDetailStep.lot?.weaver_name || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold uppercase">Fabric Quality</span>
                    <span className="font-medium text-slate-900">
                      {selectedDetailStep.quality?.quality_name || selectedDetailStep.lot?.quality_name || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold uppercase">Shade / Color</span>
                    <span className="font-medium text-slate-900">
                      {selectedDetailStep.shadeSplit?.shade_code || selectedDetailStep.color?.color_name || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold uppercase">Assigned Quantity</span>
                    <span className="font-bold text-blue-700 font-mono text-sm">
                      {selectedDetailStep.program?.assigned_shade_meters} m
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold uppercase">Recipe ID</span>
                    <span className="font-medium text-purple-800 font-mono">
                      {selectedDetailStep.recipe?.recipe_id || 'N/A'}
                      {selectedDetailStep.recipe?.status ? ` (${selectedDetailStep.recipe.status})` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold uppercase">Target Due Date</span>
                    <span className="font-medium text-slate-900">
                      {selectedDetailStep.program?.expected_completion_date
                        ? new Date(selectedDetailStep.program.expected_completion_date).toLocaleDateString()
                        : 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold uppercase">Priority</span>
                    <span className="font-semibold text-amber-800">
                      Priority: {selectedDetailStep.program?.priority ?? 0}
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 2: Technical Parameters */}
              <div className="rounded-lg border border-slate-200 p-3.5 bg-white space-y-3 shadow-2xs">
                <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-indigo-600" />
                  Configured Technical Parameters
                </h3>
                {(() => {
                  const recipeStep = selectedDetailStep.recipeStep;
                  const params: { label: string; value: any; unit?: string }[] = [];

                  if (recipeStep?.temperature_target || selectedDetailStep.step?.temperature_target) {
                    params.push({
                      label: 'Target Temperature',
                      value: recipeStep?.temperature_target || selectedDetailStep.step?.temperature_target,
                      unit: '°C',
                    });
                  }
                  if (recipeStep?.ramp_rate || selectedDetailStep.step?.ramp_rate) {
                    params.push({
                      label: 'Ramp Rate',
                      value: recipeStep?.ramp_rate || selectedDetailStep.step?.ramp_rate,
                      unit: '°C/min',
                    });
                  }
                  if (recipeStep?.dwell_time || selectedDetailStep.step?.dwell_time) {
                    params.push({
                      label: 'Dwell Time',
                      value: recipeStep?.dwell_time || selectedDetailStep.step?.dwell_time,
                      unit: 'min',
                    });
                  }

                  // Custom step parameters if present
                  const customParams = selectedDetailStep.step?.parameters || recipeStep?.parameters;
                  if (customParams && typeof customParams === 'object') {
                    for (const [k, v] of Object.entries(customParams)) {
                      if (
                        v !== undefined &&
                        v !== null &&
                        v !== '' &&
                        !['TEMP_TARGET', 'RAMP_RATE', 'DWELL_TIME'].includes(k)
                      ) {
                        const def = paramCatalog[k] || { name: k.replace(/_/g, ' '), unit: '' };
                        params.push({
                          label: def.name,
                          value: v,
                          unit: def.unit,
                        });
                      }
                    }
                  }

                  if (params.length === 0) {
                    return (
                      <div className="text-slate-400 italic py-2">
                        No specific technical parameters configured for this process step.
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {params.map((p, pIdx) => (
                        <div
                          key={pIdx}
                          className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200"
                        >
                          <span className="font-semibold text-slate-700">{p.label}:</span>
                          <span className="font-bold text-slate-900 font-mono text-xs">
                            {p.value} {p.unit || ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* Section 3: Chemicals & Auxiliaries */}
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/25 p-3.5 space-y-3">
                <h3 className="font-bold text-emerald-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5 text-emerald-600" />
                  Configured Chemicals &amp; Auxiliaries
                </h3>
                {(() => {
                  const chemicalsList = selectedDetailStep.recipeStep?.chemicals || [];
                  if (!chemicalsList || chemicalsList.length === 0) {
                    return (
                      <div className="text-slate-500 italic py-1">
                        Chemicals: <strong className="text-slate-700 font-normal">None</strong>
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {chemicalsList.map((c: any, cIdx: number) => (
                        <div
                          key={cIdx}
                          className="flex items-center justify-between p-2 rounded-lg bg-white border border-emerald-200 shadow-2xs"
                        >
                          <div>
                            <span className="font-semibold text-slate-800">
                              {c.chemical_name || c.chemical_code || 'Chemical'}
                            </span>
                            {c.chemical_code && (
                              <span className="text-[10px] text-slate-400 block font-mono">
                                {c.chemical_code}
                              </span>
                            )}
                          </div>
                          <span className="font-mono font-bold text-emerald-800 text-xs bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200">
                            {c.dosage} {c.unit}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3.5 border-t border-slate-200 bg-slate-50 rounded-b-xl flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedDetailStep(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold rounded-lg transition text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* FINISH TASK MODAL */}
      {/* ========================================================================= */}
      {finishModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4 border border-slate-200 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Check className="w-5 h-5 text-emerald-600" />
                  <span>Finish Task — {finishModal.program.program_id}</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Process: <span className="font-semibold text-slate-700">{finishModal.process.process_name}</span> |
                  Machine: <span className="font-semibold text-slate-700">{finishModal.machine.machine_name}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFinishModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFinishSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Input Meters (m) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={finishForm.input_meters}
                    onChange={(e) => setFinishForm({ ...finishForm, input_meters: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Output Meters (m) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={finishForm.output_meters}
                    onChange={(e) => setFinishForm({ ...finishForm, output_meters: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Actual Temperature (°C)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 130"
                    value={finishForm.actual_temperature}
                    onChange={(e) => setFinishForm({ ...finishForm, actual_temperature: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Actual Speed (m/min)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 25"
                    value={finishForm.actual_speed}
                    onChange={(e) => setFinishForm({ ...finishForm, actual_speed: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Operator Notes / Remarks</label>
                <textarea
                  rows={2}
                  placeholder="Optional process notes..."
                  value={finishForm.notes}
                  onChange={(e) => setFinishForm({ ...finishForm, notes: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none text-xs"
                />
              </div>

              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-[11px] text-slate-600">
                <span>
                  ℹ Completing this task will return the machine to <strong>IDLE</strong> and advance Program{' '}
                  <strong>{finishModal.program.program_id}</strong> to the next sequence step.
                </span>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setFinishModal(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-medium transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow transition disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Complete &amp; Advance Step</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* RAISE ISSUE / MACHINE BREAKDOWN MODAL */}
      {/* ========================================================================= */}
      {issueModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 border border-slate-200 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-amber-600" />
                  <span>Raise Issue / Machine Breakdown</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Target: <span className="font-semibold text-slate-800">{issueModal.machine.machine_name}</span> (
                  {issueModal.machine.machine_class})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIssueModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleIssueSubmit} className="space-y-4 text-xs">
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-amber-900 space-y-1">
                <div>
                  <span className="font-semibold">Program:</span> {issueModal.program?.program_id}
                </div>
                <div>
                  <span className="font-semibold">Step:</span> {issueModal.process?.process_name || 'Current Process'}
                </div>
                <div className="text-[11px] text-amber-700 mt-1">
                  Reporting a breakdown will immediately pause this execution and mark the workstation as{' '}
                  <strong>MAINTENANCE</strong>.
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Issue / Breakdown Type *</label>
                <select
                  required
                  value={issueForm.breakdown_type}
                  onChange={(e) => setIssueForm({ ...issueForm, breakdown_type: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-none text-xs"
                >
                  <option value="MECHANICAL">Mechanical Failure</option>
                  <option value="ELECTRICAL">Electrical Issue</option>
                  <option value="HYDRAULIC">Hydraulic Pressure Loss</option>
                  <option value="OPERATIONAL">Operational / Setup Defect</option>
                  <option value="OTHER">Other / Unspecified</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description / Observations *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Describe the machine malfunction, error code, or observed issue..."
                  value={issueForm.description}
                  onChange={(e) => setIssueForm({ ...issueForm, description: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-none text-xs"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setIssueModal(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-medium transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg shadow transition disabled:opacity-50 flex items-center gap-1.5"
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>Report Breakdown</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
