/* eslint-disable */
'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth/AuthContext';
import { planningSocket } from '@/lib/websocket/planning-socket';
import html2canvas from 'html2canvas';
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
  ChevronDown,
  ChevronRight,
  Download,
  Building2,
  Upload,
  Settings,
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

  // Accordion State: Set of expanded process group IDs (empty by default so all start collapsed)
  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<string>>(new Set());

  // Company Branding Configuration State
  const [companyName, setCompanyName] = useState<string>('');
  const [companyLogo, setCompanyLogo] = useState<string>('');
  const [isBrandingModalOpen, setIsBrandingModalOpen] = useState(false);
  const [brandFormName, setBrandFormName] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Filters & Search
  const [selectedMachineClassFilter, setSelectedMachineClassFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selected Step for Detail Modal (Process Details Popup)
  const [selectedDetailStep, setSelectedDetailStep] = useState<any | null>(null);
  const [downloadingSheet, setDownloadingSheet] = useState(false);

  // Active dragging step
  const [draggingStep, setDraggingStep] = useState<any | null>(null);

  // Hidden print sheet container ref
  const printSheetRef = useRef<HTMLDivElement | null>(null);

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
  const canManageBranding = user && user.role === 'MILL_MASTER';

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

  const fetchSettings = async () => {
    try {
      const res = await api.get('/settings');
      if (res.data) {
        if (res.data.company_name) {
          setCompanyName(res.data.company_name);
          setBrandFormName(res.data.company_name);
        }
        if (res.data.company_logo) {
          setCompanyLogo(res.data.company_logo);
        }
      }
    } catch (e) {
      console.error('Failed to load settings:', e);
    }
  };

  useEffect(() => {
    fetchKanbanState();
    fetchSettings();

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

  // Toggle Accordion Group Expansion
  const toggleGroupExpand = (processId: string) => {
    setExpandedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(processId)) {
        next.delete(processId);
      } else {
        next.add(processId);
      }
      return next;
    });
  };

  // Save Company Branding
  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingSettings(true);
      await api.put('/settings', { company_name: brandFormName });
      setCompanyName(brandFormName);
      showNotification('Company branding saved successfully!');
      setIsBrandingModalOpen(false);
    } catch (err: any) {
      showNotification(err.response?.data?.message || 'Failed to save branding', true);
    } finally {
      setSavingSettings(false);
    }
  };

  // Logo File Upload
  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      showNotification('Logo file size must be under 5MB', true);
      return;
    }

    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'];
    if (!allowed.includes(file.type)) {
      showNotification('Invalid image format. Allowed: PNG, JPG, WebP, SVG', true);
      return;
    }

    try {
      setUploadingLogo(true);
      const formData = new FormData();
      formData.append('logo', file);
      const res = await api.post('/settings/logo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.company_logo) {
        setCompanyLogo(res.data.company_logo);
        showNotification('Company logo uploaded successfully!');
      }
    } catch (err: any) {
      showNotification(err.response?.data?.message || 'Failed to upload logo', true);
    } finally {
      setUploadingLogo(false);
    }
  };

  // Remove Company Logo
  const handleRemoveLogo = async () => {
    try {
      setUploadingLogo(true);
      await api.put('/settings', { company_logo: null });
      setCompanyLogo('');
      showNotification('Company logo removed');
    } catch (err: any) {
      showNotification(err.response?.data?.message || 'Failed to remove logo', true);
    } finally {
      setUploadingLogo(false);
    }
  };

  // Download Process Sheet as PNG (Part 4)
  const handleDownloadProcessSheet = async () => {
    if (!selectedDetailStep || !printSheetRef.current) return;

    try {
      setDownloadingSheet(true);
      const element = printSheetRef.current;

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
      });

      const programId = selectedDetailStep.program?.program_id || 'PRG';
      const fileName = `${programId}-process-sheet.png`;

      const link = document.createElement('a');
      link.download = fileName;
      link.href = canvas.toDataURL('image/png');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      showNotification(`Downloaded process sheet: ${fileName}`);
    } catch (err) {
      console.error('Download error:', err);
      showNotification('Failed to generate process sheet image', true);
    } finally {
      setDownloadingSheet(false);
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

  // Predefined default machine class order: JETS, DRUMS, WR, STENTER, ZERO, CALENDER
  const PREDEFINED_MACHINE_CLASSES = useMemo(
    () => ['JETS', 'DRUMS', 'WR', 'STENTER', 'ZERO', 'CALENDER'],
    []
  );

  // Collect all available machine classes for filtering and display
  const allAvailableMachineClasses = useMemo(() => {
    const classSet = new Set<string>(PREDEFINED_MACHINE_CLASSES);

    for (const m of board.machines) {
      if (m.machine?.machine_class) {
        classSet.add(m.machine.machine_class);
      }
    }

    for (const item of board.pendingQueue) {
      const cls = item.step?.required_machine_class || item.process?.required_machine_class;
      if (cls) {
        classSet.add(cls);
      }
    }

    return Array.from(classSet).sort((a, b) => {
      const idxA = PREDEFINED_MACHINE_CLASSES.indexOf(a);
      const idxB = PREDEFINED_MACHINE_CLASSES.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [board, PREDEFINED_MACHINE_CLASSES]);

  // Build Machine Class Groups: Top-level Kanban grouping by Machine Class
  const machineClassGroups = useMemo(() => {
    const groups: {
      machineClass: string;
      pendingJobs: any[];
      machines: any[];
    }[] = [];

    for (const cls of allAvailableMachineClasses) {
      // Pending jobs requiring this machine class
      let pendingJobs = board.pendingQueue.filter((item) => {
        const reqClass = item.step?.required_machine_class || item.process?.required_machine_class;
        return reqClass === cls;
      });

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
            j.recipe?.recipe_id?.toLowerCase().includes(q) ||
            j.process?.process_name?.toLowerCase().includes(q) ||
            j.step?.step_name?.toLowerCase().includes(q)
        );
      }

      // Machines belonging to this machine class
      const classMachines = board.machines.filter((m) => m.machine?.machine_class === cls);

      // Empty group handling: If a class has neither machines nor pending jobs, omit it
      if (pendingJobs.length === 0 && classMachines.length === 0) {
        continue;
      }

      // Filter by selectedMachineClassFilter if not 'ALL'
      if (selectedMachineClassFilter !== 'ALL' && cls !== selectedMachineClassFilter) {
        continue;
      }

      groups.push({
        machineClass: cls,
        pendingJobs,
        machines: classMachines,
      });
    }

    return groups;
  }, [board, allAvailableMachineClasses, selectedMachineClassFilter, searchQuery]);

  return (
    <div className="p-4 sm:p-6 min-h-screen flex flex-col space-y-5 bg-slate-50/50">
      {/* Company Branding Bar (Horizontal Layout: [ LOGO ] COMPANY NAME) */}
      {(companyName || companyLogo || canManageBranding) && (
        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {companyLogo && (
              <img
                src={companyLogo}
                alt="Company Logo"
                className="h-9 sm:h-10 w-auto max-w-[120px] object-contain rounded"
              />
            )}
            {companyName && (
              <span className="text-base sm:text-lg font-bold text-slate-900 tracking-wide">
                {companyName}
              </span>
            )}
            {!companyName && !companyLogo && canManageBranding && (
              <span className="text-xs text-slate-400 italic">
                No company branding configured yet.
              </span>
            )}
          </div>

          {canManageBranding && (
            <button
              type="button"
              onClick={() => setIsBrandingModalOpen(true)}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 shrink-0"
            >
              <Settings className="w-3.5 h-3.5 text-slate-500" />
              <span>Configure Branding</span>
            </button>
          )}
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Planning &amp; Operations Kanban</h1>
            <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-xs font-bold rounded-full">
              Machine-Class Centric
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Workstation control center organized by <strong>Machine Class → Pending Processes &amp; Workstations</strong>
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
          <span className="text-xs font-semibold text-slate-700">Filter by Machine Class:</span>
          <select
            value={selectedMachineClassFilter}
            onChange={(e) => setSelectedMachineClassFilter(e.target.value)}
            className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 bg-white font-medium focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="ALL">All Machine Classes ({allAvailableMachineClasses.length})</option>
            {allAvailableMachineClasses.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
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
      ) : machineClassGroups.length === 0 ? (
        <div className="bg-white rounded-xl p-12 text-center border border-slate-200 text-slate-400">
          <Layers className="w-12 h-12 mx-auto mb-2 text-slate-300" />
          <p className="font-semibold text-slate-600">No active machine class groups found</p>
          <p className="text-xs text-slate-400 mt-1">Configure machines in Masters to start planning.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {machineClassGroups.map((group) => {
            const { machineClass, pendingJobs, machines } = group;
            const isExpanded = expandedGroupIds.has(machineClass);
            const isCollapsed = !isExpanded;

            const idleCount = machines.filter(
              (m) => m.machine.status === 'IDLE' && m.machine.is_operational !== false
            ).length;
            const runningCount = machines.filter((m) => m.machine.status === 'RUNNING').length;
            const maintenanceCount = machines.filter(
              (m) => m.machine.status === 'MAINTENANCE' || m.machine.status === 'DOWN'
            ).length;

            return (
              <div
                key={machineClass}
                className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden transition"
              >
                {/* Machine Class Group Header with Accordion Toggle */}
                <div
                  onClick={() => toggleGroupExpand(machineClass)}
                  className="p-4 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-slate-800/90 transition select-none"
                >
                  <div className="flex items-center gap-3">
                    {/* Accordion Chevron Icon */}
                    <div className="text-slate-400 group-hover:text-white transition-transform">
                      {isCollapsed ? (
                        <ChevronRight className="w-5 h-5 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-slate-300" />
                      )}
                    </div>

                    <div className="w-8 h-8 rounded-lg bg-blue-600/80 flex items-center justify-center font-bold text-sm text-white shadow-2xs">
                      {machineClass.charAt(0)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-bold text-base text-white tracking-wide">{machineClass}</h2>
                        <span className="text-[10px] font-mono bg-blue-900/80 text-blue-200 border border-blue-700/60 px-1.5 py-0.5 rounded font-semibold">
                          MACHINE CLASS
                        </span>
                      </div>
                      <div className="text-xs text-slate-300 flex items-center gap-2 mt-0.5">
                        <span>
                          Pending Steps: <strong className="font-bold text-amber-300">{pendingJobs.length}</strong>
                          {' • '}
                          Machines: <strong className="font-bold text-slate-100">{machines.length}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Summary Badges (Always visible whether expanded or collapsed) */}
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
                      <span>Workstations: {machines.length}</span>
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

                {/* Machine Class Group Body: Collapsible 2-Column Responsive Layout */}
                {!isCollapsed && (
                  <div className="p-4 sm:p-5 flex flex-col lg:flex-row gap-5 bg-slate-50/40">
                    {/* Left Column: Pending Jobs Queue for this Machine Class */}
                    <div className="w-full lg:w-96 shrink-0 flex flex-col space-y-3">
                      <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                          Pending Queue ({pendingJobs.length})
                        </span>
                        <span className="text-[10px] text-slate-400">Requires {machineClass}</span>
                      </div>

                      {pendingJobs.length === 0 ? (
                        <div className="p-6 rounded-lg border-2 border-dashed border-slate-200 bg-white text-center text-xs text-slate-400">
                          No pending jobs requiring {machineClass}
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
                                  <div className="flex items-center gap-1 text-blue-700 font-semibold">
                                    <Layers className="w-3.5 h-3.5 shrink-0" />
                                    <span>{item.process?.process_name || item.step?.step_name || 'Process Step'}</span>
                                    {item.step?.step_number && (
                                      <span className="text-[10px] text-slate-500 font-normal">
                                        (Step {item.step.step_number})
                                      </span>
                                    )}
                                  </div>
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

                    {/* Right Column: Workstations belonging to this Machine Class */}
                    <div className="flex-1 flex flex-col space-y-3">
                      <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                          <Cpu className="w-3.5 h-3.5 text-blue-600" />
                          {machineClass} Workstations ({machines.length})
                        </span>
                        <span className="text-[10px] text-slate-400">Class: {machineClass}</span>
                      </div>

                      {machines.length === 0 ? (
                        <div className="p-6 rounded-lg border-2 border-dashed border-slate-200 bg-white text-center text-xs text-slate-400">
                          No machines currently configured in class{' '}
                          <strong className="text-slate-600 font-mono">{machineClass}</strong>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                          {machines.map((m) => {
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
                                        Drag pending {machineClass} job here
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
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* PROCESS DETAILS POPUP / MODAL (Sections 8-11 & 15-24) */}
      {/* ========================================================================= */}
      {selectedDetailStep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-slate-200 animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-start justify-between bg-slate-50/90 rounded-t-xl">
              <div className="space-y-1.5 w-full pr-4">
                {/* Company Branding in Popup Header (Horizontal Layout: [ LOGO ] COMPANY NAME) */}
                {(companyName || companyLogo) && (
                  <div className="flex items-center gap-3 bg-white px-3 py-2 rounded-lg border border-slate-200 shadow-2xs mb-2">
                    {companyLogo && (
                      <img
                        src={companyLogo}
                        alt="Company Logo"
                        className="h-8 w-auto max-w-[100px] object-contain rounded"
                      />
                    )}
                    {companyName && (
                      <span className="text-sm font-bold text-slate-900 tracking-wide">
                        {companyName}
                      </span>
                    )}
                  </div>
                )}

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
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition shrink-0"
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

            {/* Modal Footer with Download Action */}
            <div className="p-3.5 border-t border-slate-200 bg-slate-50 rounded-b-xl flex items-center justify-between">
              <button
                type="button"
                onClick={handleDownloadProcessSheet}
                disabled={downloadingSheet}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition text-xs flex items-center gap-1.5 shadow-xs disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>{downloadingSheet ? 'Generating Sheet...' : 'Download Process Sheet'}</span>
              </button>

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
      {/* OFF-SCREEN HIGH-RES PRINT SHEET CONTAINER FOR DOWNLOAD (Part 4) */}
      {/* ========================================================================= */}
      {selectedDetailStep && (
        <div style={{ position: 'absolute', left: '-9999px', top: '-9999px', width: '800px' }}>
          <div
            ref={printSheetRef}
            className="bg-white p-8 space-y-6 text-slate-900 border border-slate-300 rounded"
            style={{ width: '800px', backgroundColor: '#ffffff', color: '#0f172a' }}
          >
            {/* Branding Header: [ LOGO ]   COMPANY NAME (On ONE Horizontal Line) */}
            {(companyName || companyLogo) && (
              <div className="flex items-center gap-4 border-b pb-4 border-slate-300">
                {companyLogo && (
                  <img
                    src={companyLogo}
                    alt="Logo"
                    className="h-12 w-auto max-w-[140px] object-contain rounded"
                  />
                )}
                {companyName && (
                  <span className="text-2xl font-black text-slate-900 tracking-wide uppercase">
                    {companyName}
                  </span>
                )}
              </div>
            )}

            {/* Document Title */}
            <div className="flex items-center justify-between border-b pb-3 border-slate-200">
              <div>
                <h1 className="text-xl font-bold text-slate-900">PRODUCTION PROCESS SHEET</h1>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  Program ID: {selectedDetailStep.program?.program_id} | Generated on{' '}
                  {new Date().toLocaleString()}
                </p>
              </div>
              <div className="text-right">
                <span className="px-3 py-1 bg-slate-100 text-slate-800 text-xs font-bold rounded border border-slate-300 uppercase">
                  {selectedDetailStep.process?.process_name || 'Process Step'}
                </span>
              </div>
            </div>

            {/* Program Context Grid */}
            <div className="border border-slate-300 rounded p-4 bg-slate-50/50 space-y-3">
              <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                1. Program Specifications
              </h2>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-[10px] text-slate-500 font-semibold block uppercase">Customer</span>
                  <span className="font-bold">{selectedDetailStep.customer?.company_name || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-semibold block uppercase">Weaver</span>
                  <span className="font-bold">
                    {selectedDetailStep.weaver?.weaver_name || selectedDetailStep.lot?.weaver_name || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-semibold block uppercase">Fabric Quality</span>
                  <span className="font-bold">
                    {selectedDetailStep.quality?.quality_name || selectedDetailStep.lot?.quality_name || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-semibold block uppercase">Shade / Color</span>
                  <span className="font-bold">
                    {selectedDetailStep.shadeSplit?.shade_code || selectedDetailStep.color?.color_name || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-semibold block uppercase">Assigned Quantity</span>
                  <span className="font-bold text-blue-700 font-mono text-sm">
                    {selectedDetailStep.program?.assigned_shade_meters} m
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-semibold block uppercase">Recipe ID</span>
                  <span className="font-bold font-mono text-purple-800">
                    {selectedDetailStep.recipe?.recipe_id || 'N/A'}
                  </span>
                </div>
              </div>
            </div>

            {/* Process Step Specs */}
            <div className="border border-slate-300 rounded p-4 bg-white space-y-2 text-xs">
              <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                2. Process Step Details
              </h2>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <span className="text-[10px] text-slate-500 font-semibold block uppercase">Step Number</span>
                  <span className="font-bold">#{selectedDetailStep.step?.sequence_no || 1}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-semibold block uppercase">Process Name</span>
                  <span className="font-bold">{selectedDetailStep.process?.process_name}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-semibold block uppercase">Required Machine Class</span>
                  <span className="font-bold font-mono">{selectedDetailStep.step?.required_machine_class}</span>
                </div>
              </div>
            </div>

            {/* Technical Parameters */}
            <div className="border border-slate-300 rounded p-4 bg-white space-y-2.5 text-xs">
              <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                3. Technical Parameters
              </h2>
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
                  return <p className="text-slate-400 italic">No specific technical parameters configured.</p>;
                }

                return (
                  <table className="w-full text-left border-collapse border border-slate-300">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300 font-semibold text-slate-700">
                        <th className="p-2 border-r border-slate-300">Parameter</th>
                        <th className="p-2">Configured Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300">
                      {params.map((p, idx) => (
                        <tr key={idx}>
                          <td className="p-2 font-medium border-r border-slate-300">{p.label}</td>
                          <td className="p-2 font-bold font-mono">
                            {p.value} {p.unit || ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })()}
            </div>

            {/* Chemicals & Auxiliaries */}
            <div className="border border-slate-300 rounded p-4 bg-white space-y-2.5 text-xs">
              <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                4. Chemicals &amp; Auxiliaries
              </h2>
              {(() => {
                const chemicalsList = selectedDetailStep.recipeStep?.chemicals || [];
                if (!chemicalsList || chemicalsList.length === 0) {
                  return <p className="text-slate-400 italic">No chemicals configured for this step.</p>;
                }

                return (
                  <table className="w-full text-left border-collapse border border-slate-300">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300 font-semibold text-slate-700">
                        <th className="p-2 border-r border-slate-300">Chemical Name</th>
                        <th className="p-2 border-r border-slate-300">Code</th>
                        <th className="p-2">Dosage / Ratio</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300">
                      {chemicalsList.map((c: any, idx: number) => (
                        <tr key={idx}>
                          <td className="p-2 font-medium border-r border-slate-300">
                            {c.chemical_name || 'Chemical'}
                          </td>
                          <td className="p-2 font-mono text-slate-600 border-r border-slate-300">
                            {c.chemical_code || '-'}
                          </td>
                          <td className="p-2 font-bold font-mono text-emerald-800">
                            {c.dosage} {c.unit}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })()}
            </div>

            {/* Sign-off Footer */}
            <div className="pt-8 border-t border-slate-300 grid grid-cols-3 gap-8 text-center text-xs">
              <div>
                <div className="border-t border-slate-400 pt-1 font-semibold text-slate-700">
                  Machine Operator Signature
                </div>
              </div>
              <div>
                <div className="border-t border-slate-400 pt-1 font-semibold text-slate-700">
                  QC Inspector Signature
                </div>
              </div>
              <div>
                <div className="border-t border-slate-400 pt-1 font-semibold text-slate-700">
                  Mill Master Authorization
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* COMPANY BRANDING CONFIGURATION MODAL (Part 5) */}
      {/* ========================================================================= */}
      {isBrandingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-5 border border-slate-200 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-600" />
                <span>Company Branding Settings</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsBrandingModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBranding} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Company Name</label>
                <input
                  type="text"
                  placeholder="e.g. ABC Textile Mills Pvt. Ltd."
                  value={brandFormName}
                  onChange={(e) => setBrandFormName(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Company Logo</label>
                <div className="flex items-center gap-3">
                  <label className="cursor-pointer px-3.5 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg font-semibold text-slate-700 flex items-center gap-2 transition text-xs">
                    <Upload className="w-4 h-4" />
                    <span>{uploadingLogo ? 'Uploading...' : 'Upload Logo Image'}</span>
                    <input
                      type="file"
                      accept="image/png, image/jpeg, image/jpg, image/webp, image/svg+xml"
                      onChange={handleLogoUpload}
                      disabled={uploadingLogo}
                      className="hidden"
                    />
                  </label>

                  {companyLogo && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      disabled={uploadingLogo}
                      className="text-xs text-red-600 hover:text-red-800 font-semibold hover:underline"
                    >
                      Remove Logo
                    </button>
                  )}
                </div>
                <span className="text-[10px] text-slate-400 block mt-1">
                  Supported formats: PNG, JPG, WebP, SVG (Max size: 5MB)
                </span>
              </div>

              {/* Live Preview of Horizontal Layout: [ LOGO ]   COMPANY NAME */}
              <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 space-y-1.5">
                <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                  Branding Layout Preview
                </span>
                <div className="flex items-center gap-3 bg-white p-2.5 rounded border border-slate-200 shadow-2xs">
                  {companyLogo ? (
                    <img
                      src={companyLogo}
                      alt="Logo Preview"
                      className="h-8 w-auto max-w-[90px] object-contain rounded"
                    />
                  ) : (
                    <div className="h-8 w-8 rounded bg-slate-200 text-slate-400 flex items-center justify-center font-bold text-[10px]">
                      LOGO
                    </div>
                  )}
                  <span className="font-bold text-slate-900 text-sm">
                    {brandFormName || companyName || 'Company Name'}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setIsBrandingModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-medium transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow transition disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Save Branding</span>
                </button>
              </div>
            </form>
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
