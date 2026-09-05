/* eslint-disable */
'use client';

import { useState, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth/AuthContext';
import { planningSocket } from '@/lib/websocket/planning-socket';
import { CheckCircle2, AlertCircle, RefreshCw, ShieldAlert, Sparkles, ShieldCheck, PlayCircle, Plus, Check, XCircle } from 'lucide-react';

interface ProgramItem {
  id: string;
  program_id: string;
  assigned_shade_meters: string;
  expected_completion_date: string;
  priority: number;
  status: string;
  lot_id?: string;
  shade_split_id?: string;
  steps?: any[];
  qcRecord?: any;
  reworkRequest?: any;
}

interface ProcessItem {
  id: string;
  process_name: string;
  required_machine_class: string;
  is_active: boolean;
}

const DEFAULT_DEFECT_TYPES = [
  { value: 'STAIN', label: 'STAIN' },
  { value: 'SHADE_VARIATION', label: 'SHADE VARIATION / MISMATCH' },
  { value: 'TEAR', label: 'FABRIC TEAR / HOLE' },
  { value: 'TENSION_PULL', label: 'TENSION PULL / WRINKLE' },
  { value: 'OVER_DRYING', label: 'OVER-DRYING / BURNT' },
  { value: 'OTHER', label: 'OTHER DEFECT' },
];

export default function QCPage() {
  const { user } = useAuth();
  const [pendingPrograms, setPendingPrograms] = useState<ProgramItem[]>([]);
  const [heldPrograms, setHeldPrograms] = useState<ProgramItem[]>([]);
  const [processes, setProcesses] = useState<ProcessItem[]>([]);
  const [activeTab, setActiveTab] = useState<'pending' | 'quarantine'>('pending');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Defect Types Master State
  const [defectTypes, setDefectTypes] = useState<Array<{ value: string; label: string }>>(DEFAULT_DEFECT_TYPES);
  const [showAddDefectModal, setShowAddDefectModal] = useState(false);
  const [newDefectName, setNewDefectName] = useState('');
  const [newDefectError, setNewDefectError] = useState('');
  const [savingDefect, setSavingDefect] = useState(false);

  // Inspection Modal State
  const [inspectingProgram, setInspectingProgram] = useState<any | null>(null);
  const [qcForm, setQcForm] = useState({
    qc_status: 'PASS' as 'PASS' | 'HOLD' | 'FAIL',
    defect_type: 'STAIN',
    damaged_meters: '',
    remarks: '',
  });

  // Release Modal State
  const [releasingProgram, setReleasingProgram] = useState<any | null>(null);
  const [releaseQcRecordId, setReleaseQcRecordId] = useState<string>('');

  // Rework Modal State
  const [reworkProgram, setReworkProgram] = useState<any | null>(null);
  const [reworkForm, setReworkForm] = useState({
    qc_record_id: '',
    rework_type: 'RE_DYE',
    reason: '',
  });

  // Approve Rework Modal State
  const [approvingRework, setApprovingRework] = useState<any | null>(null);
  const [approveForm, setApproveForm] = useState<{
    rework_id: string;
    corrective_process_ids: string[];
    recipe_revision_no: number;
  }>({
    rework_id: '',
    corrective_process_ids: [],
    recipe_revision_no: 1,
  });

  const loadDefectTypes = useCallback(async () => {
    try {
      const res = await api.get('/qc/defect-types');
      if (Array.isArray(res.data) && res.data.length > 0) {
        const mapped = res.data.map((d: any) => {
          const typeName = d.type_name || d.name || d;
          const defaultMatch = DEFAULT_DEFECT_TYPES.find(
            (def) => def.value.toLowerCase() === typeName.toLowerCase()
          );
          return {
            value: typeName,
            label: defaultMatch ? defaultMatch.label : typeName,
          };
        });

        const existingValues = new Set(mapped.map((m: any) => m.value.toUpperCase()));
        const combined = [...mapped];
        for (const dt of DEFAULT_DEFECT_TYPES) {
          if (!existingValues.has(dt.value.toUpperCase())) {
            combined.push(dt);
          }
        }
        setDefectTypes(combined);
      }
    } catch {
      // Keep default list on error
    }
  }, []);

  const handleChangeDefectType = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (val === '__ADD_NEW__') {
      setNewDefectName('');
      setNewDefectError('');
      setShowAddDefectModal(true);
      return;
    }
    setQcForm((prev) => ({ ...prev, defect_type: val }));
  };

  const handleSaveNewDefect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDefectName.trim()) {
      setNewDefectError('Defect type name cannot be empty.');
      return;
    }

    setSavingDefect(true);
    setNewDefectError('');

    try {
      const res = await api.post('/qc/defect-types', {
        type_name: newDefectName.trim(),
      });
      const createdName = res.data?.type_name || newDefectName.trim();
      const newOption = { value: createdName, label: createdName };

      setDefectTypes((prev) => {
        const filtered = prev.filter(
          (p) => p.value.toLowerCase() !== createdName.toLowerCase()
        );
        return [...filtered, newOption];
      });

      // Auto-select the newly created defect type in qcForm while preserving all other form fields
      setQcForm((prev) => ({ ...prev, defect_type: createdName }));
      setShowAddDefectModal(false);
      setNewDefectName('');
    } catch (err: any) {
      if (err.response?.status === 409) {
        setNewDefectError(err.response.data?.message || `Defect type "${newDefectName.trim()}" already exists.`);
      } else if (err.response?.status === 400) {
        const msg = err.response.data?.message;
        setNewDefectError(Array.isArray(msg) ? msg.join(', ') : (msg || 'Validation failed.'));
      } else {
        setNewDefectError(err.response?.data?.message || 'Failed to save defect type.');
      }
    } finally {
      setSavingDefect(false);
    }
  };

  const handleCancelNewDefect = () => {
    setShowAddDefectModal(false);
    setNewDefectName('');
    setNewDefectError('');
  };

  const fetchQCData = useCallback(async () => {
    try {
      const [pendingFinalRes, pendingQcRes, holdRes, procRes, allQcRes, allReworkRes] = await Promise.all([
        api.get('/programs?status=FINAL_INSPECTION&all=true').catch(() => ({ data: [] })),
        api.get('/programs?status=PENDING_QC&all=true').catch(() => ({ data: [] })),
        api.get('/programs?status=QC_HOLD&all=true').catch(() => ({ data: [] })),
        api.get('/processes?all=true').catch(() => ({ data: [] })),
        api.get('/qc?all=true').catch(() => ({ data: [] })),
        api.get('/rework').catch(() => ({ data: [] })),
      ]);

      const getItems = (r: any) => (Array.isArray(r?.data) ? r.data : (r?.data?.data || []));
      const combinedPending = [...getItems(pendingFinalRes), ...getItems(pendingQcRes)];
      const uniquePending = Array.from(new Map(combinedPending.map((item: any) => [item.id, item])).values());
      setPendingPrograms(uniquePending as any);

      // Enrich held programs with their latest QC record and pending rework request
      const qcRecords = getItems(allQcRes);
      const reworkRequests = getItems(allReworkRes);

      const enrichedHeld = getItems(holdRes).map((prog: ProgramItem) => {
        const matchingQc = qcRecords.filter((q: any) => q.program_id === prog.id).pop();
        const matchingRework = reworkRequests.filter((r: any) => r.program_id === prog.id).pop();
        return {
          ...prog,
          qcRecord: matchingQc || null,
          reworkRequest: matchingRework || null,
        };
      });

      setHeldPrograms(enrichedHeld);
      setProcesses(getItems(procRes).filter((p: ProcessItem) => p.is_active));
    } catch (err: any) {
      console.error('Failed to load QC data', err);
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to load QC data' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchQCData();
    loadDefectTypes();

    planningSocket.connect();

    planningSocket.on('PROCESS_COMPLETED', fetchQCData);
    planningSocket.on('QC_PASS_RECORDED', fetchQCData);
    planningSocket.on('QC_HOLD', fetchQCData);
    planningSocket.on('QC_RELEASED', fetchQCData);
    planningSocket.on('REWORK_REQUESTED', fetchQCData);
    planningSocket.on('REWORK_APPROVED', fetchQCData);
    planningSocket.on('PROGRAM_READY_FOR_NEXT_STEP', fetchQCData);
    planningSocket.on('PROGRAM_FINAL_INSPECTION', fetchQCData);

    return () => {
      planningSocket.off('PROCESS_COMPLETED', fetchQCData);
      planningSocket.off('QC_PASS_RECORDED', fetchQCData);
      planningSocket.off('QC_HOLD', fetchQCData);
      planningSocket.off('QC_RELEASED', fetchQCData);
      planningSocket.off('REWORK_REQUESTED', fetchQCData);
      planningSocket.off('REWORK_APPROVED', fetchQCData);
      planningSocket.off('PROGRAM_READY_FOR_NEXT_STEP', fetchQCData);
      planningSocket.off('PROGRAM_FINAL_INSPECTION', fetchQCData);
    };
  }, [fetchQCData]);

  const handleOpenInspection = async (program: ProgramItem) => {
    try {
      const detailRes = await api.get(`/programs/${program.id}`);
      const fullProg = detailRes.data;

      // Find the completed step and query its execution ID
      let executionId: string | null = null;
      let outputMeters: number | undefined = undefined;

      if (fullProg.steps && fullProg.steps.length > 0) {
        const completedStep = fullProg.steps.filter((s: any) => s.status === 'COMPLETED').pop() || fullProg.steps[0];
        if (completedStep) {
          const execRes = await api.get(`/executions?program_step_id=${completedStep.id}`);
          if (execRes.data && execRes.data.length > 0) {
            const latestExec = execRes.data.filter((e: any) => e.status === 'COMPLETED').pop() || execRes.data[0];
            executionId = latestExec.id;
            outputMeters = latestExec.output_meters ? parseFloat(latestExec.output_meters) : undefined;
          }
        }
      }

      setInspectingProgram({
        ...fullProg,
        activeExecutionId: executionId,
        outputMeters,
      });

      setQcForm({
        qc_status: 'PASS',
        defect_type: 'STAIN',
        damaged_meters: '',
        remarks: '',
      });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to fetch program execution details' });
    }
  };

  const handleSubmitQC = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectingProgram) return;
    setSubmitting(true);
    setMessage(null);

    const executionId = inspectingProgram.activeExecutionId;
    if (!executionId) {
      setMessage({ type: 'error', text: 'Completed execution record ID not found for this program step.' });
      setSubmitting(false);
      return;
    }

    if (qcForm.qc_status === 'FAIL') {
      const damaged = parseFloat(qcForm.damaged_meters);
      if (isNaN(damaged) || damaged <= 0) {
        setMessage({ type: 'error', text: 'Damaged meters is required and must be > 0 for QC FAIL.' });
        setSubmitting(false);
        return;
      }
      if (inspectingProgram.outputMeters && damaged > inspectingProgram.outputMeters) {
        setMessage({ type: 'error', text: `Damaged meters cannot exceed output meters (${inspectingProgram.outputMeters}m).` });
        setSubmitting(false);
        return;
      }
    }

    try {
      await api.post('/qc', {
        program_id: inspectingProgram.id,
        process_execution_id: executionId,
        qc_status: qcForm.qc_status,
        defect_type: qcForm.qc_status === 'FAIL' ? qcForm.defect_type : undefined,
        damaged_meters: qcForm.qc_status === 'FAIL' ? parseFloat(qcForm.damaged_meters) : undefined,
        remarks: qcForm.remarks || undefined,
      });

      setMessage({
        type: 'success',
        text: `QC ${qcForm.qc_status} recorded successfully for program ${inspectingProgram.program_id}!`,
      });
      setInspectingProgram(null);
      await fetchQCData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to submit QC record' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReleaseHoldDirect = async (qcRecordId: string) => {
    if (!qcRecordId) {
      setMessage({ type: 'error', text: 'QC Record ID not found for release.' });
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/qc/${qcRecordId}/release`);
      setMessage({ type: 'success', text: 'QC Hold released successfully! Program advanced to next step.' });
      setReleasingProgram(null);
      await fetchQCData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to release QC hold' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReleaseHoldForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!releaseQcRecordId) {
      setMessage({ type: 'error', text: 'QC Record ID is required for release.' });
      return;
    }
    await handleReleaseHoldDirect(releaseQcRecordId);
  };

  const handleSubmitRework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reworkProgram || !reworkForm.qc_record_id) {
      setMessage({ type: 'error', text: 'Valid QC Record ID is required to initiate rework.' });
      return;
    }
    if (reworkForm.reason.length < 10) {
      setMessage({ type: 'error', text: 'Reason must be at least 10 characters.' });
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/rework', {
        program_id: reworkProgram.id,
        qc_record_id: reworkForm.qc_record_id,
        rework_type: reworkForm.rework_type,
        reason: reworkForm.reason,
      });
      setMessage({ type: 'success', text: 'Rework request submitted for Mill Master approval.' });
      setReworkProgram(null);
      setReworkForm({ qc_record_id: '', rework_type: 'RE_DYE', reason: '' });
      await fetchQCData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to create rework request' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveRework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveForm.rework_id || approveForm.corrective_process_ids.length === 0) {
      setMessage({ type: 'error', text: 'Select at least one corrective process to inject.' });
      return;
    }

    setSubmitting(true);
    try {
      await api.post(`/rework/${approveForm.rework_id}/approve`, {
        corrective_process_ids: approveForm.corrective_process_ids,
        recipe_revision_no: approveForm.recipe_revision_no || 1,
      });
      setMessage({ type: 'success', text: 'Rework approved! Corrective steps injected into production.' });
      setApprovingRework(null);
      setApproveForm({ rework_id: '', corrective_process_ids: [], recipe_revision_no: 1 });
      await fetchQCData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to approve rework' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRejectRework = async (reworkId: string) => {
    if (!confirm('Are you sure you want to reject this rework request?')) return;
    setSubmitting(true);
    try {
      await api.post(`/rework/${reworkId}/reject`);
      setMessage({ type: 'success', text: 'Rework request rejected.' });
      await fetchQCData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to reject rework' });
    } finally {
      setSubmitting(false);
    }
  };

  const isMillMaster = user?.role === 'MILL_MASTER';
  const isInspectorOrMaster = isMillMaster || user?.role === 'PRODUCTION_PLANNER';

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-emerald-600" />
            Quality Control & Quarantine Board
          </h1>
          <p className="text-sm text-gray-600">Inspect completed production runs, quarantine defects, release holds, and manage rework workflows.</p>
        </div>
        <button
          onClick={fetchQCData}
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
            {message.type === 'success' ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <AlertCircle className="w-5 h-5 text-red-600" />}
            <span>{message.text}</span>
          </div>
          <button onClick={() => setMessage(null)} className="text-gray-400 hover:text-gray-600 font-bold ml-4">✕</button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-gray-200">
        <button
          onClick={() => setActiveTab('pending')}
          className={`py-3 px-6 text-sm font-semibold border-b-2 transition flex items-center gap-2 ${
            activeTab === 'pending'
              ? 'border-blue-600 text-blue-600 bg-blue-50/50'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          Pending Inspection
          <span className="ml-1.5 px-2 py-0.5 text-xs rounded-full bg-blue-100 text-blue-800 font-bold">
            {pendingPrograms.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('quarantine')}
          className={`py-3 px-6 text-sm font-semibold border-b-2 transition flex items-center gap-2 ${
            activeTab === 'quarantine'
              ? 'border-amber-600 text-amber-600 bg-amber-50/50'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          Quarantine & QC Hold
          <span className="ml-1.5 px-2 py-0.5 text-xs rounded-full bg-amber-100 text-amber-800 font-bold">
            {heldPrograms.length}
          </span>
        </button>
      </div>

      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-28 bg-gray-200 rounded-lg"></div>
          <div className="h-28 bg-gray-200 rounded-lg"></div>
        </div>
      ) : activeTab === 'pending' ? (
        /* Tab 1: PENDING_QC Queue */
        pendingPrograms.length === 0 ? (
          <div className="bg-white border border-dashed border-gray-300 rounded-xl p-12 text-center text-gray-500 space-y-3">
            <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-500" />
            <h3 className="text-lg font-semibold text-gray-800">All Completed Runs Inspected</h3>
            <p className="text-sm text-gray-500 max-w-md mx-auto">
              No programs are currently waiting in PENDING_QC. When operators complete workstation runs, batches will appear here for inspection.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {pendingPrograms.map(prog => (
              <div key={prog.id} className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-4 flex flex-col justify-between hover:border-blue-300 transition">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-base font-bold text-gray-900">{prog.program_id}</span>
                    <span className="text-xs px-2.5 py-0.5 rounded font-bold bg-blue-100 text-blue-800 uppercase">
                      PENDING_QC
                    </span>
                  </div>

                  <div className="text-xs text-gray-600 space-y-1">
                    <div><span className="font-semibold text-gray-700">Assigned Quantity:</span> {prog.assigned_shade_meters} m</div>
                    <div><span className="font-semibold text-gray-700">Priority:</span> {prog.priority ?? 0}</div>
                    <div><span className="font-semibold text-gray-700">Due Date:</span> {prog.expected_completion_date ? new Date(prog.expected_completion_date).toLocaleDateString() : 'N/A'}</div>
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
                  <span className="text-xs text-gray-400 font-mono">ID: {prog.id.substring(0, 8)}...</span>
                  {isInspectorOrMaster && (
                    <button
                      onClick={() => handleOpenInspection(prog)}
                      className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-sm transition"
                    >
                      <Sparkles className="w-4 h-4 mr-1.5" />
                      Inspect Batch
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* Tab 2: QC_HOLD & Quarantine */
        heldPrograms.length === 0 ? (
          <div className="bg-white border border-dashed border-gray-300 rounded-xl p-12 text-center text-gray-500 space-y-3">
            <ShieldCheck className="w-12 h-12 mx-auto text-emerald-500" />
            <h3 className="text-lg font-semibold text-gray-800">Zero Quarantined Batches</h3>
            <p className="text-sm text-gray-500 max-w-md mx-auto">
              No programs are currently on QC_HOLD. Any batches placed on hold or failed during inspection will appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {heldPrograms.map(prog => {
              const isFail = prog.qcRecord?.status === 'FAIL';
              const isHold = prog.qcRecord?.status === 'HOLD';
              const hasPendingRework = prog.reworkRequest?.status === 'PENDING_APPROVAL';

              return (
                <div key={prog.id} className={`bg-white border-2 rounded-xl p-5 shadow-sm space-y-4 flex flex-col justify-between ${
                  isFail ? 'border-red-400' : 'border-amber-300'
                }`}>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-base font-bold text-gray-900">{prog.program_id}</span>
                      <div className="flex items-center gap-1.5">
                        {isFail ? (
                          <span className="text-xs px-2.5 py-0.5 rounded font-bold bg-red-100 text-red-800 uppercase border border-red-300">
                            QC FAIL (DEFECT)
                          </span>
                        ) : (
                          <span className="text-xs px-2.5 py-0.5 rounded font-bold bg-amber-100 text-amber-800 uppercase border border-amber-300">
                            QC HOLD
                          </span>
                        )}
                      </div>
                    </div>

                    {isFail ? (
                      <div className="text-xs text-red-900 bg-red-50 p-3 rounded-lg border border-red-200 space-y-1">
                        <div className="font-bold flex items-center gap-1 text-red-800">
                          <AlertCircle className="w-4 h-4" />
                          Physical Defect Recorded: {prog.qcRecord?.defect_type || 'DAMAGE'}
                        </div>
                        <div>Damaged Meters: <strong>{prog.qcRecord?.damaged_meters || '0'} m</strong></div>
                        {prog.qcRecord?.remarks && <div>Remarks: <em>{prog.qcRecord.remarks}</em></div>}
                        <p className="text-[11px] text-red-700 mt-1">
                          Defective output cannot be released directly by policy and must proceed through the corrective Rework pipeline.
                        </p>
                      </div>
                    ) : (
                      <div className="text-xs text-amber-900 bg-amber-50 p-3 rounded-lg border border-amber-200 space-y-1">
                        <div className="font-bold text-amber-800">Quarantine Status: Review Hold</div>
                        {prog.qcRecord?.remarks && <div>Remarks: <em>{prog.qcRecord.remarks}</em></div>}
                        <p className="text-[11px] text-amber-700 mt-1">
                          This batch is held for supervisor evaluation. The Mill Master may release the hold directly, or request corrective rework.
                        </p>
                      </div>
                    )}

                    {hasPendingRework && (
                      <div className="text-xs bg-purple-50 p-2.5 rounded-lg border border-purple-200 text-purple-900 space-y-1">
                        <div className="font-bold text-purple-800">Rework Request Pending Approval</div>
                        <div>Type: <strong>{prog.reworkRequest?.rework_type}</strong></div>
                        <div>Reason: {prog.reworkRequest?.reason}</div>
                      </div>
                    )}

                    <div className="text-xs text-gray-600 space-y-1 pt-1">
                      <div><span className="font-semibold text-gray-700">Quantity:</span> {prog.assigned_shade_meters} m</div>
                      {prog.qcRecord && (
                        <div className="font-mono text-gray-400 text-[11px]">QC Record ID: {prog.qcRecord.id}</div>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-gray-200 flex flex-wrap gap-2 justify-end">
                    {/* Mill Master direct release ONLY for HOLD (never for FAIL) */}
                    {isMillMaster && !isFail && (
                      <button
                        onClick={() => {
                          if (prog.qcRecord?.id) {
                            handleReleaseHoldDirect(prog.qcRecord.id);
                          } else {
                            setReleasingProgram(prog);
                            setReleaseQcRecordId('');
                          }
                        }}
                        disabled={submitting}
                        className="inline-flex items-center px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded shadow-sm transition disabled:opacity-50"
                      >
                        <PlayCircle className="w-4 h-4 mr-1" />
                        Release Hold (MM)
                      </button>
                    )}

                    {/* Create Rework Request button */}
                    {!hasPendingRework && (
                      <button
                        onClick={() => {
                          setReworkProgram(prog);
                          setReworkForm({
                            qc_record_id: prog.qcRecord?.id || '',
                            rework_type: 'RE_DYE',
                            reason: '',
                          });
                        }}
                        className="inline-flex items-center px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded shadow-sm transition"
                      >
                        <Plus className="w-4 h-4 mr-1" />
                        Create Rework Request
                      </button>
                    )}

                    {/* Mill Master Approve & Reject Rework buttons */}
                    {isMillMaster && hasPendingRework && (
                      <>
                        <button
                          onClick={() => {
                            setApprovingRework(prog);
                            setApproveForm({
                              rework_id: prog.reworkRequest.id,
                              corrective_process_ids: [],
                              recipe_revision_no: 1,
                            });
                          }}
                          className="inline-flex items-center px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold rounded shadow-sm transition"
                        >
                          <Check className="w-4 h-4 mr-1" />
                          Approve Rework
                        </button>

                        <button
                          onClick={() => handleRejectRework(prog.reworkRequest.id)}
                          disabled={submitting}
                          className="inline-flex items-center px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded shadow-sm transition disabled:opacity-50"
                        >
                          <XCircle className="w-4 h-4 mr-1" />
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* QC Inspection Modal */}
      {inspectingProgram && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-blue-600" />
                QC Inspection — {inspectingProgram.program_id}
              </h3>
              <button onClick={() => setInspectingProgram(null)} className="text-gray-400 hover:text-gray-600 font-bold">✕</button>
            </div>

            <form onSubmit={handleSubmitQC} className="space-y-4 text-xs">
              {/* Verdict radio options */}
              <div>
                <label className="block font-semibold text-gray-700 mb-2">Inspection Verdict</label>
                <div className="grid grid-cols-3 gap-3">
                  <label className={`border rounded-lg p-3 text-center cursor-pointer transition ${
                    qcForm.qc_status === 'PASS' ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-bold' : 'border-gray-200 text-gray-700'
                  }`}>
                    <input
                      type="radio"
                      name="qc_status"
                      value="PASS"
                      checked={qcForm.qc_status === 'PASS'}
                      onChange={() => setQcForm({ ...qcForm, qc_status: 'PASS' })}
                      className="sr-only"
                    />
                    PASS
                  </label>

                  <label className={`border rounded-lg p-3 text-center cursor-pointer transition ${
                    qcForm.qc_status === 'HOLD' ? 'border-amber-600 bg-amber-50 text-amber-900 font-bold' : 'border-gray-200 text-gray-700'
                  }`}>
                    <input
                      type="radio"
                      name="qc_status"
                      value="HOLD"
                      checked={qcForm.qc_status === 'HOLD'}
                      onChange={() => setQcForm({ ...qcForm, qc_status: 'HOLD' })}
                      className="sr-only"
                    />
                    HOLD
                  </label>

                  <label className={`border rounded-lg p-3 text-center cursor-pointer transition ${
                    qcForm.qc_status === 'FAIL' ? 'border-red-600 bg-red-50 text-red-900 font-bold' : 'border-gray-200 text-gray-700'
                  }`}>
                    <input
                      type="radio"
                      name="qc_status"
                      value="FAIL"
                      checked={qcForm.qc_status === 'FAIL'}
                      onChange={() => setQcForm({ ...qcForm, qc_status: 'FAIL' })}
                      className="sr-only"
                    />
                    FAIL
                  </label>
                </div>
              </div>

              {/* Conditional FAIL Fields */}
              {qcForm.qc_status === 'FAIL' && (
                <div className="p-3 bg-red-50 rounded-lg border border-red-200 space-y-3">
                  <p className="text-[11px] text-red-800 font-medium">
                    QC FAIL documents physical defect / damage. Defect records cannot be released directly and must enter the Rework workflow.
                  </p>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      Defect Type <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={qcForm.defect_type}
                      onChange={handleChangeDefectType}
                      className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900 focus:ring-blue-500 focus:border-blue-500"
                    >
                      {defectTypes.map((dt) => (
                        <option key={dt.value} value={dt.value}>
                          {dt.label}
                        </option>
                      ))}
                      <option value="__ADD_NEW__" className="text-blue-600 font-semibold bg-blue-50">
                        + Add New Defect Type
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      Damaged Meters <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      step="0.001"
                      min="0.001"
                      required
                      value={qcForm.damaged_meters}
                      onChange={e => setQcForm({ ...qcForm, damaged_meters: e.target.value })}
                      placeholder="e.g. 45.0"
                      className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900"
                    />
                    {inspectingProgram.outputMeters && (
                      <p className="text-[11px] text-gray-500 mt-0.5">Max output meters: {inspectingProgram.outputMeters} m</p>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Remarks / Inspection Notes</label>
                <textarea
                  rows={3}
                  value={qcForm.remarks}
                  onChange={e => setQcForm({ ...qcForm, remarks: e.target.value })}
                  placeholder="Optional observations on color density, finish, handle, or lab comparison..."
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInspectingProgram(null)}
                  className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-semibold shadow-sm transition disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Record QC Verdict'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Release Hold Manual Modal */}
      {releasingProgram && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <PlayCircle className="w-5 h-5 text-emerald-600" />
              Release QC Hold — {releasingProgram.program_id}
            </h3>

            <p className="text-xs text-gray-600">
              Only HOLD records can be released directly by the Mill Master. If the batch was flagged as FAIL, the system will reject direct release.
            </p>

            <form onSubmit={handleReleaseHoldForm} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">QC Record ID (UUID)</label>
                <input
                  type="text"
                  required
                  value={releaseQcRecordId}
                  onChange={e => setReleaseQcRecordId(e.target.value)}
                  placeholder="Paste QC Record UUID"
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900 font-mono"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReleasingProgram(null)}
                  className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-emerald-600 text-white rounded hover:bg-emerald-700 text-sm font-semibold shadow-sm"
                >
                  {submitting ? 'Releasing...' : 'Confirm Release'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Rework Modal */}
      {reworkProgram && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Plus className="w-5 h-5 text-indigo-600" />
              Request Rework — {reworkProgram.program_id}
            </h3>

            <form onSubmit={handleSubmitRework} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">QC Record ID (UUID)</label>
                <input
                  type="text"
                  required
                  value={reworkForm.qc_record_id}
                  onChange={e => setReworkForm({ ...reworkForm, qc_record_id: e.target.value })}
                  placeholder="Enter QC record UUID"
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Rework Type</label>
                <select
                  value={reworkForm.rework_type}
                  onChange={e => setReworkForm({ ...reworkForm, rework_type: e.target.value })}
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900"
                >
                  <option value="RE_DYE">RE-DYE</option>
                  <option value="STRIP_AND_RE_DYE">STRIP AND RE-DYE</option>
                  <option value="CORRECTIVE_WASH">CORRECTIVE WASH</option>
                  <option value="RE_FINISH">RE-FINISH / STENTER PASS</option>
                  <option value="OTHER">OTHER CORRECTIVE ACTION</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Reason (min 10 characters)</label>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  value={reworkForm.reason}
                  onChange={e => setReworkForm({ ...reworkForm, reason: e.target.value })}
                  placeholder="Detailed justification for corrective processing..."
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReworkProgram(null)}
                  className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700 text-sm font-semibold shadow-sm"
                >
                  {submitting ? 'Submitting...' : 'Submit Rework Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Approve Rework Modal */}
      {approvingRework && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Check className="w-5 h-5 text-purple-600" />
              Approve Rework & Inject Steps — {approvingRework.program_id}
            </h3>

            <form onSubmit={handleApproveRework} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Rework Request ID (UUID)</label>
                <input
                  type="text"
                  required
                  value={approveForm.rework_id}
                  onChange={e => setApproveForm({ ...approveForm, rework_id: e.target.value })}
                  placeholder="Enter Rework Request UUID"
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Select Corrective Processes (in sequence order)</label>
                <div className="max-h-48 overflow-y-auto border border-gray-200 rounded p-2 space-y-1.5">
                  {processes.map(proc => {
                    const isChecked = approveForm.corrective_process_ids.includes(proc.id);
                    return (
                      <label key={proc.id} className="flex items-center gap-2 p-1.5 hover:bg-gray-50 rounded cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={e => {
                            if (e.target.checked) {
                              setApproveForm({ ...approveForm, corrective_process_ids: [...approveForm.corrective_process_ids, proc.id] });
                            } else {
                              setApproveForm({ ...approveForm, corrective_process_ids: approveForm.corrective_process_ids.filter(id => id !== proc.id) });
                            }
                          }}
                          className="rounded text-purple-600 focus:ring-purple-500"
                        />
                        <span className="text-xs text-gray-800">{proc.process_name}</span>
                        <span className="text-[10px] text-gray-400 font-mono">({proc.required_machine_class})</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setApprovingRework(null)}
                  className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-purple-600 text-white rounded hover:bg-purple-700 text-sm font-semibold shadow-sm"
                >
                  {submitting ? 'Injecting...' : 'Approve & Inject Steps'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Defect Type Modal */}
      {showAddDefectModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-slate-900">New Defect Type</h2>
              <button
                type="button"
                onClick={handleCancelNewDefect}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 rounded transition"
              >
                ✕
              </button>
            </div>

            {newDefectError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
                {newDefectError}
              </div>
            )}

            <form onSubmit={handleSaveNewDefect} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Defect Type Name *
                </label>
                <input
                  type="text"
                  value={newDefectName}
                  onChange={(e) => setNewDefectName(e.target.value)}
                  placeholder="e.g. Abrasion Mark"
                  autoFocus
                  required
                  className="w-full border border-slate-300 text-slate-900 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-xs"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Saved directly to master data and automatically selected.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCancelNewDefect}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-lg border border-slate-300 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDefect || !newDefectName.trim()}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg shadow-xs transition disabled:opacity-50"
                >
                  {savingDefect ? 'Saving...' : 'Save Defect Type'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
