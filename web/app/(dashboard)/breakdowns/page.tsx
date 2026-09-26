/* eslint-disable */
'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth/AuthContext';
import { planningSocket } from '@/lib/websocket/planning-socket';
import { ShieldAlert, Wrench, RefreshCw, CheckCircle2, AlertTriangle, ArrowRightCircle, Check, X, Layers, Cpu, FileText, ChevronLeft, ChevronRight, Info } from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { Autocomplete } from '@/components/ui/Autocomplete';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';

interface MachineItem {
  id: string;
  machine_name: string;
  machine_class: string;
  status: string;
  is_operational: boolean;
}

interface KanbanData {
  pendingQueue: any[];
  machines: Array<{
    machine: MachineItem;
    activeExecution: any | null;
  }>;
}

function formatProgramQuantity(program?: any): string {
  if (!program) return 'N/A';
  const val = program.assigned_shade_meters || program.meters_used;
  if (val && val !== 'N/A') {
    const num = parseFloat(val);
    return !isNaN(num) ? `${num.toLocaleString(undefined, { minimumFractionDigits: 1 })} m` : `${val} m`;
  }
  if (program.number_of_rolls) {
    return `${program.number_of_rolls} Takas`;
  }
  return 'N/A';
}

function BreakdownsContent() {
  const { user } = useAuth();
  const [board, setBoard] = useState<KanbanData>({ pendingQueue: [], machines: [] });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Report Breakdown Modal State
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportForm, setReportForm] = useState({
    machine_id: '',
    program_step_id: '',
    breakdown_type: 'MECHANICAL',
    description: '',
  });


  // Breakdown Records State
  const [breakdownRecords, setBreakdownRecords] = useState<any[]>([]);

  // Reroute Modal State
  const [reroutingMachine, setReroutingMachine] = useState<{
    breakdown_id: string;
    machine: MachineItem;
    execution: any;
    step: any;
    program?: any;
    process?: any;
    customer?: any;
    weaver?: any;
    quality?: any;
    color?: any;
    recipe?: any;
    shadeSplit?: any;
    lot?: any;
  } | null>(null);
  const [rerouteStep, setRerouteStep] = useState<1 | 2>(1);
  const [rerouteType, setRerouteType] = useState<'MACHINE_ONLY' | 'WHOLE_PROCESS'>('MACHINE_ONLY');
  const [rerouteSelectedRecipeId, setRerouteSelectedRecipeId] = useState<string>('');
  const [rerouteSelectedRecipeDetail, setRerouteSelectedRecipeDetail] = useState<any | null>(null);
  const [rerouteBackupMachineId, setRerouteBackupMachineId] = useState<string>('');
  const [loadingRecipeDetail, setLoadingRecipeDetail] = useState(false);
  const [recipes, setRecipes] = useState<any[]>([]);

  // Resolve Modal State
  const [resolvingMachine, setResolvingMachine] = useState<{
    machine: MachineItem;
    activeExecution?: any;
    breakdown?: any;
  } | null>(null);
  const [resolveBreakdownId, setResolveBreakdownId] = useState<string>('');

  const handleRestoreBreakdownForm = useCallback((restored: any, targetKey?: string, createdEntityId?: string) => {
    if (restored.isReportModalOpen) {
      setIsReportModalOpen(true);
      if (restored.reportForm) setReportForm(restored.reportForm);
    }

    if (restored.reroutingMachine) {
      setReroutingMachine(restored.reroutingMachine);
      setRerouteStep(restored.rerouteStep || 2);
      setRerouteType(restored.rerouteType || 'WHOLE_PROCESS');
      if (createdEntityId && (targetKey === 'rerouteSelectedRecipeId' || targetKey === 'selectedRecipeId')) {
        setRerouteSelectedRecipeId(createdEntityId);
      } else if (restored.rerouteSelectedRecipeId) {
        setRerouteSelectedRecipeId(restored.rerouteSelectedRecipeId);
      }
      if (restored.rerouteBackupMachineId) {
        setRerouteBackupMachineId(restored.rerouteBackupMachineId);
      }
    }

    api.get('/recipes?all=true')
      .then((res: any) => setRecipes(Array.isArray(res.data) ? res.data : (res.data?.data || [])))
      .catch(() => {});
  }, []);

  const { navigateToCreate } = useFormStatePreservation({
    formKey: 'breakdowns_page',
    onRestore: handleRestoreBreakdownForm,
  });

  const fetchBreakdownsData = useCallback(async () => {
    try {
      const [kanbanRes, breakdownsRes, recipesRes] = await Promise.all([
        api.get('/planning/kanban'),
        api.get('/breakdowns?all=true').catch(() => ({ data: [] })),
        api.get('/recipes?all=true').catch(() => ({ data: [] })),
      ]);
      const getList = (r: any) => (Array.isArray(r.data) ? r.data : (r.data?.data || []));
      setBoard(kanbanRes.data);
      setBreakdownRecords(getList(breakdownsRes));
      setRecipes(getList(recipesRes));
    } catch (err: any) {
      console.error('Failed to load machine data', err);
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to load breakdown status' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBreakdownsData();

    planningSocket.connect();

    planningSocket.on('BREAKDOWN_REPORTED', fetchBreakdownsData);
    planningSocket.on('PROGRAM_REROUTED', fetchBreakdownsData);
    planningSocket.on('MACHINE_RESOLVED', fetchBreakdownsData);
    planningSocket.on('PROCESS_STARTED', fetchBreakdownsData);
    planningSocket.on('PROCESS_COMPLETED', fetchBreakdownsData);
    planningSocket.on('MACHINE_ALLOCATED', fetchBreakdownsData);
    planningSocket.on('MACHINE_DEALLOCATED', fetchBreakdownsData);

    return () => {
      planningSocket.off('BREAKDOWN_REPORTED', fetchBreakdownsData);
      planningSocket.off('PROGRAM_REROUTED', fetchBreakdownsData);
      planningSocket.off('MACHINE_RESOLVED', fetchBreakdownsData);
      planningSocket.off('PROCESS_STARTED', fetchBreakdownsData);
      planningSocket.off('PROCESS_COMPLETED', fetchBreakdownsData);
      planningSocket.off('MACHINE_ALLOCATED', fetchBreakdownsData);
      planningSocket.off('MACHINE_DEALLOCATED', fetchBreakdownsData);
    };
  }, [fetchBreakdownsData]);

  // Load recipe details when recipe is selected in Whole-Process reroute
  useEffect(() => {
    if (rerouteSelectedRecipeId) {
      setLoadingRecipeDetail(true);
      api.get(`/recipes/${rerouteSelectedRecipeId}`)
        .then((res: any) => {
          setRerouteSelectedRecipeDetail(res.data);
        })
        .catch((err) => {
          console.error('Failed to load recipe detail', err);
          setRerouteSelectedRecipeDetail(null);
        })
        .finally(() => setLoadingRecipeDetail(false));
    } else {
      setRerouteSelectedRecipeDetail(null);
    }
  }, [rerouteSelectedRecipeId]);

  const handleAddNewRecipe = () => {
    if (!reroutingMachine) return;
    const currentFormState = {
      reroutingMachine,
      rerouteStep: 2,
      rerouteType: 'WHOLE_PROCESS',
      rerouteSelectedRecipeId,
      rerouteBackupMachineId,
    };
    const queryParams = new URLSearchParams();
    const customerId = reroutingMachine.customer?.id || reroutingMachine.lot?.customer_id || reroutingMachine.program?.customer_id;
    const weaverId = reroutingMachine.weaver?.id || reroutingMachine.lot?.weaver_id || reroutingMachine.program?.weaver_id;
    const qualityId = reroutingMachine.quality?.id || reroutingMachine.lot?.quality_id || reroutingMachine.program?.quality_id;
    const colorId = reroutingMachine.color?.id || reroutingMachine.shadeSplit?.color_id || reroutingMachine.program?.color_id;

    if (customerId) queryParams.set('customerId', customerId);
    if (weaverId) queryParams.set('weaverId', weaverId);
    if (qualityId) queryParams.set('qualityId', qualityId);
    if (colorId) queryParams.set('colorId', colorId);
    queryParams.set('returnUrl', '/breakdowns');

    navigateToCreate(`/lab/new?${queryParams.toString()}`, 'rerouteSelectedRecipeId', currentFormState);
  };

  const handleReportBreakdown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportForm.machine_id || !reportForm.program_step_id) {
      setMessage({ type: 'error', text: 'Select a machine and active program step.' });
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/breakdowns', {
        machine_id: reportForm.machine_id,
        program_step_id: reportForm.program_step_id,
        breakdown_type: reportForm.breakdown_type,
        description: reportForm.description || undefined,
      });

      setMessage({ type: 'success', text: 'Breakdown reported successfully. Machine set to MAINTENANCE.' });
      setIsReportModalOpen(false);
      setReportForm({ machine_id: '', program_step_id: '', breakdown_type: 'MECHANICAL', description: '' });
      await fetchBreakdownsData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to report breakdown' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReroute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reroutingMachine || !rerouteBackupMachineId) {
      setMessage({ type: 'error', text: 'Select a valid backup machine.' });
      return;
    }

    if (!reroutingMachine.breakdown_id) {
      setMessage({ type: 'error', text: 'No active breakdown record found for this machine.' });
      return;
    }

    if (rerouteType === 'WHOLE_PROCESS') {
      if (!rerouteSelectedRecipeId) {
        setMessage({ type: 'error', text: 'Select a new Recipe or Lab Trial for Whole Process reroute.' });
        return;
      }

      if (rerouteSelectedRecipeDetail) {
        const status = rerouteSelectedRecipeDetail.status;
        if (status !== 'ACTIVE' && status !== 'APPROVED') {
          setMessage({ type: 'error', text: 'Selected recipe is pending approval and cannot be allocated for production.' });
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      await api.post(`/breakdowns/${reroutingMachine.breakdown_id}/reroute`, {
        backup_machine_id: rerouteBackupMachineId,
        reroute_type: rerouteType,
        new_recipe_id: rerouteType === 'WHOLE_PROCESS' ? rerouteSelectedRecipeId : undefined,
      });

      setMessage({
        type: 'success',
        text: rerouteType === 'WHOLE_PROCESS'
          ? 'Whole process redefined and rerouted to backup machine successfully!'
          : 'Program execution rerouted to backup machine successfully!',
      });
      setReroutingMachine(null);
      setRerouteStep(1);
      setRerouteType('MACHINE_ONLY');
      setRerouteBackupMachineId('');
      setRerouteSelectedRecipeId('');
      setRerouteSelectedRecipeDetail(null);
      await fetchBreakdownsData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to reroute program' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveBreakdownId) {
      setMessage({ type: 'error', text: 'No open breakdown record found for this machine to resolve.' });
      return;
    }

    setSubmitting(true);
    try {
      await api.post(`/breakdowns/${resolveBreakdownId}/resolve`);
      setMessage({ type: 'success', text: 'Machine breakdown resolved! Status restored to IDLE.' });
      setResolvingMachine(null);
      setResolveBreakdownId('');
      await fetchBreakdownsData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to resolve breakdown' });
    } finally {
      setSubmitting(false);
    }
  };

  const downMachines = board.machines.filter(
    m => !m.machine.is_operational || m.machine.status === 'DOWN' || m.machine.status === 'BREAKDOWN' || m.machine.status === 'MAINTENANCE'
  );

  const availableMachines = board.machines.filter(
    m => m.machine.is_operational && m.machine.status === 'IDLE' && !m.activeExecution
  );

  const isPlannerOrMaster = user?.role === 'MILL_MASTER' || user?.role === 'PRODUCTION_PLANNER';
  const isOperatorOrMaster = user?.role === 'MILL_MASTER' || user?.role === 'MACHINE_OPERATOR';

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-red-600" />
            Machine Breakdown & Exception Console
          </h1>
          <p className="text-sm text-gray-600">Track halted machinery, pause running executions, reroute production to backup units, and resolve mechanical faults.</p>
        </div>

        <div className="flex gap-2">
          {isOperatorOrMaster && (
            <button
              onClick={() => setIsReportModalOpen(true)}
              className="inline-flex items-center px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg shadow-sm transition"
            >
              <AlertTriangle className="w-4 h-4 mr-2" />
              Report Breakdown
            </button>
          )}

          <button
            onClick={fetchBreakdownsData}
            disabled={loading}
            className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Alerts */}
      {message && (
        <div className={`p-4 rounded-md text-sm font-medium border flex items-start justify-between ${
          message.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-800 border-red-200'
        }`}>
          <div className="flex items-center gap-2">
            {message.type === 'success' ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <AlertTriangle className="w-5 h-5 text-red-600" />}
            <span>{message.text}</span>
          </div>
          <button onClick={() => setMessage(null)} className="text-gray-400 hover:text-gray-600 font-bold ml-4">✕</button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-pulse">
          <div className="h-64 bg-gray-200 rounded-lg"></div>
          <div className="h-64 bg-gray-200 rounded-lg"></div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Section 1: Halted / DOWN Machines */}
          <div className="space-y-3">
            <h2 className="text-base font-bold text-gray-900 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-600" />
                Downed Machinery Requiring Attention
              </span>
              <span className="bg-red-100 text-red-800 text-xs px-2.5 py-0.5 rounded-full font-bold">
                {downMachines.length}
              </span>
            </h2>

            {downMachines.length === 0 ? (
              <div className="bg-white border border-dashed border-gray-300 rounded-xl p-8 text-center text-gray-500 space-y-2">
                <Check className="w-10 h-10 mx-auto text-emerald-500" />
                <h3 className="text-sm font-semibold text-gray-800">All Factory Workstations Operational</h3>
                <p className="text-xs text-gray-500">Zero machine breakdowns reported. All units are operational or ready for scheduling.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {downMachines.map(m => {
                  const openBreakdown = breakdownRecords.find(
                    (b: any) => b.machine_id === m.machine.id && (b.status === 'OPEN' || b.status === 'IN_PROGRESS' || b.status === 'REPORTED')
                  ) || breakdownRecords.find((b: any) => b.machine_id === m.machine.id);

                  return (
                    <div key={m.machine.id} className="bg-white border-2 border-red-300 rounded-xl p-5 shadow-sm space-y-4 flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-base font-bold text-gray-900">{m.machine.machine_name}</span>
                            <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-700 rounded font-mono">{m.machine.machine_class}</span>
                          </div>
                          <span className="text-xs px-2.5 py-0.5 rounded font-bold bg-red-100 text-red-800 uppercase border border-red-300">
                            {m.machine.status}
                          </span>
                        </div>

                        {m.activeExecution ? (
                          <div className="bg-amber-50 border border-amber-200 rounded p-3 text-xs text-amber-900 space-y-1">
                            <div className="font-bold text-gray-900">Program {m.activeExecution.program?.program_id} · {m.activeExecution.process?.process_name || 'Process'}</div>
                            <div className="font-medium text-amber-950">
                              Lot {m.activeExecution.lot?.lot_number || m.activeExecution.lot?.lot_id || 'N/A'} · {m.activeExecution.customer?.company_name || 'N/A'}{(m.activeExecution.weaver?.weaver_name || m.activeExecution.lot?.weaver_name) ? ` · ${m.activeExecution.weaver?.weaver_name || m.activeExecution.lot?.weaver_name}` : ''}
                            </div>
                            <div className="text-amber-800 font-medium">
                              {m.activeExecution.quality?.quality_name || m.activeExecution.lot?.quality_name || 'N/A'}
                            </div>
                            <div>Assigned Quantity: {formatProgramQuantity(m.activeExecution.program)}</div>
                            <div className="font-semibold text-red-700 mt-1">Execution Status: {m.activeExecution.execution.status}</div>
                          </div>
                        ) : (
                          <p className="text-xs text-gray-500 italic">No job was active when this machine went down.</p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-gray-200 flex flex-wrap gap-2 justify-end">
                        {isPlannerOrMaster && m.activeExecution && (
                          <button
                            onClick={() => {
                              setReroutingMachine({
                                breakdown_id: openBreakdown?.id || '',
                                machine: m.machine,
                                execution: m.activeExecution.execution,
                                step: m.activeExecution.step,
                                program: m.activeExecution.program,
                                process: m.activeExecution.process,
                                customer: m.activeExecution.customer,
                                weaver: m.activeExecution.weaver,
                                quality: m.activeExecution.quality,
                                color: m.activeExecution.color,
                                recipe: m.activeExecution.recipe,
                                shadeSplit: m.activeExecution.shadeSplit,
                                lot: m.activeExecution.lot,
                              });
                              setRerouteStep(1);
                              setRerouteType('MACHINE_ONLY');
                              setRerouteSelectedRecipeId('');
                              setRerouteSelectedRecipeDetail(null);
                              setRerouteBackupMachineId('');
                            }}
                            className="inline-flex items-center px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded shadow-sm transition"
                          >
                            <ArrowRightCircle className="w-4 h-4 mr-1" />
                            Reroute Program
                          </button>
                        )}

                        {isPlannerOrMaster && (
                          <button
                            onClick={() => {
                              setResolvingMachine({
                                machine: m.machine,
                                activeExecution: m.activeExecution,
                                breakdown: openBreakdown,
                              });
                              setResolveBreakdownId(openBreakdown?.id || '');
                            }}
                            className="inline-flex items-center px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded shadow-sm transition"
                          >
                            <Check className="w-4 h-4 mr-1" />
                            Resolve Breakdown
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 2: All Machines Overview */}
          <div className="space-y-3">
            <h2 className="text-base font-bold text-gray-900 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Wrench className="w-5 h-5 text-blue-600" />
                Factory Floor Workstations Overview
              </span>
              <span className="bg-blue-100 text-blue-800 text-xs px-2.5 py-0.5 rounded-full font-bold">
                {board.machines.length} Total
              </span>
            </h2>

            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 uppercase font-semibold">
                    <tr>
                      <th className="p-3.5">Machine Name</th>
                      <th className="p-3.5">Class</th>
                      <th className="p-3.5">Operational</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5">Active Job</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-gray-800">
                    {board.machines.map(m => {
                      const isDown = !m.machine.is_operational || m.machine.status === 'DOWN';
                      return (
                        <tr key={m.machine.id} className={isDown ? 'bg-red-50/40' : 'hover:bg-gray-50'}>
                          <td className="p-3.5 font-bold">{m.machine.machine_name}</td>
                          <td className="p-3.5 font-mono">{m.machine.machine_class}</td>
                          <td className="p-3.5">
                            {m.machine.is_operational ? (
                              <span className="text-emerald-700 font-medium">YES</span>
                            ) : (
                              <span className="text-red-700 font-bold">NO</span>
                            )}
                          </td>
                          <td className="p-3.5">
                            <span className={`px-2 py-0.5 rounded font-bold uppercase ${
                              isDown ? 'bg-red-100 text-red-800 border border-red-200' : 'bg-emerald-100 text-emerald-800'
                            }`}>
                              {m.machine.status}
                            </span>
                          </td>
                          <td className="p-3.5">
                            {m.activeExecution ? (
                              <span className="font-semibold text-blue-700">
                                {m.activeExecution.program.program_id} ({m.activeExecution.execution.status})
                              </span>
                            ) : (
                              <span className="text-gray-400">IDLE / None</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Report Breakdown Modal */}
      {isReportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-600" />
                Report Workstation Breakdown
              </h3>
              <button onClick={() => setIsReportModalOpen(false)} className="text-gray-400 hover:text-gray-600 font-bold">✕</button>
            </div>

            <form onSubmit={handleReportBreakdown} className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block font-semibold text-gray-700">Select Machine with Active Step</label>
                  <AddNewButton
                    onAddNew={() =>
                      navigateToCreate('/machines/new', 'reportForm.machine_id', {
                        isReportModalOpen: true,
                        reportForm,
                      })
                    }
                    allowedRoles={['MILL_MASTER', 'PRODUCTION_PLANNER']}
                  />
                </div>
                <Autocomplete
                  value={reportForm.machine_id}
                  onChange={(val) => {
                    const machCol = board.machines.find((m) => m.machine.id === val);
                    setReportForm({
                      ...reportForm,
                      machine_id: val || '',
                      program_step_id: machCol?.activeExecution?.step?.id || '',
                    });
                  }}
                  placeholder="-- Choose Machine --"
                  allValue=""
                  staticOptions={board.machines.map((m) => ({
                    id: m.machine.id,
                    label: `${m.machine.machine_name} (${m.machine.machine_class})`,
                    subLabel: m.activeExecution ? `— Job: ${m.activeExecution.program.program_id}` : '(IDLE)',
                  }))}
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Breakdown Type</label>
                <select
                  value={reportForm.breakdown_type}
                  onChange={e => setReportForm({ ...reportForm, breakdown_type: e.target.value })}
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900"
                >
                  <option value="MECHANICAL">MECHANICAL FAULT</option>
                  <option value="ELECTRICAL">ELECTRICAL SENSOR / DRIVE</option>
                  <option value="CHEMICAL_SPILL">CHEMICAL VALVE / PUMP SPILL</option>
                  <option value="POWER_FAILURE">POWER / PHASE INTERRUPTION</option>
                  <option value="HYDRAULIC_LEAK">HYDRAULIC / PNEUMATIC LEAK</option>
                  <option value="OTHER">OTHER UNPLANNED STOPPAGE</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Fault Description</label>
                <textarea
                  rows={3}
                  value={reportForm.description}
                  onChange={e => setReportForm({ ...reportForm, description: e.target.value })}
                  placeholder="Describe failure reason, error codes, noise, or physical damage..."
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(false)}
                  className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 text-sm font-semibold shadow-sm"
                >
                  {submitting ? 'Submitting...' : 'Confirm Breakdown'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reroute Modal */}
      {reroutingMachine && (() => {
        const customerId = reroutingMachine.customer?.id || reroutingMachine.lot?.customer_id || reroutingMachine.program?.customer_id;
        const weaverId = reroutingMachine.weaver?.id || reroutingMachine.lot?.weaver_id || reroutingMachine.program?.weaver_id;
        const qualityId = reroutingMachine.quality?.id || reroutingMachine.lot?.quality_id || reroutingMachine.program?.quality_id;
        const colorId = reroutingMachine.color?.id || reroutingMachine.shadeSplit?.color_id || reroutingMachine.program?.color_id;

        const matchingRecipes = recipes.filter((r) => {
          const customerMatch = !r.customer_id || !customerId || r.customer_id === customerId;
          const weaverMatch = !r.weaver_id || !weaverId || r.weaver_id === weaverId;
          const qualityMatch = !r.quality_id || !qualityId || r.quality_id === qualityId;
          const colorMatch = !r.color_id || !colorId || r.color_id === colorId;
          return customerMatch && weaverMatch && qualityMatch && colorMatch;
        });

        const currentStepMachineClass = reroutingMachine.step?.required_machine_class || reroutingMachine.machine.machine_class;
        const newRequiredMachineClass = rerouteSelectedRecipeDetail?.steps?.[0]?.required_machine_class || '';

        const compatibleMachines = rerouteType === 'WHOLE_PROCESS'
          ? (newRequiredMachineClass ? availableMachines.filter(m => m.machine.machine_class === newRequiredMachineClass) : [])
          : availableMachines.filter(m => m.machine.machine_class === currentStepMachineClass);

        const isSelectedRecipePendingApproval =
          rerouteType === 'WHOLE_PROCESS' &&
          rerouteSelectedRecipeDetail &&
          rerouteSelectedRecipeDetail.status !== 'ACTIVE' &&
          rerouteSelectedRecipeDetail.status !== 'APPROVED';

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
            <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto border border-slate-200">
              {/* Modal Header */}
              <div className="flex justify-between items-center border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <ArrowRightCircle className="w-5 h-5 text-blue-600" />
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {rerouteStep === 1
                        ? 'Reroute Execution'
                        : rerouteType === 'MACHINE_ONLY'
                        ? 'Reroute Machine Only'
                        : 'Reroute Whole Process'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Machine: <strong className="text-slate-800 font-mono">{reroutingMachine.machine.machine_name}</strong> | Program: <strong className="text-blue-700 font-mono">{reroutingMachine.program?.program_id || 'N/A'}</strong>
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setReroutingMachine(null)}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* STEP 1: CHOOSE REROUTE TYPE */}
              {rerouteStep === 1 && (
                <div className="space-y-4 text-xs">
                  <div>
                    <p className="font-semibold text-slate-800 text-sm mb-1">What would you like to reroute?</p>
                    <p className="text-slate-500">Select whether to move the existing process to another machine or redefine the process with a new recipe.</p>
                  </div>

                  <div className="space-y-3">
                    {/* Option A: Machine Only */}
                    <div
                      onClick={() => setRerouteType('MACHINE_ONLY')}
                      className={`p-4 rounded-xl border-2 cursor-pointer transition select-none ${
                        rerouteType === 'MACHINE_ONLY'
                          ? 'border-blue-600 bg-blue-50/70 shadow-xs'
                          : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="reroute_type"
                          checked={rerouteType === 'MACHINE_ONLY'}
                          onChange={() => setRerouteType('MACHINE_ONLY')}
                          className="mt-0.5 w-4 h-4 text-blue-600 focus:ring-blue-500 border-slate-300 pointer-events-none"
                        />
                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-slate-900">Reroute Machine Only</span>
                            <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded font-semibold text-[10px]">Same Process</span>
                          </div>
                          <p className="text-slate-600 font-medium">Continue the same process on another compatible machine.</p>
                          <p className="text-[11px] text-slate-500">
                            Preserves program, recipe, technical parameters, chemicals, and progress state. Only changes the physical machine assignment.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Option B: Whole Process */}
                    <div
                      onClick={() => setRerouteType('WHOLE_PROCESS')}
                      className={`p-4 rounded-xl border-2 cursor-pointer transition select-none ${
                        rerouteType === 'WHOLE_PROCESS'
                          ? 'border-blue-600 bg-blue-50/70 shadow-xs'
                          : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="reroute_type"
                          checked={rerouteType === 'WHOLE_PROCESS'}
                          onChange={() => setRerouteType('WHOLE_PROCESS')}
                          className="mt-0.5 w-4 h-4 text-blue-600 focus:ring-blue-500 border-slate-300 pointer-events-none"
                        />
                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-slate-900">Reroute Whole Process</span>
                            <span className="px-2 py-0.5 bg-purple-100 text-purple-800 rounded font-semibold text-[10px]">Process Redefinition</span>
                          </div>
                          <p className="text-slate-600 font-medium">Redefine the affected process using an existing or new recipe.</p>
                          <p className="text-[11px] text-slate-500">
                            Select or create a new Recipe / Lab Trial, determine new machine requirements, and allocate to a compatible machine.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setReroutingMachine(null)}
                      className="px-3 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => setRerouteStep(2)}
                      className="px-4 py-1.5 bg-blue-600 text-white rounded font-bold hover:bg-blue-700 flex items-center gap-1 cursor-pointer"
                    >
                      Continue
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2A: MACHINE-ONLY REROUTE */}
              {rerouteStep === 2 && rerouteType === 'MACHINE_ONLY' && (
                <form onSubmit={handleReroute} className="space-y-4 text-xs">
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Original Machine:</span>
                      <span className="font-bold text-slate-800">{reroutingMachine.machine.machine_name} ({reroutingMachine.machine.machine_class})</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Current Process:</span>
                      <span className="font-semibold text-slate-800">{reroutingMachine.process?.process_name || 'N/A'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Required Machine Class:</span>
                      <span className="font-mono font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">{currentStepMachineClass}</span>
                    </div>
                    <div className="pt-1 text-[11px] text-slate-500 border-t border-slate-200 mt-1">
                      Recipe parameters, chemicals, and process state will be preserved intact.
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Select Compatible Backup Machine *
                    </label>
                    <Autocomplete
                      value={rerouteBackupMachineId}
                      onChange={(val) => setRerouteBackupMachineId(val || '')}
                      placeholder="-- Choose Compatible IDLE Machine --"
                      allValue=""
                      size="sm"
                      staticOptions={compatibleMachines.map((m) => ({
                        id: m.machine.id,
                        label: m.machine.machine_name,
                        subLabel: `(${m.machine.machine_class}) — IDLE`,
                      }))}
                    />
                    {compatibleMachines.length === 0 && (
                      <p className="text-[11px] text-red-600 mt-1">
                        No operational backup machines currently available in class <strong className="font-mono">{currentStepMachineClass}</strong>.
                      </p>
                    )}
                  </div>

                  <div className="flex justify-between gap-2 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setRerouteStep(1)}
                      className="px-3 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Back
                    </button>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setReroutingMachine(null)}
                        className="px-3 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={submitting || !rerouteBackupMachineId}
                        className="px-4 py-1.5 bg-blue-600 text-white rounded font-bold hover:bg-blue-700 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {submitting ? 'Rerouting...' : 'Confirm Machine Reroute'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* STEP 2B: WHOLE-PROCESS REROUTE */}
              {rerouteStep === 2 && rerouteType === 'WHOLE_PROCESS' && (
                <form onSubmit={handleReroute} className="space-y-4 text-xs">
                  {/* Partial Process Warning Banner (Requirement 12) */}
                  <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg flex items-start gap-2.5 text-amber-900">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-bold text-xs">Whole Process Reroute Notice</p>
                      <p className="text-[11px] leading-relaxed">
                        Whole Process Reroute will replace the current process configuration for this execution. Use this when the process cannot safely continue with the existing recipe.
                      </p>
                    </div>
                  </div>

                  {/* Context Info */}
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div><span className="text-slate-500">Customer:</span> <strong className="text-slate-800">{reroutingMachine.customer?.company_name || 'N/A'}</strong></div>
                      <div><span className="text-slate-500">Quality:</span> <strong className="text-slate-800">{reroutingMachine.quality?.quality_name || 'N/A'}</strong></div>
                      <div><span className="text-slate-500">Color:</span> <strong className="text-slate-800">{reroutingMachine.color?.color_name || 'N/A'}</strong></div>
                      <div><span className="text-slate-500">Current Step:</span> <strong className="text-slate-800">{reroutingMachine.process?.process_name || 'N/A'}</strong></div>
                    </div>
                  </div>

                  {/* 1. Recipe / Lab Trial Selection (Requirements 7 & 8) */}
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="block font-semibold text-slate-700">
                        Recipe / Lab Trial *
                      </label>
                      <AddNewButton
                        onAddNew={handleAddNewRecipe}
                        allowedRoles={['MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER']}
                        label="+ Add New Recipe / Lab Trial"
                      />
                    </div>
                    <Autocomplete
                      value={rerouteSelectedRecipeId}
                      onChange={(val) => {
                        setRerouteSelectedRecipeId(val || '');
                        setRerouteBackupMachineId('');
                      }}
                      placeholder="-- Select Recipe / Lab Trial --"
                      allValue=""
                      size="sm"
                      staticOptions={matchingRecipes.map((r) => {
                        const displayCode = r.recipe_id || r.lab_process_id || r.id;
                        const displayName = r.color_name || r.color?.color_name || 'Recipe';
                        const statusLabel = r.status ? ` (${r.status})` : '';
                        return {
                          id: r.id,
                          label: `${displayCode} — ${displayName}${statusLabel}`,
                        };
                      })}
                    />
                  </div>

                  {/* Approval Status Alert (Requirement 9) */}
                  {isSelectedRecipePendingApproval && (
                    <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg text-amber-900 text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold">Pending Approval: </span>
                        This Lab Trial is currently in <strong className="font-mono font-bold uppercase">{rerouteSelectedRecipeDetail.status}</strong> state. It must be approved by the Mill Master before it can be allocated for production.
                      </div>
                    </div>
                  )}

                  {/* 2. New Machine Selection (Requirement 11) */}
                  {rerouteSelectedRecipeId && !isSelectedRecipePendingApproval && (
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block font-semibold text-slate-700">
                          Select Compatible Backup Machine *
                        </label>
                        {newRequiredMachineClass && (
                          <span className="text-[11px] text-blue-700 font-mono font-semibold bg-blue-50 px-1.5 py-0.5 rounded">
                            Class: {newRequiredMachineClass}
                          </span>
                        )}
                      </div>

                      {loadingRecipeDetail ? (
                        <div className="p-2 text-slate-500 text-xs italic">Loading recipe machine requirements...</div>
                      ) : (
                        <>
                          <Autocomplete
                            value={rerouteBackupMachineId}
                            onChange={(val) => setRerouteBackupMachineId(val || '')}
                            placeholder="-- Choose Compatible IDLE Machine --"
                            allValue=""
                            size="sm"
                            staticOptions={compatibleMachines.map((m) => ({
                              id: m.machine.id,
                              label: m.machine.machine_name,
                              subLabel: `(${m.machine.machine_class}) — IDLE`,
                            }))}
                          />
                          {compatibleMachines.length === 0 && (
                            <p className="text-[11px] text-red-600 mt-1">
                              No operational backup machines currently available in class <strong className="font-mono">{newRequiredMachineClass || 'compatible'}</strong>.
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  <div className="flex justify-between gap-2 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setRerouteStep(1)}
                      className="px-3 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Back
                    </button>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setReroutingMachine(null)}
                        className="px-3 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={
                          submitting ||
                          !rerouteBackupMachineId ||
                          !rerouteSelectedRecipeId ||
                          Boolean(isSelectedRecipePendingApproval)
                        }
                        className="px-4 py-1.5 bg-purple-600 text-white rounded font-bold hover:bg-purple-700 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {submitting ? 'Rerouting...' : 'Confirm Whole-Process Reroute'}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>
        );
      })()}

      {/* Resolve Breakdown Modal */}
      {resolvingMachine && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Check className="w-5 h-5 text-emerald-600" />
              Resolve Breakdown — {resolvingMachine.machine.machine_name}
            </h3>

            <div className="bg-slate-50 border border-slate-200 rounded p-3 text-xs text-slate-700 space-y-1.5">
              <div><span className="font-semibold text-slate-800">Machine:</span> <span className="font-bold">{resolvingMachine.machine.machine_name}</span></div>
              <div><span className="font-semibold text-slate-800">Program:</span> {resolvingMachine.activeExecution?.program?.program_id || 'None'}</div>
              <div><span className="font-semibold text-slate-800">Current Execution:</span> <span className="font-semibold text-amber-700">{resolvingMachine.activeExecution?.execution?.status || 'None'}</span></div>
              <div><span className="font-semibold text-slate-800">Machine Status:</span> <span className="font-semibold text-red-700">{resolvingMachine.machine.status}</span></div>
            </div>

            <p className="text-xs text-gray-600">
              Confirming mechanical resolution will return <strong>{resolvingMachine.machine.machine_name}</strong> to <strong>IDLE</strong> and mark the breakdown record as RESOLVED.
            </p>

            <form onSubmit={handleResolve} className="space-y-3 text-xs">
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResolvingMachine(null)}
                  className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-emerald-600 text-white rounded hover:bg-emerald-700 text-sm font-semibold shadow-sm disabled:opacity-50"
                >
                  {submitting ? 'Resolving...' : 'Confirm Resolution'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BreakdownsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading workstation breakdowns...</div>}>
      <BreakdownsContent />
    </Suspense>
  );
}
