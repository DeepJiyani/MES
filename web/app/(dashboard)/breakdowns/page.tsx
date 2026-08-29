/* eslint-disable */
'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth/AuthContext';
import { planningSocket } from '@/lib/websocket/planning-socket';
import { ShieldAlert, Wrench, RefreshCw, CheckCircle2, AlertTriangle, ArrowRightCircle, Check } from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';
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

  const handleRestoreBreakdownForm = useCallback((restored: any) => {
    if (restored.isReportModalOpen) {
      setIsReportModalOpen(true);
      if (restored.reportForm) setReportForm(restored.reportForm);
    }
  }, []);

  const { navigateToCreate } = useFormStatePreservation({
    formKey: 'breakdowns_page',
    onRestore: handleRestoreBreakdownForm,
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
  } | null>(null);
  const [rerouteForm, setRerouteForm] = useState({
    backup_machine_id: '',
  });

  // Resolve Modal State
  const [resolvingMachine, setResolvingMachine] = useState<{
    machine: MachineItem;
    activeExecution?: any;
    breakdown?: any;
  } | null>(null);
  const [resolveBreakdownId, setResolveBreakdownId] = useState<string>('');

  const fetchBreakdownsData = useCallback(async () => {
    try {
      const [kanbanRes, breakdownsRes] = await Promise.all([
        api.get('/planning/kanban'),
        api.get('/breakdowns').catch(() => ({ data: [] })),
      ]);
      setBoard(kanbanRes.data);
      setBreakdownRecords(breakdownsRes.data || []);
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
    if (!reroutingMachine || !rerouteForm.backup_machine_id) {
      setMessage({ type: 'error', text: 'Select a valid backup machine.' });
      return;
    }

    if (!reroutingMachine.breakdown_id) {
      setMessage({ type: 'error', text: 'No active breakdown record found for this machine.' });
      return;
    }

    setSubmitting(true);
    try {
      await api.post(`/breakdowns/${reroutingMachine.breakdown_id}/reroute`, {
        backup_machine_id: rerouteForm.backup_machine_id,
      });

      setMessage({ type: 'success', text: 'Program execution rerouted to backup machine successfully!' });
      setReroutingMachine(null);
      setRerouteForm({ backup_machine_id: '' });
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
                            <div className="font-bold text-gray-900">Paused Program: {m.activeExecution.program.program_id}</div>
                            <div>Process: {m.activeExecution.process.process_name}</div>
                            <div>Assigned Meters: {m.activeExecution.program.assigned_shade_meters} m</div>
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
                              });
                              setRerouteForm({ backup_machine_id: '' });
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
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
                <select
                  required
                  value={reportForm.machine_id}
                  onChange={e => {
                    const machCol = board.machines.find(m => m.machine.id === e.target.value);
                    setReportForm({
                      ...reportForm,
                      machine_id: e.target.value,
                      program_step_id: machCol?.activeExecution?.step?.id || '',
                    });
                  }}
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900"
                >
                  <option value="">-- Choose Machine --</option>
                  {board.machines.map(m => (
                    <option key={m.machine.id} value={m.machine.id}>
                      {m.machine.machine_name} ({m.machine.machine_class}) {m.activeExecution ? `— Job: ${m.activeExecution.program.program_id}` : '(IDLE)'}
                    </option>
                  ))}
                </select>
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
      {reroutingMachine && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <ArrowRightCircle className="w-5 h-5 text-blue-600" />
              Reroute Halted Program
            </h3>

            <div className="bg-blue-50 border border-blue-200 rounded p-3 text-xs text-blue-900 space-y-1.5">
              <div><span className="font-semibold text-slate-700">Machine:</span> <span className="font-bold">{reroutingMachine.machine.machine_name}</span> ({reroutingMachine.machine.machine_class})</div>
              {reroutingMachine.program && (
                <div><span className="font-semibold text-slate-700">Program:</span> <span className="font-bold">{reroutingMachine.program.program_id}</span></div>
              )}
              {reroutingMachine.process && (
                <div><span className="font-semibold text-slate-700">Current Step:</span> <span className="font-semibold">{reroutingMachine.process.process_name}</span></div>
              )}
            </div>

            <form onSubmit={handleReroute} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Select Backup Machine *</label>
                <select
                  required
                  value={rerouteForm.backup_machine_id}
                  onChange={e => setRerouteForm({ backup_machine_id: e.target.value })}
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  <option value="">-- Choose Available Machine --</option>
                  {availableMachines
                    .filter(m => m.machine.machine_class === reroutingMachine.machine.machine_class)
                    .map(m => (
                      <option key={m.machine.id} value={m.machine.id}>
                        {m.machine.machine_name} ({m.machine.machine_class}) — IDLE
                      </option>
                    ))}
                </select>
                {availableMachines.filter(m => m.machine.machine_class === reroutingMachine.machine.machine_class).length === 0 && (
                  <p className="text-[11px] text-red-600 mt-1">No operational backup machines currently available in this class.</p>
                )}
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReroutingMachine(null)}
                  className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm font-semibold shadow-sm disabled:opacity-50"
                >
                  {submitting ? 'Rerouting...' : 'Confirm Reroute'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resolve Breakdown Modal */}
      {resolvingMachine && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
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
