/* eslint-disable */
'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth/AuthContext';
import { planningSocket } from '@/lib/websocket/planning-socket';
import { Package, FlaskConical, RefreshCw, CheckCircle2, AlertTriangle, ArrowDownRight, ArrowUpRight, Plus, Check } from 'lucide-react';
import { AddNewButton } from '@/components/ui/AddNewButton';
import { useFormStatePreservation } from '@/lib/hooks/useFormStatePreservation';
import { Pagination } from '@/components/ui/Pagination';

interface PendingRequestItem {
  id: string;
  chemical_id: string;
  transaction_type: string;
  quantity: string;
  unit: string;
  program_step_id: string;
  execution_id: string;
  requested_by: string;
  created_at: string;
}

interface TransactionItem {
  id: string;
  chemical_id: string;
  transaction_type: 'RECEIVE' | 'RETURN' | 'REQUEST' | 'ISSUE' | 'ADJUSTMENT';
  quantity: string;
  unit: string;
  program_step_id?: string;
  execution_id?: string;
  requested_by?: string;
  fulfilled_by?: string;
  created_at: string;
}

interface ChemicalMaster {
  id: string;
  chemical_code: string;
  chemical_name: string;
  unit: string;
  is_active: boolean;
}

function StoreContent() {
  const { user } = useAuth();
  const [pendingRequests, setPendingRequests] = useState<PendingRequestItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [txPage, setTxPage] = useState(1);
  const [txPageSize, setTxPageSize] = useState(25);
  const [txTotal, setTxTotal] = useState(0);
  const [txTotalPages, setTxTotalPages] = useState(1);

  const [chemicals, setChemicals] = useState<ChemicalMaster[]>([]);
  const [activeExecutions, setActiveExecutions] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'pending' | 'transactions'>('pending');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // New Chemical Request Modal State
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [requestForm, setRequestForm] = useState({
    chemical_id: '',
    quantity: '',
    unit: 'KG',
    execution_id: '',
    program_step_id: '',
  });

  // Fulfill Modal State
  const [fulfillingRequest, setFulfillingRequest] = useState<PendingRequestItem | null>(null);
  const [fulfillForm, setFulfillForm] = useState({
    quantity: '',
  });

  const handleRestoreStoreForm = useCallback((restored: any) => {
    if (restored.isRequestModalOpen) {
      setIsRequestModalOpen(true);
      if (restored.requestForm) setRequestForm(restored.requestForm);
    }
  }, []);

  const { navigateToCreate } = useFormStatePreservation({
    formKey: 'store_inventory_page',
    onRestore: handleRestoreStoreForm,
  });

  const fetchStoreData = useCallback(async () => {
    try {
      const [pendingRes, txRes, chemRes, kanbanRes] = await Promise.all([
        api.get('/store/pending'),
        api.get('/store/transactions', { params: { page: txPage, pageSize: txPageSize } }),
        api.get('/chemicals?all=true').catch(() => ({ data: [] })),
        api.get('/planning/kanban').catch(() => ({ data: { machines: [] } })),
      ]);

      setPendingRequests(pendingRes.data || []);
      if (txRes.data && Array.isArray(txRes.data.data)) {
        setTransactions(txRes.data.data);
        setTxTotal(txRes.data.total);
        setTxTotalPages(txRes.data.totalPages);
      } else if (Array.isArray(txRes.data)) {
        setTransactions(txRes.data);
        setTxTotal(txRes.data.length);
        setTxTotalPages(1);
      }
      const rawChems = Array.isArray(chemRes.data) ? chemRes.data : (chemRes.data?.data || []);
      const activeChems = rawChems.filter((c: ChemicalMaster) => c.is_active);
      setChemicals(activeChems);

      // Collect active in-progress executions for the request modal
      const inProgress: any[] = [];
      if (kanbanRes.data?.machines) {
        for (const col of kanbanRes.data.machines) {
          if (col.activeExecution && col.activeExecution.execution.status === 'IN_PROGRESS') {
            inProgress.push({
              execution: col.activeExecution.execution,
              step: col.activeExecution.step,
              program: col.activeExecution.program,
              machine: col.machine,
              process: col.activeExecution.process,
            });
          }
        }
      }
      setActiveExecutions(inProgress);

      if (activeChems.length > 0) {
        setRequestForm(prev => ({
          ...prev,
          chemical_id: prev.chemical_id || activeChems[0].id,
          unit: prev.unit || activeChems[0].unit || 'KG',
        }));
      }
      if (inProgress.length > 0) {
        setRequestForm(prev => ({
          ...prev,
          execution_id: prev.execution_id || inProgress[0].execution.id,
          program_step_id: prev.program_step_id || inProgress[0].step.id,
        }));
      }
    } catch (err: any) {
      console.error('Failed to load store data', err);
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to load store requisitions' });
    } finally {
      setLoading(false);
    }
  }, [txPage, txPageSize]);

  useEffect(() => {
    fetchStoreData();

    planningSocket.connect();

    planningSocket.on('CHEMICAL_REQUESTED', fetchStoreData);
    planningSocket.on('PROCESS_STARTED', fetchStoreData);
    planningSocket.on('PROCESS_COMPLETED', fetchStoreData);

    return () => {
      planningSocket.off('CHEMICAL_REQUESTED', fetchStoreData);
      planningSocket.off('PROCESS_STARTED', fetchStoreData);
      planningSocket.off('PROCESS_COMPLETED', fetchStoreData);
    };
  }, [fetchStoreData]);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestForm.chemical_id || !requestForm.execution_id || !requestForm.program_step_id) {
      setMessage({ type: 'error', text: 'Select chemical and an in-progress workstation execution.' });
      return;
    }
    const qty = parseFloat(requestForm.quantity);
    if (isNaN(qty) || qty <= 0) {
      setMessage({ type: 'error', text: 'Quantity must be greater than 0.' });
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/store/request', {
        chemical_id: requestForm.chemical_id,
        quantity: qty,
        unit: requestForm.unit,
        execution_id: requestForm.execution_id,
        program_step_id: requestForm.program_step_id,
      });

      setMessage({ type: 'success', text: 'Chemical requisition submitted successfully.' });
      setIsRequestModalOpen(false);
      setRequestForm(prev => ({ ...prev, quantity: '' }));
      await fetchStoreData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to submit requisition' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleFulfillRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fulfillingRequest) return;
    const qty = parseFloat(fulfillForm.quantity);
    if (isNaN(qty) || qty <= 0) {
      setMessage({ type: 'error', text: 'Fulfillment quantity must be greater than 0.' });
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/store/fulfill', {
        chemical_id: fulfillingRequest.chemical_id,
        quantity: qty,
        unit: fulfillingRequest.unit,
        execution_id: fulfillingRequest.execution_id,
        program_step_id: fulfillingRequest.program_step_id,
      });

      setMessage({ type: 'success', text: `Chemical requisition fulfilled! Stock deducted successfully.` });
      setFulfillingRequest(null);
      setFulfillForm({ quantity: '' });
      await fetchStoreData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to fulfill requisition' });
    } finally {
      setSubmitting(false);
    }
  };

  const isFulfillerOrMaster = user?.role === 'MILL_MASTER' || user?.role === 'GATE_CLERK';
  const isRequesterOrMaster = user?.role === 'MILL_MASTER' || user?.role === 'MACHINE_OPERATOR';

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Package className="w-6 h-6 text-amber-600" />
            Chemical Store & Requisition Console
          </h1>
          <p className="text-sm text-gray-600">Track dye/chemical requisitions from shop-floor workstations, issue materials, and audit consumption ledger.</p>
        </div>

        <div className="flex gap-2">
          {isRequesterOrMaster && (
            <button
              onClick={() => setIsRequestModalOpen(true)}
              className="inline-flex items-center px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold rounded-lg shadow-sm transition"
            >
              <Plus className="w-4 h-4 mr-2" />
              Requisition Chemical
            </button>
          )}

          <button
            onClick={fetchStoreData}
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

      {/* Tabs */}
      <div className="flex border-b border-gray-200">
        <button
          onClick={() => setActiveTab('pending')}
          className={`py-3 px-6 text-sm font-semibold border-b-2 transition flex items-center gap-2 ${
            activeTab === 'pending'
              ? 'border-amber-600 text-amber-600 bg-amber-50/50'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          <FlaskConical className="w-4 h-4" />
          Pending Requisitions
          <span className="ml-1.5 px-2 py-0.5 text-xs rounded-full bg-amber-100 text-amber-800 font-bold">
            {pendingRequests.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('transactions')}
          className={`py-3 px-6 text-sm font-semibold border-b-2 transition flex items-center gap-2 ${
            activeTab === 'transactions'
              ? 'border-blue-600 text-blue-600 bg-blue-50/50'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          <Package className="w-4 h-4" />
          Transaction Ledger
          <span className="ml-1.5 px-2 py-0.5 text-xs rounded-full bg-blue-100 text-blue-800 font-bold">
            {transactions.length}
          </span>
        </button>
      </div>

      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-28 bg-gray-200 rounded-lg"></div>
          <div className="h-28 bg-gray-200 rounded-lg"></div>
        </div>
      ) : activeTab === 'pending' ? (
        /* Tab 1: Pending Requisitions */
        pendingRequests.length === 0 ? (
          <div className="bg-white border border-dashed border-gray-300 rounded-xl p-12 text-center text-gray-500 space-y-3">
            <Check className="w-12 h-12 mx-auto text-emerald-500" />
            <h3 className="text-lg font-semibold text-gray-800">All Requisitions Fulfilled</h3>
            <p className="text-sm text-gray-500 max-w-md mx-auto">
              No outstanding chemical requisitions. When machine operators submit requests from their workstation, they will appear here for store fulfillment.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 uppercase font-semibold">
                  <tr>
                    <th className="p-3.5">Chemical Name</th>
                    <th className="p-3.5">Requisitioned Qty</th>
                    <th className="p-3.5">Execution Run</th>
                    <th className="p-3.5">Requested At</th>
                    <th className="p-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-800">
                  {pendingRequests.map(req => {
                    const chem = chemicals.find(c => c.id === req.chemical_id);
                    return (
                      <tr key={req.id} className="hover:bg-gray-50">
                        <td className="p-3.5 font-bold">
                          {chem ? `${chem.chemical_name} (${chem.chemical_code})` : req.chemical_id}
                        </td>
                        <td className="p-3.5 font-bold text-amber-700">
                          {req.quantity} {req.unit}
                        </td>
                        <td className="p-3.5 font-mono text-gray-600">
                          {req.execution_id.substring(0, 8)}...
                        </td>
                        <td className="p-3.5 text-gray-500">
                          {new Date(req.created_at).toLocaleString()}
                        </td>
                        <td className="p-3.5 text-right">
                          {isFulfillerOrMaster && (
                            <button
                              onClick={() => {
                                setFulfillingRequest(req);
                                setFulfillForm({ quantity: req.quantity });
                              }}
                              className="inline-flex items-center px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded shadow-sm transition"
                            >
                              <Check className="w-3.5 h-3.5 mr-1" />
                              Fulfill (Issue)
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        /* Tab 2: Transaction Ledger */
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 uppercase font-semibold">
                <tr>
                  <th className="p-3.5">Timestamp</th>
                  <th className="p-3.5">Type</th>
                  <th className="p-3.5">Chemical</th>
                  <th className="p-3.5">Quantity</th>
                  <th className="p-3.5">Execution Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-800">
                {transactions.map(tx => {
                  const chem = chemicals.find(c => c.id === tx.chemical_id);
                  const isIssue = tx.transaction_type === 'ISSUE';
                  const isReceive = tx.transaction_type === 'RECEIVE' || tx.transaction_type === 'RETURN';

                  return (
                    <tr key={tx.id} className="hover:bg-gray-50">
                      <td className="p-3.5 text-gray-500">
                        {new Date(tx.created_at).toLocaleString()}
                      </td>
                      <td className="p-3.5">
                        <span className={`px-2 py-0.5 rounded font-bold uppercase tracking-wider text-[10px] ${
                          isIssue
                            ? 'bg-red-100 text-red-800'
                            : isReceive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {tx.transaction_type}
                        </span>
                      </td>
                      <td className="p-3.5 font-semibold">
                        {chem ? `${chem.chemical_name} (${chem.chemical_code})` : tx.chemical_id}
                      </td>
                      <td className="p-3.5 font-bold flex items-center gap-1">
                        {isIssue ? (
                          <span className="text-red-700 flex items-center">
                            <ArrowDownRight className="w-3.5 h-3.5 mr-0.5" /> -{tx.quantity} {tx.unit}
                          </span>
                        ) : isReceive ? (
                          <span className="text-emerald-700 flex items-center">
                            <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" /> +{tx.quantity} {tx.unit}
                          </span>
                        ) : (
                          <span className="text-gray-700">{tx.quantity} {tx.unit}</span>
                        )}
                      </td>
                      <td className="p-3.5 font-mono text-gray-500">
                        {tx.execution_id ? `${tx.execution_id.substring(0, 8)}...` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={txPage}
            pageSize={txPageSize}
            total={txTotal}
            totalPages={txTotalPages}
            onPageChange={setTxPage}
            onPageSizeChange={(newSize) => {
              setTxPageSize(newSize);
              setTxPage(1);
            }}
          />
        </div>
      )}

      {/* New Chemical Request Modal */}
      {isRequestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <FlaskConical className="w-5 h-5 text-amber-600" />
                Requisition Chemical from Store
              </h3>
              <button onClick={() => setIsRequestModalOpen(false)} className="text-gray-400 hover:text-gray-600 font-bold">✕</button>
            </div>

            <form onSubmit={handleCreateRequest} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Select In-Progress Execution</label>
                <select
                  required
                  value={requestForm.execution_id}
                  onChange={e => {
                    const exec = activeExecutions.find(x => x.execution.id === e.target.value);
                    setRequestForm({
                      ...requestForm,
                      execution_id: e.target.value,
                      program_step_id: exec?.step?.id || '',
                    });
                  }}
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900"
                >
                  <option value="">-- Choose Workstation --</option>
                  {activeExecutions.map(x => (
                    <option key={x.execution.id} value={x.execution.id}>
                      {x.machine.machine_name} — {x.program.program_id} ({x.process.process_name})
                    </option>
                  ))}
                </select>
                {activeExecutions.length === 0 && (
                  <p className="text-[11px] text-amber-700 mt-1">No execution runs currently IN_PROGRESS.</p>
                )}
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block font-semibold text-gray-700">Select Chemical</label>
                  <AddNewButton
                    onAddNew={() =>
                      navigateToCreate('/chemicals/new', 'requestForm.chemical_id', {
                        isRequestModalOpen: true,
                        requestForm,
                      })
                    }
                    allowedRoles={['MILL_MASTER', 'STORE_MANAGER', 'LAB_ASSISTANT']}
                  />
                </div>
                <select
                  required
                  value={requestForm.chemical_id}
                  onChange={e => {
                    const chem = chemicals.find(c => c.id === e.target.value);
                    setRequestForm({ ...requestForm, chemical_id: e.target.value, unit: chem?.unit || 'KG' });
                  }}
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900"
                >
                  {chemicals.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.chemical_name} ({c.chemical_code}) — {c.unit}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Quantity</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={requestForm.quantity}
                  onChange={e => setRequestForm({ ...requestForm, quantity: e.target.value })}
                  placeholder="e.g. 10.0"
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Unit</label>
                <input
                  type="text"
                  readOnly
                  value={requestForm.unit}
                  className="w-full bg-gray-100 border-gray-300 rounded p-2 text-sm border text-gray-700 font-mono"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRequestModalOpen(false)}
                  className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-amber-600 text-white rounded hover:bg-amber-700 text-sm font-semibold shadow-sm"
                >
                  {submitting ? 'Submitting...' : 'Submit Requisition'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fulfill Chemical Modal */}
      {fulfillingRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Check className="w-5 h-5 text-emerald-600" />
              Fulfill Chemical Issue
            </h3>

            <p className="text-xs text-gray-600">
              Confirm material issue to workstation. The system verifies physical stock serialization before committing.
            </p>

            <form onSubmit={handleFulfillRequest} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Quantity to Issue ({fulfillingRequest.unit})</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={fulfillForm.quantity}
                  onChange={e => setFulfillForm({ quantity: e.target.value })}
                  placeholder="e.g. 10.0"
                  className="w-full border-gray-300 rounded p-2 text-sm border text-gray-900 font-bold"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFulfillingRequest(null)}
                  className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-emerald-600 text-white rounded hover:bg-emerald-700 text-sm font-semibold shadow-sm"
                >
                  {submitting ? 'Issuing...' : 'Confirm Issue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StorePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading store inventory...</div>}>
      <StoreContent />
    </Suspense>
  );
}
