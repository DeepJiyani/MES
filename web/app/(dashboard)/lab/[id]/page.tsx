/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/AuthContext';

export default function LabTrialDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const { user } = useAuth();

  const [trial, setTrial] = useState<any>(null);
  const [processes, setProcesses] = useState<any[]>([]);
  const [chemicals, setChemicals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Modals state
  const [showStepModal, setShowStepModal] = useState(false);
  const [showChemicalModal, setShowChemicalModal] = useState(false);
  const [activeStepId, setActiveStepId] = useState('');

  // Step Form state
  const [sequenceNo, setSequenceNo] = useState('1');
  const [selectedProcessId, setSelectedProcessId] = useState('');
  const [temperatureTarget, setTemperatureTarget] = useState('');
  const [rampRate, setRampRate] = useState('');
  const [dwellTime, setDwellTime] = useState('');
  const [stepSubmitting, setStepSubmitting] = useState(false);
  const [stepError, setStepError] = useState('');

  // Chemical Form state
  const [selectedChemicalId, setSelectedChemicalId] = useState('');
  const [dosage, setDosage] = useState('');
  const [unit, setUnit] = useState('g/L');
  const [chemSubmitting, setChemSubmitting] = useState(false);
  const [chemError, setChemError] = useState('');

  // Approval/Rejection state
  const [approvalSubmitting, setApprovalSubmitting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);

  const isMillMaster = user && user.role === 'MILL_MASTER';
  const isPending = trial && trial.status === 'PENDING';
  const canEdit = user && ['MILL_MASTER', 'LAB_ASSISTANT'].includes(user.role) && isPending;

  const fetchTrialData = () => {
    setLoading(true);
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
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (id) {
      fetchTrialData();
      api.get('/processes').then((res: any) => setProcesses(res.data.filter((p: any) => p.is_active !== false))).catch(() => {});
      api.get('/chemicals').then((res: any) => setChemicals(res.data.filter((c: any) => c.is_active !== false))).catch(() => {});
    }
  }, [id]);

  const handleAddStep = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepSubmitting(true);
    setStepError('');

    try {
      await api.post(`/lab-trials/${id}/steps`, {
        sequence_no: parseInt(sequenceNo, 10),
        process_id: selectedProcessId,
        temperature_target: temperatureTarget || undefined,
        ramp_rate: rampRate || undefined,
        dwell_time: dwellTime || undefined,
      });

      setShowStepModal(false);
      setSelectedProcessId('');
      setTemperatureTarget('');
      setRampRate('');
      setDwellTime('');
      fetchTrialData();
    } catch (err: any) {
      setStepError(err.response?.data?.message || 'Failed to add process step');
    } finally {
      setStepSubmitting(false);
    }
  };

  const handleOpenChemicalModal = (stepId: string) => {
    setActiveStepId(stepId);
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
      fetchTrialData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to remove step');
    }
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

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading lab trial details...</div>;
  }

  if (error || !trial) {
    return (
      <div className="p-6">
        <div className="p-4 bg-red-50 text-red-700 rounded border border-red-200 mb-4">{error || 'Trial not found'}</div>
        <Link href="/lab" className="text-blue-600 hover:underline">← Back to Lab Trials</Link>
      </div>
    );
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED': return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'REJECTED': return 'bg-red-100 text-red-800 border-red-300';
      default: return 'bg-amber-100 text-amber-800 border-amber-300';
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900 font-mono">{trial.lab_process_id}</h1>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusBadge(trial.status)}`}>
              {trial.status}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">Target Shade: <span className="font-bold text-slate-800">{trial.target_color}</span></p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/lab" className="text-sm text-slate-600 hover:text-slate-900 font-medium">
            ← Back to Lab Trials
          </Link>
        </div>
      </div>

      {actionSuccess && <div className="p-4 bg-emerald-50 text-emerald-800 rounded border border-emerald-200 font-semibold">{actionSuccess}</div>}
      {error && <div className="p-4 bg-red-50 text-red-700 rounded border border-red-200">{error}</div>}

      {/* Trial Overview Card */}
      <div className="bg-white rounded-lg shadow border border-slate-200 p-6 grid grid-cols-2 md:grid-cols-4 gap-6">
        <div>
          <span className="text-xs uppercase font-semibold text-slate-400">Target Shade</span>
          <p className="text-base font-bold text-slate-900 mt-1">{trial.target_color}</p>
        </div>
        <div>
          <span className="text-xs uppercase font-semibold text-slate-400">Color Density</span>
          <p className="text-base font-bold text-purple-700 mt-1">{trial.color_density_percent}%</p>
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

      {/* Mill Master Approval Action Panel */}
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

      {/* Process Steps & Chemicals Builder */}
      <div className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-6">
        <div className="flex justify-between items-center border-b pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Process Route Sequence ({trial.steps?.length || 0} Steps)</h2>
            <p className="text-xs text-slate-500">Ordered unit operations with temperature targets and chemical dosings</p>
          </div>
          {canEdit && (
            <button
              onClick={() => setShowStepModal(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded text-sm font-semibold hover:bg-blue-700 transition"
            >
              + Add Process Step
            </button>
          )}
        </div>

        {!trial.steps || trial.steps.length === 0 ? (
          <p className="text-sm text-slate-400 py-8 text-center">No process steps defined for this trial yet.</p>
        ) : (
          <div className="space-y-4">
            {trial.steps.map((step: any, idx: number) => (
              <div key={step.id} className="border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-3">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold">
                      {step.sequence_no || idx + 1}
                    </span>
                    <span className="font-bold text-slate-900 text-base">Step {step.sequence_no}: {step.process_id}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    {canEdit && (
                      <>
                        <button
                          onClick={() => handleOpenChemicalModal(step.id)}
                          className="px-3 py-1 bg-purple-600 text-white rounded text-xs font-semibold hover:bg-purple-700 transition"
                        >
                          + Add Chemical
                        </button>
                        <button
                          onClick={() => handleRemoveStep(step.id)}
                          className="text-xs text-red-600 hover:text-red-800 font-semibold"
                        >
                          Remove Step
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Step Parameters */}
                <div className="grid grid-cols-3 gap-4 text-xs bg-white p-3 rounded border border-slate-200 text-slate-700">
                  <div>Temp Target: <span className="font-semibold text-slate-900">{step.temperature_target ? `${step.temperature_target} °C` : 'N/A'}</span></div>
                  <div>Ramp Rate: <span className="font-semibold text-slate-900">{step.ramp_rate ? `${step.ramp_rate} °C/min` : 'N/A'}</span></div>
                  <div>Dwell Time: <span className="font-semibold text-slate-900">{step.dwell_time ? `${step.dwell_time} min` : 'N/A'}</span></div>
                </div>

                {/* Chemical Dosings Sub-list */}
                {step.chemicals && step.chemicals.length > 0 && (
                  <div className="pl-4 border-l-2 border-purple-300 space-y-1 text-xs">
                    <span className="font-semibold text-purple-900 uppercase">Chemical Dosing:</span>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {step.chemicals.map((c: any) => (
                        <span key={c.id} className="bg-purple-100 text-purple-900 px-2.5 py-1 rounded font-semibold border border-purple-200">
                          {c.chemical_id} — <span className="font-mono text-purple-700">{c.dosage} {c.unit}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: Add Step */}
      {showStepModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Add Process Step</h3>
            {stepError && <div className="p-3 bg-red-50 text-red-700 text-sm rounded">{stepError}</div>}

            <form onSubmit={handleAddStep} className="space-y-4">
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Process Unit Operation *</label>
                <select
                  value={selectedProcessId}
                  onChange={(e) => setSelectedProcessId(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm bg-white"
                >
                  <option value="">Select Process</option>
                  {processes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.process_name} ({p.process_code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Temp (°C)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 90"
                    value={temperatureTarget}
                    onChange={(e) => setTemperatureTarget(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ramp (°C/min)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 2.0"
                    value={rampRate}
                    onChange={(e) => setRampRate(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Dwell (min)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 30"
                    value={dwellTime}
                    onChange={(e) => setDwellTime(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowStepModal(false)}
                  className="px-3 py-1.5 border text-slate-700 rounded text-sm hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={stepSubmitting}
                  className="px-4 py-1.5 bg-blue-600 text-white rounded text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
                >
                  {stepSubmitting ? 'Adding...' : 'Add Step'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Chemical */}
      {showChemicalModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Add Chemical Dosing</h3>
            {chemError && <div className="p-3 bg-red-50 text-red-700 text-sm rounded">{chemError}</div>}

            <form onSubmit={handleAddChemical} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Chemical Master *</label>
                <select
                  value={selectedChemicalId}
                  onChange={(e) => setSelectedChemicalId(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm bg-white"
                >
                  <option value="">Select Chemical</option>
                  {chemicals.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.chemical_name} ({c.chemical_code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Dosage Amount *</label>
                  <input
                    type="number"
                    step="0.001"
                    placeholder="e.g. 5.000"
                    value={dosage}
                    onChange={(e) => setDosage(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Dosing Unit *</label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm bg-white"
                  >
                    <option value="g/L">g/L</option>
                    <option value="%">%</option>
                    <option value="kg">kg</option>
                    <option value="mL">mL</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowChemicalModal(false)}
                  className="px-3 py-1.5 border text-slate-700 rounded text-sm hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={chemSubmitting}
                  className="px-4 py-1.5 bg-purple-600 text-white rounded text-sm font-medium hover:bg-purple-700 disabled:opacity-50"
                >
                  {chemSubmitting ? 'Adding...' : 'Add Chemical'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Reject Reason */}
      {showRejectModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Reject Lab Trial</h3>
            <p className="text-xs text-slate-500">Provide an optional reason for rejecting this lab trial.</p>

            <form onSubmit={handleReject} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Rejection Reason</label>
                <textarea
                  rows={3}
                  placeholder="e.g. Chemical dosage out of tolerance window"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowRejectModal(false)}
                  className="px-3 py-1.5 border text-slate-700 rounded text-sm hover:bg-slate-50"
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
    </div>
  );
}
