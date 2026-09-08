'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';

export interface PrintDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  documentNumber?: string;
  children: React.ReactNode;
}

export function PrintDocumentModal({
  isOpen,
  onClose,
  title,
  documentNumber,
  children,
}: PrintDocumentModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    // Attach isolation class to body while modal is open
    document.body.classList.add('mes-print-modal-open');

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const handleBeforePrint = () => {
      document.body.classList.add('mes-printing');
    };

    const handleAfterPrint = () => {
      document.body.classList.remove('mes-printing');
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);

    return () => {
      document.body.classList.remove('mes-print-modal-open');
      document.body.classList.remove('mes-printing');
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [isOpen, onClose]);

  if (!mounted || !isOpen) return null;

  const handlePrint = () => {
    document.body.classList.add('mes-printing');
    // Ensure styles are applied before browser print dialog halts execution
    setTimeout(() => {
      window.print();
    }, 50);
  };

  const modalContent = (
    <div id="mes-print-portal" data-print-document="true">
      <div className="mes-print-modal-overlay fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex flex-col items-center">
        {/* Non-printable on-screen top toolbar */}
        <div className="no-print sticky top-0 z-10 w-full bg-slate-800 text-white px-4 py-3 shadow-md flex items-center justify-between border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className="p-1.5 bg-blue-600 rounded-lg text-white">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <span>{title}</span>
                {documentNumber && (
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-700 text-blue-200 border border-slate-600">
                    {documentNumber}
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-slate-300">
                Print Preview (A4 Format) — Click Print Document to open system print dialog
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition flex items-center gap-2 shadow-sm cursor-pointer"
              title="Open browser print dialog"
            >
              <Printer className="w-4 h-4" />
              <span>Print Document</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 hover:text-white rounded-lg text-xs font-medium transition flex items-center gap-1 cursor-pointer"
              title="Close print preview"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Preview paper wrapper */}
        <div className="mes-print-modal-container w-full flex-1 p-4 sm:p-6 overflow-y-auto flex justify-center">
          <div className="mes-printable-area w-full max-w-[210mm] min-h-[297mm] bg-white text-slate-900 shadow-2xl p-8 sm:p-10 border border-slate-200 rounded-xs flex flex-col justify-between">
            {children}
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
