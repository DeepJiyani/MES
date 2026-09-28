/* eslint-disable */
'use client';

import { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Clock,
  User,
  Cpu,
  AlertTriangle,
  CheckCircle2,
  Play,
  RotateCcw,
  Layers,
  FileText,
  ShieldAlert,
  ArrowRight,
  Sparkles,
  Truck,
  Eye,
  Printer,
} from 'lucide-react';
import { ProcessDetailsModal } from '@/components/programs/ProcessDetailsModal';
import { UpdateRecipeChoiceModal } from '@/components/programs/UpdateRecipeChoiceModal';
import { ProgramRecipeEditorModal } from '@/components/programs/ProgramRecipeEditorModal';
import { useAuth } from '@/lib/auth/AuthContext';
import { PrintDocumentModal, ProgramPrintDocument } from '@/components/print';

export default function ProgramDetailPage() {
  const { user } = useAuth();
  const [program, setProgram] = useState<any>(null);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [selectedDetailStep, setSelectedDetailStep] = useState<any | null>(null);
  const [showUpdateChoiceModal, setShowUpdateChoiceModal] = useState(false);
  const [showInstanceEditorModal, setShowInstanceEditorModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const params = useParams();
  const router = useRouter();

  useEffect(() => {
    if (params.id) {
      fetchProgramDetail();
    }
  }, [params.id]);

  const fetchProgramDetail = async () => {
    try {
      setLoading(true);
      const [progRes, histRes] = await Promise.all([
        api.get(`/programs/${params.id}`),
        api.get(`/programs/${params.id}/history`).catch(() => ({ data: { history: [] } })),
      ]);
      setProgram(progRes.data);
      setHistoryData(histRes.data?.history || []);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load program details');
    } finally {
      setLoading(false);
    }
  };

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'PROGRAM_CREATED':
        return { label: 'Program Created', bg: 'bg-blue-100 text-blue-800 border-blue-200', icon: FileText };
      case 'MACHINE_ALLOCATED':
        return { label: 'Machine Allocated', bg: 'bg-purple-100 text-purple-800 border-purple-200', icon: Cpu };
      case 'MACHINE_DEALLOCATED':
        return { label: 'Machine Deallocated', bg: 'bg-slate-100 text-slate-800 border-slate-200', icon: RotateCcw };
      case 'EXECUTION_STARTED':
        return { label: 'Process Started', bg: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: Play };
      case 'EXECUTION_RESUMED':
        return { label: 'Process Resumed', bg: 'bg-blue-100 text-blue-800 border-blue-200', icon: Play };
      case 'EXECUTION_COMPLETED':
        return { label: 'Process Completed', bg: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: CheckCircle2 };
      case 'MACHINE_BREAKDOWN_REPORTED':
        return { label: 'Breakdown Reported', bg: 'bg-red-100 text-red-800 border-red-200', icon: AlertTriangle };
      case 'MACHINE_REROUTED':
        return { label: 'Machine Rerouted', bg: 'bg-amber-100 text-amber-900 border-amber-200', icon: RotateCcw };
      case 'MACHINE_BREAKDOWN_RESOLVED':
        return { label: 'Breakdown Resolved', bg: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: CheckCircle2 };
      case 'PROGRAM_ADVANCED_TO_NEXT_STEP':
        return { label: 'Advanced to Next Step', bg: 'bg-indigo-100 text-indigo-800 border-indigo-200', icon: ArrowRight };
      case 'PROGRAM_COMPLETED':
        return { label: 'Program Completed', bg: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: CheckCircle2 };
      case 'PROGRAM_FINAL_INSPECTION':
        return { label: 'Sent to Final Inspection', bg: 'bg-cyan-100 text-cyan-800 border-cyan-200', icon: Sparkles };
      case 'QC_PASS_RECORDED':
        return { label: 'QC Passed', bg: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: CheckCircle2 };
      case 'QC_HOLD_RECORDED':
        return { label: 'QC Hold', bg: 'bg-amber-100 text-amber-800 border-amber-200', icon: ShieldAlert };
      case 'QC_RELEASED':
        return { label: 'QC Released', bg: 'bg-blue-100 text-blue-800 border-blue-200', icon: CheckCircle2 };
      default:
        return {
          label: action.replace(/_/g, ' '),
          bg: 'bg-slate-100 text-slate-700 border-slate-200',
          icon: Clock,
        };
    }
  };

  const formatTimestamp = (ts: string | Date) => {
    if (!ts) return 'N/A';
    const date = new Date(ts);
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <div className="p-6 max-w-5xl mx-auto space-y-6 animate-pulse">
        <div className="h-8 bg-slate-200 rounded w-1/3"></div>
        <div className="h-40 bg-white rounded-xl border border-slate-200"></div>
        <div className="h-60 bg-white rounded-xl border border-slate-200"></div>
      </div>
    );
  }

  if (error || !program) {
    return (
      <div className="p-6 max-w-5xl mx-auto space-y-4">
        <div className="p-4 bg-red-50 text-red-700 rounded-lg border border-red-200">
          {error || 'Program not found'}
        </div>
        <button
          onClick={() => router.push('/programs')}
          className="text-blue-600 hover:underline flex items-center gap-1.5 text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Production Programs
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 font-mono">
              {program.program_id}
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                program.status === 'PENDING_RECIPE_APPROVAL'
                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                  : program.status === 'BLOCKED'
                  ? 'bg-red-100 text-red-800 border border-red-300'
                  : program.status === 'PENDING_ALLOTMENT'
                  ? 'bg-blue-100 text-blue-800'
                  : program.status === 'COMPLETED'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-indigo-100 text-indigo-800'
              }`}
            >
              {program.status}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Created on {formatTimestamp(program.created_at)} | Priority: {program.priority ?? 0}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg border border-slate-300 transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            title="Print Program Run Sheet"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>Print</span>
          </button>
          {user?.role === 'MILL_MASTER' && program.status !== 'COMPLETED' && program.status !== 'CANCELLED' && (
            <button
              type="button"
              onClick={() => setShowUpdateChoiceModal(true)}
              className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg transition flex items-center gap-1.5 shadow-xs"
              title="Update Recipe (Master or Single Instance)"
            >
              <Sparkles className="w-4 h-4" />
              <span>Update Recipe</span>
            </button>
          )}
          {program.status === 'COMPLETED' && (
            <Link
              href={`/outward/import?lot=${encodeURIComponent(program.lot?.lot_number || program.lot?.lot_id || '')}`}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition flex items-center gap-1.5 shadow-xs"
              title="Outward completed lot fabric"
            >
              <Truck className="w-4 h-4" />
              <span>Outward Fabric</span>
            </Link>
          )}
          <button
            onClick={() => router.push('/programs')}
            className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Programs</span>
          </button>
        </div>
      </div>

      {/* Program Specifications / Metadata Grid */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
          <FileText className="w-4 h-4 text-blue-600" />
          Program Specifications
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-slate-400 block font-semibold uppercase text-[10px]">Customer</span>
            <span className="font-semibold text-slate-900">
              {program.customer?.company_name || 'N/A'}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block font-semibold uppercase text-[10px]">Weaver</span>
            <span className="font-semibold text-slate-900">
              {program.weaver?.weaver_name || program.lot?.weaver_name || 'N/A'}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block font-semibold uppercase text-[10px]">Fabric Quality</span>
            <span className="font-semibold text-slate-900">
              {program.quality?.quality_name || program.lot?.quality_name || 'N/A'}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block font-semibold uppercase text-[10px]">Shade / Color</span>
            <span className="font-semibold text-slate-900">
              {program.shadeSplit?.shade_code || program.color?.color_name || 'N/A'}
            </span>
          </div>
          {program.number_of_rolls && (
            <div>
              <span className="text-slate-400 block font-semibold uppercase text-[10px]">
                Takas Used
              </span>
              <span className="font-bold text-blue-700 font-mono text-sm">
                {program.number_of_rolls} Takas
              </span>
            </div>
          )}
          <div>
            <span className="text-slate-400 block font-semibold uppercase text-[10px]">
              Meters Used
            </span>
            <span className="font-bold text-slate-900 font-mono text-sm">
              {program.meters_used
                ? `${parseFloat(program.meters_used).toLocaleString(undefined, { minimumFractionDigits: 1 })} m`
                : program.assigned_shade_meters
                ? `${parseFloat(program.assigned_shade_meters).toLocaleString(undefined, { minimumFractionDigits: 1 })} m`
                : 'N/A'}
            </span>
          </div>
          {program.total_water_liters && (
            <div>
              <span className="text-slate-400 block font-semibold uppercase text-[10px]">
                Total Water
              </span>
              <span className="font-bold text-cyan-800 font-mono text-sm">
                {parseFloat(program.total_water_liters).toLocaleString(undefined, { minimumFractionDigits: 1 })} L
              </span>
            </div>
          )}
          {program.total_fabric_weight_kg && (
            <div>
              <span className="text-slate-400 block font-semibold uppercase text-[10px]">
                Total Fabric Weight
              </span>
              <span className="font-bold text-indigo-800 font-mono text-sm">
                {parseFloat(program.total_fabric_weight_kg).toLocaleString(undefined, { minimumFractionDigits: 1 })} Kg
              </span>
            </div>
          )}
          <div>
            <span className="text-slate-400 block font-semibold uppercase text-[10px]">Recipe &amp; Customization</span>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <span className="font-mono text-purple-700 font-bold">
                {program.recipe?.recipe_id || 'N/A'}
              </span>
              {program.is_recipe_customized ? (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5 text-amber-600" />
                  Customized Instance
                </span>
              ) : (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-300">
                  Master Recipe
                </span>
              )}
            </div>
            {user?.role === 'MILL_MASTER' && program.status !== 'COMPLETED' && program.status !== 'CANCELLED' && (
              <button
                type="button"
                onClick={() => setShowUpdateChoiceModal(true)}
                className="mt-1 text-[11px] text-amber-700 hover:text-amber-900 font-semibold underline block"
              >
                Update Recipe
              </button>
            )}
          </div>
          <div>
            <span className="text-slate-400 block font-semibold uppercase text-[10px]">Expected Completion</span>
            <span className="font-semibold text-slate-900">
              {program.expected_completion_date ? new Date(program.expected_completion_date).toLocaleDateString() : 'N/A'}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block font-semibold uppercase text-[10px]">Priority Level</span>
            <span className="font-semibold text-amber-800">
              {program.priority ?? 0}
            </span>
          </div>
        </div>
      </div>

      {/* Assigned Whole Physical Rolls (for direct programs) */}
      {program.rolls && program.rolls.length > 0 && (
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-blue-600" />
            Assigned Takas ({program.rolls.length})
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
            {program.rolls.map((roll: any) => (
              <div key={roll.id} className="p-2.5 bg-slate-50 rounded border border-slate-200 text-xs space-y-0.5">
                <div className="font-bold text-slate-900">Taka #{roll.piece_number}</div>
                <div className="text-[10px] font-mono text-slate-500 truncate" title={roll.barcode}>{roll.barcode}</div>
                {roll.net_weight_kg && (
                  <div className="text-[10px] text-slate-600 font-medium">{roll.net_weight_kg} kg</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Program Steps Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-0">
        <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-indigo-600" />
            Program Process Steps ({program.steps?.length || 0})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="p-3.5 w-16">Seq</th>
                <th className="p-3.5">Process Name</th>
                <th className="p-3.5">Required Machine Class</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {program.steps?.map((step: any, idx: number) => (
                <tr key={step.id} className="hover:bg-slate-50/60">
                  <td className="p-3.5 font-bold font-mono text-slate-900">#{idx + 1}</td>
                  <td className="p-3.5 font-semibold text-slate-800">
                    {step.process_name || step.process?.process_name || 'Process'}
                    {step.process_code && (
                      <span className="ml-2 font-mono text-[10px] text-slate-400 bg-slate-100 px-1 py-0.5 rounded">
                        {step.process_code}
                      </span>
                    )}
                  </td>
                  <td className="p-3.5 font-mono text-slate-700 font-medium">
                    {step.required_machine_class}
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        step.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : step.status === 'IN_PROGRESS'
                          ? 'bg-blue-100 text-blue-800'
                          : step.status === 'ALLOCATED'
                          ? 'bg-purple-100 text-purple-800'
                          : step.status === 'BREAKDOWN'
                          ? 'bg-red-100 text-red-800'
                          : step.status === 'PENDING_ALLOTMENT'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {step.status}
                    </span>
                  </td>
                  <td className="p-3.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedDetailStep({
                          step,
                          program,
                          process: step.process || {
                            process_name: step.process_name,
                            required_machine_class: step.required_machine_class,
                          },
                          customer: program.customer,
                          weaver: program.weaver,
                          quality: program.quality,
                          shadeSplit: program.shadeSplit,
                          color: program.color,
                          recipe: program.recipe,
                        })
                      }
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 hover:underline px-2.5 py-1 rounded bg-blue-50 hover:bg-blue-100 border border-blue-200 transition"
                      title="View process parameters and chemicals"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Process Details</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* PROCESS HISTORY / PROGRAM HISTORY (COMPACT STRUCTURED LIST)               */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-blue-600" />
              Process History &amp; Execution Audit Trail
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Persistent chronological lifecycle history for Program <strong className="font-mono text-slate-700">{program.program_id}</strong>
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-0.5 bg-slate-200 text-slate-800 rounded-full">
            {historyData.length} {historyData.length === 1 ? 'Event' : 'Events'}
          </span>
        </div>

        {historyData.length === 0 ? (
          <div className="py-6 text-center text-slate-400 text-xs italic">
            No historical events recorded for this program yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-2 text-left font-semibold text-slate-600 uppercase tracking-wider text-[11px]">Action / Event</th>
                  <th className="px-4 py-2 text-left font-semibold text-slate-600 uppercase tracking-wider text-[11px]">Step &amp; Process</th>
                  <th className="px-4 py-2 text-left font-semibold text-slate-600 uppercase tracking-wider text-[11px]">Machine &amp; Details</th>
                  <th className="px-4 py-2 text-left font-semibold text-slate-600 uppercase tracking-wider text-[11px]">User</th>
                  <th className="px-4 py-2 text-right font-semibold text-slate-600 uppercase tracking-wider text-[11px]">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {historyData.map((event, idx) => {
                  const badge = getActionBadge(event.action);
                  const BadgeIcon = badge.icon;

                  return (
                    <tr key={event.id || idx} className="hover:bg-slate-50/70 transition">
                      {/* Action */}
                      <td className="px-4 py-2 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold border ${badge.bg}`}>
                          <BadgeIcon className="w-3 h-3" />
                          <span>{badge.label}</span>
                        </span>
                      </td>

                      {/* Step & Process */}
                      <td className="px-4 py-2 whitespace-nowrap text-slate-800 font-medium">
                        {event.stepNumber ? (
                          <span>
                            <span className="font-semibold text-slate-900">Step #{event.stepNumber}</span>
                            {event.processName && <span className="text-slate-600"> — {event.processName}</span>}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      {/* Machine / Details */}
                      <td className="px-4 py-2 text-slate-700">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                          {event.machineName && (
                            <span className="inline-flex items-center gap-1 font-medium text-slate-900">
                              <Cpu className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              {event.machineName}
                              {event.machineCode && <span className="text-slate-400 font-mono">({event.machineCode})</span>}
                            </span>
                          )}
                          {event.backupMachineName && (
                            <span className="inline-flex items-center gap-1 text-blue-900 font-medium">
                              <RotateCcw className="w-3 h-3 text-amber-600 shrink-0" />
                              Rerouted to: <strong>{event.backupMachineName}</strong>
                            </span>
                          )}
                          {event.rerouteType && (
                            <span className="px-1.5 py-0.2 bg-amber-50 text-amber-800 rounded border border-amber-200 text-[10px] font-semibold">
                              {event.rerouteType === 'WHOLE_PROCESS' ? 'Whole-Process Reroute' : 'Machine Reroute'}
                            </span>
                          )}
                          {event.breakdownType && (
                            <span className="px-1.5 py-0.2 bg-red-50 text-red-800 rounded border border-red-200 text-[10px] font-semibold">
                              {event.breakdownType}
                            </span>
                          )}
                          {(event.inputMeters || event.outputMeters) && (
                            <span className="font-mono text-slate-600 text-[11px] bg-slate-100 px-1.5 py-0.5 rounded">
                              {event.inputMeters ? `Input: ${event.inputMeters}m ` : ''}
                              {event.outputMeters ? `Output: ${event.outputMeters}m` : ''}
                            </span>
                          )}
                          {event.oldRecipeId && event.newRecipeId && (
                            <span className="text-purple-800 font-mono text-[11px]">
                              Recipe: {event.oldRecipeId} → {event.newRecipeId}
                            </span>
                          )}
                          {event.description && (
                            <span className="text-slate-500 italic text-[11px]">
                              "{event.description}"
                            </span>
                          )}
                          {!event.machineName && !event.backupMachineName && !event.description && !event.inputMeters && !event.outputMeters && (
                            <span className="text-slate-400">—</span>
                          )}
                        </div>
                      </td>

                      {/* User */}
                      <td className="px-4 py-2 whitespace-nowrap text-slate-700">
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3 h-3 text-slate-400" />
                          <strong className="text-slate-800 font-medium">{event.userName || 'System'}</strong>
                        </span>
                      </td>

                      {/* Timestamp */}
                      <td className="px-4 py-2 whitespace-nowrap text-right text-slate-500 font-mono text-[11px]">
                        {formatTimestamp(event.timestamp)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Process Details Modal */}
      {selectedDetailStep && (
        <ProcessDetailsModal
          step={selectedDetailStep}
          onClose={() => setSelectedDetailStep(null)}
        />
      )}

      {/* Update Recipe Choice Modal */}
      <UpdateRecipeChoiceModal
        isOpen={showUpdateChoiceModal}
        onClose={() => setShowUpdateChoiceModal(false)}
        program={program}
        onSelectInstanceOnly={() => setShowInstanceEditorModal(true)}
      />

      {/* Program Instance Recipe Editor Modal */}
      <ProgramRecipeEditorModal
        isOpen={showInstanceEditorModal}
        onClose={() => setShowInstanceEditorModal(false)}
        program={program}
        onSaved={fetchProgramDetail}
      />

      {/* Program Print Document Modal */}
      <PrintDocumentModal
        isOpen={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        title="Production Program Print Preview"
        documentNumber={program.program_id}
      >
        <ProgramPrintDocument program={program} />
      </PrintDocumentModal>
    </div>
  );
}
