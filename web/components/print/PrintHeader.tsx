'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { Layers } from 'lucide-react';

export interface PrintHeaderProps {
  documentTitle: string;
  documentNumber: string;
  status?: string;
  statusBadgeClass?: string;
  subtitle?: string;
}

export function PrintHeader({
  documentTitle,
  documentNumber,
  status,
  statusBadgeClass = 'bg-slate-100 text-slate-800 border-slate-300',
  subtitle,
}: PrintHeaderProps) {
  const [companyName, setCompanyName] = useState<string>('TEXTILE MES');
  const [companyLogo, setCompanyLogo] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    api.get('/settings')
      .then((res) => {
        if (isMounted && res.data) {
          if (res.data.company_name) {
            setCompanyName(res.data.company_name);
          }
          if (res.data.company_logo) {
            setCompanyLogo(res.data.company_logo);
          }
        }
      })
      .catch(() => {
        // Fallback to default branding gracefully
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const formattedPrintDate = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());

  return (
    <div className="pb-2.5 mb-3.5 border-b-2 border-slate-800 print-avoid-break">
      <div className="flex items-start justify-between gap-4">
        {/* Left: Mill / Company Branding */}
        <div className="flex items-center gap-2.5 max-w-md">
          {companyLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={companyLogo}
              alt={companyName}
              className="h-8 w-auto max-w-[100px] object-contain shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 text-blue-400" />
            </div>
          )}
          <div>
            <h1 className="text-base sm:text-lg font-black tracking-tight text-slate-900 uppercase font-sans leading-tight">
              {companyName}
            </h1>
            <p className="text-[9px] text-slate-500 font-semibold tracking-wider uppercase leading-none mt-0.5">
              Manufacturing Execution System
            </p>
          </div>
        </div>

        {/* Right: Document Identification */}
        <div className="text-right shrink-0">
          <div className="text-sm font-black tracking-wide text-slate-900 uppercase leading-tight">
            {documentTitle}
          </div>
          <div className="flex items-center justify-end gap-1.5 mt-0.5">
            <span className="font-mono text-sm font-bold text-slate-900">
              {documentNumber}
            </span>
            {status && (
              <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${statusBadgeClass}`}>
                {status}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-[10px] text-slate-600 font-medium leading-tight mt-0.5">
              {subtitle}
            </p>
          )}
          <div className="text-[9px] text-slate-400 font-mono leading-none mt-0.5">
            Printed: {formattedPrintDate}
          </div>
        </div>
      </div>
    </div>
  );
}
