/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { PrintHeader } from './PrintHeader';
import { PrintFooter } from './PrintFooter';
import { RecipeProcessHierarchyPrint } from './RecipeProcessHierarchyPrint';

export interface LabTrialPrintDocumentProps {
  trial: any;
  customerDisplay?: string;
  weaverDisplay?: string;
  qualityDisplay?: string;
}

export function LabTrialPrintDocument({
  trial,
  customerDisplay,
  weaverDisplay,
  qualityDisplay,
}: LabTrialPrintDocumentProps) {
  const [v2Processes, setV2Processes] = useState<any[]>(trial?.processes || []);
  const [loadingProcesses, setLoadingProcesses] = useState<boolean>(false);

  const isV2 = trial?.structure_version === 'v2';

  useEffect(() => {
    if (!trial?.id) return;
    if (isV2 && (!trial.processes || trial.processes.length === 0)) {
      let isMounted = true;
      setLoadingProcesses(true);
      api.get(`/lab-trials/${trial.id}/processes`)
        .then((res) => {
          if (isMounted) {
            setV2Processes(res.data || []);
          }
        })
        .catch((err) => {
          console.warn('Failed to load lab trial processes for print:', err);
        })
        .finally(() => {
          if (isMounted) {
            setLoadingProcesses(false);
          }
        });
      return () => {
        isMounted = false;
      };
    } else if (trial.processes) {
      setV2Processes(trial.processes);
    }
  }, [trial?.id, isV2, trial?.processes]);

  if (!trial) return null;

  const formattedCreatedDate = trial.created_at
    ? new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(trial.created_at))
    : 'N/A';

  const formattedApprovalDate = trial.approved_at
    ? new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(trial.approved_at))
    : null;

  const statusBadgeClass =
    trial.status === 'APPROVED'
      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
      : trial.status === 'PENDING'
      ? 'bg-amber-100 text-amber-900 border-amber-300'
      : trial.status === 'REJECTED'
      ? 'bg-red-100 text-red-900 border-red-300'
      : 'bg-slate-100 text-slate-800 border-slate-300';

  const customerName =
    customerDisplay ||
    trial.customer_name ||
    (trial.customer?.company_name ? `${trial.customer.company_name} (${trial.customer.customer_code || ''})` : 'Assigned Customer');

  const weaverName =
    weaverDisplay ||
    trial.weaver_name ||
    (trial.weaver?.weaver_name ? `${trial.weaver.weaver_name} (${trial.weaver.weaver_code || ''})` : 'Assigned Weaver');

  const qualityName =
    qualityDisplay ||
    trial.quality_name ||
    (trial.quality?.quality_name ? `${trial.quality.quality_name} (${trial.quality.quality_code || ''})` : '—');

  return (
    <div className="flex flex-col justify-between min-h-[inherit]">
      <div>
        {/* Header */}
        <PrintHeader
          documentTitle="LABORATORY TRIAL REPORT"
          documentNumber={trial.lab_process_id || 'LAB-TRIAL'}
          status={trial.status}
          statusBadgeClass={statusBadgeClass}
          subtitle={`Laboratory Shade & Process Development — Structure: ${isV2 ? 'v2 Route' : 'v1 Steps'}`}
        />

        {/* Metadata Overview Card */}
        <div className="mb-3 p-2.5 border border-slate-300 rounded bg-slate-50/50 print-avoid-break">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Customer</span>
              <span className="font-bold text-slate-900 truncate block">{customerName}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Weaver</span>
              <span className="font-bold text-slate-900 truncate block">{weaverName}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Fabric Quality</span>
              <span className="font-bold text-slate-900 truncate block">{qualityName}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Target Shade Name</span>
              <span className="font-bold text-purple-900 truncate block">
                {trial.target_color || trial.color_name || '—'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs pt-2 mt-2 border-t border-slate-200">
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Color Density</span>
              <span className="font-mono font-bold text-slate-800">
                {trial.color_density_percent ? `${trial.color_density_percent}%` : '0.00%'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">GSM / GLM</span>
              <span className="font-mono font-bold text-slate-800">
                {trial.gsm ? `${trial.gsm} GSM` : '—'} / {trial.glm ? `${trial.glm} GLM` : '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Created Date</span>
              <span className="font-semibold text-slate-800">{formattedCreatedDate}</span>
            </div>
            <div>
              <span className="text-slate-500 uppercase font-semibold text-[9px] block">Approval Info</span>
              <span className="font-semibold text-slate-800">
                {formattedApprovalDate ? `Approved: ${formattedApprovalDate}` : trial.status}
              </span>
            </div>
          </div>

          {trial.rejection_reason && (
            <div className="mt-2 pt-1.5 border-t border-red-200 text-xs text-red-700">
              <strong>Rejection Reason:</strong> {trial.rejection_reason}
            </div>
          )}
        </div>

        {/* Process Route Section */}
        <div className="space-y-1.5 mb-4">
          <div className="border-b border-slate-300 pb-1 flex items-center justify-between">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">
              {isV2
                ? `Structured Lab Process Route (${v2Processes.length} Processes)`
                : `Lab Process Steps (${trial.steps?.length || 0} Steps)`}
            </h3>
            <span className="text-[9px] text-slate-500 font-mono">
              {isV2 ? 'v2 Main Process → Operation → Instruction' : 'v1 Unit Operations'}
            </span>
          </div>

          {loadingProcesses ? (
            <div className="p-6 text-center text-slate-400 text-xs italic">
              Loading laboratory processes...
            </div>
          ) : (
            <RecipeProcessHierarchyPrint
              processes={isV2 ? v2Processes : undefined}
              steps={!isV2 ? trial.steps : undefined}
            />
          )}
        </div>
      </div>

      {/* Mill Signatures and Footer */}
      <PrintFooter
        signatories={['Lab Assistant / Chemist', 'QC In-Charge', 'Mill Master Approval']}
      />
    </div>
  );
}
