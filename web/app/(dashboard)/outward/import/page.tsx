/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useState, useRef, useCallback, useMemo, Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import { api } from '@/lib/api';
import { generateOutwardExcelTemplate } from '@/lib/excel-template';
import {
  Upload,
  Download,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  ArrowLeft,
  FileSpreadsheet,
  RefreshCw,
  Eye,
  Check,
  Truck,
} from 'lucide-react';
import {
  parseOutwardExcelReport,
} from '@/lib/outward-excel-parser';
import {
  isLotFullyOutwarded,
  matchInwardLot,
} from '@/lib/outward-lot-matcher';

interface ParsedOutwardRow {
  rowIndex: number;
  rawDate: string;
  outwardDate: string;
  isDateDefaulted: boolean;
  lotNumber: string;
  billNumber?: string;
  qualityName: string;
  outwardTakas: number;
  outwardMeters: string;
  fMeters?: string;
  sMeters?: string;
  balanceMeters?: string;
  partyName: string;
  inwardDate?: string;
  inwardTakas?: number;
  inwardMeters?: string;
  matchedLotId?: string;
  matchedLotCode?: string;
  matchStatus: 'MATCHED' | 'NOT_FOUND' | 'AMBIGUOUS' | 'PENDING';
  matchDetail?: string;
  matchedQualityName?: string;
  qualityDiffers?: boolean;
  isFullyOutwarded?: boolean;
  remarks?: string;
  status: 'VALID' | 'WARNING' | 'SKIPPED' | 'ERROR';
  errors: string[];
  warnings: string[];
}

function OutwardExcelImportContent() {
  const searchParams = useSearchParams();
  const targetLot = searchParams?.get('lot') || searchParams?.get('lotNumber') || '';
  const targetLotId = searchParams?.get('lotId') || '';
  const initialMode = searchParams?.get('mode') === 'excel' ? 'EXCEL' : 'MANUAL';
  const [outwardMode, setOutwardMode] = useState<'MANUAL' | 'EXCEL'>(initialMode);

  // Manual Outward Entry State
  const [manualLotData, setManualLotData] = useState<any | null>(null);
  const [manualSummary, setManualSummary] = useState<any | null>(null);
  const [loadingManualLot, setLoadingManualLot] = useState(false);
  const [manualLotError, setManualLotError] = useState('');
  const [manualMeters, setManualMeters] = useState('');
  const [manualTakas, setManualTakas] = useState('');
  const [submittingManual, setSubmittingManual] = useState(false);
  const [manualSuccess, setManualSuccess] = useState<any | null>(null);
  const [manualError, setManualError] = useState('');

  const fetchManualLotDetails = useCallback(async () => {
    if (!targetLot && !targetLotId) return;
    setLoadingManualLot(true);
    setManualLotError('');
    try {
      let resolvedLotId = targetLotId;
      let resolvedLot: any = null;

      if (resolvedLotId) {
        try {
          const res = await api.get(`/inward-lots/${resolvedLotId}`);
          resolvedLot = res.data;
        } catch (e) {
          console.warn('Could not load inward lot by id:', e);
        }
      }

      if (!resolvedLot && targetLot) {
        const searchRes = await api.get(`/inward-lots?search=${encodeURIComponent(targetLot)}&all=true`);
        const lotsList = searchRes.data?.data || searchRes.data || [];
        for (const parent of lotsList) {
          if (parent.children && parent.children.length > 0) {
            const matchedChild = parent.children.find(
              (c: any) =>
                c.lot_id?.toLowerCase() === targetLot.toLowerCase() ||
                c.lot_number?.toLowerCase() === targetLot.toLowerCase()
            );
            if (matchedChild) {
              resolvedLot = {
                ...matchedChild,
                customer_name: parent.customer_name || matchedChild.customer_name,
                weaver_name: parent.weaver_name || matchedChild.weaver_name,
              };
              resolvedLotId = matchedChild.id;
              break;
            }
          }
          if (
            parent.lot_id?.toLowerCase() === targetLot.toLowerCase() ||
            parent.lot_number?.toLowerCase() === targetLot.toLowerCase()
          ) {
            resolvedLot = parent;
            resolvedLotId = parent.id;
            break;
          }
        }
      }

      // If resolved lot is a parent receipt that has child quality lots, target the specific child lot
      if (resolvedLot?.children && resolvedLot.children.length > 0) {
        const matchedChild = resolvedLot.children.find(
          (c: any) =>
            c.id === targetLotId ||
            c.lot_id?.toLowerCase() === targetLot.toLowerCase() ||
            c.lot_number?.toLowerCase() === targetLot.toLowerCase()
        );
        const childToUse = matchedChild || resolvedLot.children[0];
        resolvedLot = {
          ...childToUse,
          customer_name: resolvedLot.customer_name || childToUse.customer_name,
          weaver_name: resolvedLot.weaver_name || childToUse.weaver_name,
        };
        resolvedLotId = childToUse.id;
      }

      setManualLotData(resolvedLot);

      if (resolvedLotId) {
        try {
          const txRes = await api.get(`/outward/lot-transactions/${resolvedLotId}`);
          setManualSummary(txRes.data?.summary || null);
        } catch (txErr) {
          console.warn('Could not load outward transactions summary:', txErr);
        }
      }
    } catch (err: any) {
      setManualLotError(err.response?.data?.message || 'Failed to load lot information');
    } finally {
      setLoadingManualLot(false);
    }
  }, [targetLot, targetLotId]);

  useEffect(() => {
    fetchManualLotDetails();
  }, [fetchManualLotDetails]);

  const effectiveLotIdentifier = manualLotData?.lot_number || manualLotData?.lot_id || targetLot || 'N/A';
  const customerName = manualLotData?.customer_name || 'N/A';
  const weaverName = manualLotData?.weaver_name || 'N/A';
  const qualityName = manualLotData?.quality_name ? `${manualLotData.quality_name}${manualLotData.quality_code ? ` (${manualLotData.quality_code})` : ''}` : 'N/A';

  const receivedTakas = manualSummary?.received_takas ?? manualLotData?.received_takas ?? 0;
  const receivedMeters = parseFloat(manualSummary?.received_meters ?? manualLotData?.total_received_meters ?? '0');

  const outwardedTakas = manualSummary?.outward_takas ?? 0;
  const outwardedMeters = parseFloat(manualSummary?.outward_meters ?? '0');

  const remainingTakas = manualSummary?.remaining_takas ?? Math.max(0, receivedTakas - outwardedTakas);
  const remainingMeters = manualSummary?.remaining_meters !== undefined 
    ? parseFloat(manualSummary.remaining_meters) 
    : Math.max(0, receivedMeters - outwardedMeters);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualError('');
    setManualSuccess(null);

    const parsedMeters = parseFloat(manualMeters.trim());
    if (isNaN(parsedMeters) || parsedMeters <= 0) {
      setManualError('Outward Meters must be a positive number greater than 0.');
      return;
    }

    if (parsedMeters > remainingMeters + 0.001) {
      setManualError(`Outward Meters (${parsedMeters.toFixed(3)} m) exceeds available remaining meters (${remainingMeters.toFixed(3)} m).`);
      return;
    }

    let takasToSend = 0;
    if (manualTakas.trim()) {
      const parsedTakas = Number(manualTakas.trim());
      if (isNaN(parsedTakas) || parsedTakas <= 0 || !Number.isInteger(parsedTakas)) {
        setManualError('Outward Takas must be a positive whole number (or left blank).');
        return;
      }
      takasToSend = parsedTakas;
    }

    setSubmittingManual(true);
    try {
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

      const payload = {
        rows: [
          {
            lot_number: effectiveLotIdentifier,
            outward_date: todayStr,
            outward_takas: takasToSend,
            outward_meters: parsedMeters.toFixed(3),
          },
        ],
      };

      const res = await api.post('/outward/import-lots', payload);
      setManualSuccess(res.data);
      setManualMeters('');
      setManualTakas('');
      fetchManualLotDetails();
    } catch (err: any) {
      setManualError(err.response?.data?.message || 'Failed to record outward transaction.');
    } finally {
      setSubmittingManual(false);
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<'UPLOAD' | 'PREVIEW'>('UPLOAD');
  const [fileName, setFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedOutwardRow[]>([]);
  const [selectedRowIndices, setSelectedRowIndices] = useState<Set<number>>(new Set());
  const [confirmedWarningIndices, setConfirmedWarningIndices] = useState<Set<number>>(new Set());
  const [scannedStats, setScannedStats] = useState<{ totalScanned: number; ignoredCount: number; extractedCount: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [filterTab, setFilterTab] = useState<'ALL' | 'VALID' | 'WARNING' | 'SKIPPED' | 'ERROR'>('ALL');
  const [searchQuery, setSearchQuery] = useState(targetLot);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [importResult, setImportResult] = useState<any | null>(null);

  const processWorksheet = useCallback(async (worksheet: XLSX.WorkSheet) => {
    // 1. Read sheet as raw 2D array
    const matrix: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

    if (!matrix || matrix.length === 0) {
      setServerError('The selected sheet contains no data.');
      setParsedRows([]);
      setScannedStats(null);
      return;
    }

    // 2. Parse using structure-based report parser with confirmed physical columns A–T
    const parseResult = parseOutwardExcelReport(matrix);

    if (parseResult.rows.length === 0) {
      setServerError(
        `No outward transaction rows found in this sheet. (Scanned ${parseResult.totalScannedRows} rows; ignored ${parseResult.ignoredRowCount} title/header/Total rows).`
      );
      setParsedRows([]);
      setScannedStats(null);
      return;
    }

    // 3. Load inward lots to perform client-side matching for preview
    let inwardLotsTree: any[] = [];
    try {
      const lotsRes = await api.get('/inward-lots?all=true');
      inwardLotsTree = lotsRes.data?.data || lotsRes.data || [];
    } catch (lotErr) {
      console.warn('Could not fetch inward lots for preview matching:', lotErr);
    }

    // 4. Enrich each row with client-side match status
    const enrichedRows: ParsedOutwardRow[] = parseResult.rows.map((r) => {
      const match = matchInwardLot(
        { lotNumber: r.lotNumber, partyName: r.partyName, qualityName: r.qualityName },
        inwardLotsTree
      );

      const errors = [...r.errors];
      const warnings = [...r.warnings];
      let status: 'VALID' | 'WARNING' | 'SKIPPED' | 'ERROR' = r.status;
      let isFullyOutwarded = false;

      if (match.status === 'NOT_FOUND') {
        errors.push(match.detail || 'Inward Lot not found.');
        status = 'ERROR';
      } else if (match.status === 'AMBIGUOUS') {
        errors.push(match.detail || 'Ambiguous inward lot match.');
        status = 'ERROR';
      } else if (match.status === 'MATCHED' && match.lot) {
        const lot = match.lot;
        // Fully outwarded means FULLY_OUTWARDED OR remainingMeters <= 0.001; do not require receivedMeters > 0.
        isFullyOutwarded = isLotFullyOutwarded(lot);

        if (isFullyOutwarded) {
          status = 'SKIPPED';
          // Clear any meter overflow errors since it's being skipped
          errors.length = 0;
        } else if (match.qualityDiffers) {
          status = 'WARNING';
          warnings.push(
            `⚠️ Quality differs: Excel Quality "${r.qualityName}" vs Inward Quality "${match.matchedQuality || 'N/A'}". Do you want to outward this lot?`
          );
        }
      }

      return {
        rowIndex: r.rowIndex,
        rawDate: r.rawDate || '',
        outwardDate: r.outwardDate,
        isDateDefaulted: r.isDateDefaulted,
        lotNumber: r.lotNumber,
        billNumber: r.billNumber,
        qualityName: r.qualityName,
        outwardTakas: r.outwardTakas,
        outwardMeters: r.outwardMeters,
        fMeters: r.fMeters,
        sMeters: r.sMeters,
        partyName: r.partyName,
        inwardDate: r.inwardDate,
        inwardTakas: r.inwardTakas,
        inwardMeters: r.inwardMeters,
        balanceMeters: r.balanceMeters,
        matchedLotId: match.lot?.id,
        matchedLotCode: match.lot?.lot_id,
        matchStatus: match.status,
        matchDetail: match.detail,
        matchedQualityName: match.matchedQuality,
        qualityDiffers: match.qualityDiffers,
        isFullyOutwarded,
        status,
        errors,
        warnings,
      };
    });

    setParsedRows(enrichedRows);
    setConfirmedWarningIndices(new Set());
    setScannedStats({
      totalScanned: parseResult.totalScannedRows,
      ignoredCount: parseResult.ignoredRowCount,
      extractedCount: parseResult.rows.length,
    });
    setStep('PREVIEW');
  }, []);

  const handleFileUpload = (file: File) => {
    if (!file) return;
    setFileName(file.name);
    setSelectedRowIndices(new Set());
    setConfirmedWarningIndices(new Set());
    setServerError('');
    setImportResult(null);

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array', cellDates: false });
        const sheetNames = workbook.SheetNames;
        const sheetName =
          sheetNames.find((s) => !s.toLowerCase().includes('instruction')) ||
          sheetNames[0];

        const worksheet = workbook.Sheets[sheetName];
        await processWorksheet(worksheet);
      } catch (err: any) {
        setServerError(`Failed to parse Excel file: ${err.message}`);
        setParsedRows([]);
        setSelectedRowIndices(new Set());
        setConfirmedWarningIndices(new Set());
        setScannedStats(null);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handleReset = () => {
    setFileName('');
    setParsedRows([]);
    setSelectedRowIndices(new Set());
    setConfirmedWarningIndices(new Set());
    setScannedStats(null);
    setServerError('');
    setImportResult(null);
    setStep('UPLOAD');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const counts = useMemo(() => {
    let valid = 0;
    let warning = 0;
    let skipped = 0;
    let error = 0;
    parsedRows.forEach((r) => {
      if (r.status === 'VALID') valid++;
      else if (r.status === 'WARNING') warning++;
      else if (r.status === 'SKIPPED') skipped++;
      else if (r.status === 'ERROR') error++;
    });
    return { all: parsedRows.length, valid, warning, skipped, error };
  }, [parsedRows]);

  const filteredRows = useMemo(() => {
    return parsedRows.filter((r) => {
      if (filterTab === 'VALID' && r.status !== 'VALID') return false;
      if (filterTab === 'WARNING' && r.status !== 'WARNING') return false;
      if (filterTab === 'SKIPPED' && r.status !== 'SKIPPED') return false;
      if (filterTab === 'ERROR' && r.status !== 'ERROR') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          r.lotNumber.toLowerCase().includes(q) ||
          (r.partyName && r.partyName.toLowerCase().includes(q)) ||
          (r.qualityName && r.qualityName.toLowerCase().includes(q)) ||
          (r.billNumber && r.billNumber.toLowerCase().includes(q)) ||
          (r.remarks && r.remarks.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [parsedRows, filterTab, searchQuery]);

  const handleToggleConfirmWarning = (rowIndex: number) => {
    setConfirmedWarningIndices((prev) => {
      const next = new Set(prev);
      if (next.has(rowIndex)) {
        next.delete(rowIndex);
      } else {
        next.add(rowIndex);
      }
      return next;
    });
  };

  const handleConfirmAllWarnings = () => {
    const warningIndices = parsedRows
      .filter((r) => r.status === 'WARNING')
      .map((r) => r.rowIndex);
    setConfirmedWarningIndices(new Set(warningIndices));
  };

  const importableRows = useMemo(() => {
    return parsedRows.filter(
      (r) => r.status === 'VALID' || (r.status === 'WARNING' && confirmedWarningIndices.has(r.rowIndex))
    );
  }, [parsedRows, confirmedWarningIndices]);

  const unconfirmedWarningCount = useMemo(() => {
    return parsedRows.filter(
      (r) => r.status === 'WARNING' && !confirmedWarningIndices.has(r.rowIndex)
    ).length;
  }, [parsedRows, confirmedWarningIndices]);

  const selectedRows = useMemo(() => {
    return parsedRows.filter((r) => selectedRowIndices.has(r.rowIndex));
  }, [parsedRows, selectedRowIndices]);

  const selectedImportableRows = useMemo(() => {
    return selectedRows.filter(
      (r) => r.status === 'VALID' || (r.status === 'WARNING' && confirmedWarningIndices.has(r.rowIndex))
    );
  }, [selectedRows, confirmedWarningIndices]);

  const handleToggleSelectRow = (rowIndex: number) => {
    setSelectedRowIndices((prev) => {
      const next = new Set(prev);
      if (next.has(rowIndex)) {
        next.delete(rowIndex);
      } else {
        next.add(rowIndex);
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    const displayedIndices = filteredRows.map((r) => r.rowIndex);
    const allSelected =
      displayedIndices.length > 0 && displayedIndices.every((idx) => selectedRowIndices.has(idx));
    setSelectedRowIndices((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        displayedIndices.forEach((idx) => next.delete(idx));
      } else {
        displayedIndices.forEach((idx) => next.add(idx));
      }
      return next;
    });
  };

  const handleRemoveRow = (rowIndex: number) => {
    setParsedRows((prev) => prev.filter((r) => r.rowIndex !== rowIndex));
    setSelectedRowIndices((prev) => {
      if (prev.has(rowIndex)) {
        const next = new Set(prev);
        next.delete(rowIndex);
        return next;
      }
      return prev;
    });
    setConfirmedWarningIndices((prev) => {
      if (prev.has(rowIndex)) {
        const next = new Set(prev);
        next.delete(rowIndex);
        return next;
      }
      return prev;
    });
  };

  const handleRemoveSelected = () => {
    setParsedRows((prev) => prev.filter((r) => !selectedRowIndices.has(r.rowIndex)));
    setConfirmedWarningIndices((prev) => {
      const next = new Set(prev);
      selectedRowIndices.forEach((idx) => next.delete(idx));
      return next;
    });
    setSelectedRowIndices(new Set());
  };

  const submitRows = async (rowsToImport: ParsedOutwardRow[]) => {
    // Strictly exclude any ERROR, SKIPPED, or unconfirmed WARNING rows from the import payload
    const safeRows = rowsToImport.filter(
      (r) => r.status === 'VALID' || (r.status === 'WARNING' && confirmedWarningIndices.has(r.rowIndex))
    );
    if (safeRows.length === 0) {
      if (unconfirmedWarningCount > 0) {
        setServerError(`Please confirm the ${unconfirmedWarningCount} row(s) with Quality warnings before importing.`);
      } else {
        setServerError('No valid rows to import.');
      }
      return;
    }

    setSubmitting(true);
    setServerError('');
    try {
      const payload = {
        rows: safeRows.map((r) => ({
          lot_number: r.lotNumber,
          outward_date: r.outwardDate,
          outward_takas: r.outwardTakas,
          outward_meters: r.outwardMeters,
          f_meters: r.fMeters || undefined,
          s_meters: r.sMeters || undefined,
          balance_meters: r.balanceMeters || undefined,
          party_name: r.partyName || undefined,
          quality_name: r.qualityName || undefined,
          bill_number: r.billNumber || undefined,
          challan_number: r.billNumber || undefined,
          remarks: undefined,
        })),
      };

      const res = await api.post('/outward/import-lots', payload);

      const clientSkippedLots = parsedRows
        .filter((r) => r.status === 'SKIPPED')
        .map((r) => ({
          lot_number: r.lotNumber,
          reason: 'Already fully outwarded',
        }));

      const backendSkipped = res.data?.skippedLots || [];
      const combinedSkippedLots = [
        ...backendSkipped,
        ...clientSkippedLots.filter(
          (cs) => !backendSkipped.some((bs: any) => String(bs.lot_number).toLowerCase() === String(cs.lot_number).toLowerCase())
        ),
      ];

      setImportResult({
        ...res.data,
        importedCount: res.data?.importedCount ?? safeRows.length,
        skippedCount: combinedSkippedLots.length,
        skippedLots: combinedSkippedLots,
        errorCount: res.data?.errorCount ?? 0,
      });
    } catch (err: any) {
      setServerError(err.response?.data?.message || 'Outward import failed on the server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportValid = () => {
    submitRows(importableRows);
  };

  const handleImportSelected = () => {
    submitRows(selectedImportableRows);
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <Link
            href="/inward"
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
            title="Back to Inward Lots"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {outwardMode === 'MANUAL' ? 'Record Outward' : 'Import Outward Transactions'}
            </h1>
            <p className="text-sm text-slate-500">
              {outwardMode === 'MANUAL'
                ? 'Record manual outward dispatch meters against existing Inward Lots.'
                : 'Upload Excel (.xlsx / .xls) to record lot-level outward Takas and Meters against existing Inward Lots.'}
            </p>
          </div>
        </div>
        <button
          onClick={() => generateOutwardExcelTemplate(targetLot || undefined)}
          className="px-4 py-2 bg-white text-blue-700 border border-blue-300 rounded-lg font-medium hover:bg-blue-50 transition flex items-center justify-center gap-2 shadow-xs w-full sm:w-auto text-center"
        >
          <Download className="w-4 h-4" />
          {targetLot ? `Download Template (${targetLot})` : 'Download Excel Template'}
        </button>
      </div>

      {/* Target Lot Context Banner */}
      {targetLot && (
        <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-indigo-950">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-200 text-indigo-900 uppercase">Lot Context</span>
            <span>Targeting Inward Quality Lot: <strong className="font-mono font-bold text-indigo-900">{targetLot}</strong></span>
          </div>
          <button
            type="button"
            onClick={() => generateOutwardExcelTemplate(targetLot)}
            className="text-xs font-semibold px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition inline-flex items-center gap-1.5 self-start sm:self-auto shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            Download Pre-filled Template
          </button>
        </div>
      )}

      {/* Choice: Manual Entry | Import from Excel */}
      <div className="bg-white p-1.5 rounded-xl border border-slate-200 shadow-xs flex gap-2">
        <button
          type="button"
          onClick={() => setOutwardMode('MANUAL')}
          className={`flex-1 py-2.5 px-4 rounded-lg font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
            outwardMode === 'MANUAL'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200'
          }`}
        >
          <Truck className="w-4 h-4" />
          Manual Entry
        </button>
        <button
          type="button"
          onClick={() => setOutwardMode('EXCEL')}
          className={`flex-1 py-2.5 px-4 rounded-lg font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
            outwardMode === 'EXCEL'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          Import from Excel
        </button>
      </div>

      {/* Manual Outward Entry Form */}
      {outwardMode === 'MANUAL' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-6">
          <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Truck className="w-5 h-5 text-indigo-600" />
                Record Outward
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter outward dispatch meters for this lot. All lot details are loaded automatically.
              </p>
            </div>
            {manualLotData?.id && (
              <Link
                href={manualLotData.inward_type === 'SAMPLE' ? `/inward/sample/${manualLotData.id}` : `/inward/${manualLotData.id}`}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
              >
                ← Back to Lot Details
              </Link>
            )}
          </div>

          {/* Success Alert */}
          {manualSuccess && (
            <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <h4 className="text-sm font-bold text-emerald-950">Outward Recorded Successfully!</h4>
              </div>
              <p className="text-xs text-emerald-800">{manualSuccess.message || 'Transaction saved successfully.'}</p>
              {manualLotData?.id && (
                <div className="pt-1">
                  <Link
                    href={manualLotData.inward_type === 'SAMPLE' ? `/inward/sample/${manualLotData.id}` : `/inward/${manualLotData.id}`}
                    className="text-xs font-semibold text-emerald-900 underline hover:text-emerald-950"
                  >
                    ← Return to Lot Details
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* Error Alert */}
          {(manualError || manualLotError) && (
            <div className="p-4 bg-red-50 border border-red-300 rounded-xl flex items-start gap-2 text-red-800 text-xs">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium">{manualError || manualLotError}</div>
            </div>
          )}

          {loadingManualLot ? (
            <div className="p-8 text-center text-slate-400 text-sm">
              Loading lot information...
            </div>
          ) : (
            <form onSubmit={handleManualSubmit} className="space-y-6">
              {/* Read-only Lot Details Section */}
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  <div>
                    <span className="text-slate-400 uppercase font-semibold block text-[10px]">Lot Number / Lot ID</span>
                    <span className="font-mono font-bold text-slate-900 text-sm mt-0.5 block">{effectiveLotIdentifier}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase font-semibold block text-[10px]">Customer</span>
                    <span className="font-semibold text-slate-800 mt-0.5 block">{customerName}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase font-semibold block text-[10px]">Weaver</span>
                    <span className="font-semibold text-slate-800 mt-0.5 block">{weaverName}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase font-semibold block text-[10px]">Quality</span>
                    <span className="font-semibold text-slate-800 mt-0.5 block">{qualityName}</span>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-3 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <span className="text-slate-400 uppercase font-semibold block text-[10px]">Received Takas</span>
                    <span className="font-mono font-bold text-slate-800 text-xs mt-0.5 block">{receivedTakas} rolls</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase font-semibold block text-[10px]">Received Meters</span>
                    <span className="font-mono font-bold text-slate-800 text-xs mt-0.5 block">{receivedMeters.toFixed(3)} m</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase font-semibold block text-[10px]">Already Outwarded</span>
                    <span className="font-mono font-bold text-slate-800 text-xs mt-0.5 block">
                      {outwardedTakas} rolls / {outwardedMeters.toFixed(3)} m
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase font-semibold block text-[10px]">Remaining Balance</span>
                    <span className="font-mono font-bold text-indigo-700 text-xs mt-0.5 block">
                      {remainingTakas} rolls / {remainingMeters.toFixed(3)} m
                    </span>
                  </div>
                </div>
              </div>

              {/* REQUIRED: Outward Meters */}
              <div className="max-w-md space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Outward Meters <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    max={remainingMeters > 0 ? remainingMeters : 0}
                    disabled={submittingManual || remainingMeters <= 0}
                    placeholder={remainingMeters > 0 ? `e.g. ${remainingMeters.toFixed(2)}` : 'Lot fully outwarded'}
                    value={manualMeters}
                    onChange={(e) => setManualMeters(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-400"
                    required
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-mono">meters</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Available: <strong className="text-emerald-700 font-mono font-bold">{remainingMeters.toFixed(3)} m</strong>
                  {remainingMeters <= 0 && <span className="text-amber-700 font-semibold ml-2">(Lot is fully outwarded)</span>}
                </p>
              </div>

              {/* OPTIONAL: Outward Takas */}
              <div className="max-w-md space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700">
                    Outward Takas <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  {remainingTakas > 0 && (
                    <span className="text-[11px] text-slate-500 font-mono">
                      Available: <strong className="text-indigo-700">{remainingTakas}</strong> rolls
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="number"
                    step="1"
                    min="1"
                    max={remainingTakas > 0 ? remainingTakas : 0}
                    disabled={submittingManual || remainingMeters <= 0}
                    placeholder="Leave blank to outward meters only"
                    value={manualTakas}
                    onChange={(e) => setManualTakas(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-400"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-mono">rolls</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Optional. If left blank, outward dispatch is recorded by meters only without deducting takas.
                </p>
              </div>

              {/* Submit Button */}
              <div>
                <button
                  type="submit"
                  disabled={submittingManual || remainingMeters <= 0 || !manualMeters.trim()}
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg transition inline-flex items-center gap-2 shadow-xs cursor-pointer"
                >
                  {submittingManual ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Recording Outward...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Record Outward</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Excel Import View (Existing flow preserved 100% untouched) */}
      {outwardMode === 'EXCEL' && (
        <>
          {/* Success Notification */}
          {importResult && (
            <div className="p-6 bg-emerald-50 border border-emerald-300 rounded-xl space-y-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
                <div>
                  <h3 className="text-lg font-bold text-emerald-950">Import Complete</h3>
                  <p className="text-sm text-emerald-800">{importResult.message}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
                <div className="bg-white p-3 rounded-lg border border-emerald-200">
                  <span className="text-xs uppercase font-bold text-slate-500">Imported</span>
                  <p className="text-2xl font-bold text-emerald-700 font-mono mt-0.5">{importResult.importedCount ?? 0}</p>
                </div>
                <div className="bg-white p-3 rounded-lg border border-purple-200">
                  <span className="text-xs uppercase font-bold text-slate-500">Skipped</span>
                  <p className="text-2xl font-bold text-purple-700 font-mono mt-0.5">{importResult.skippedCount ?? 0}</p>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200">
                  <span className="text-xs uppercase font-bold text-slate-500">Errors</span>
                  <p className="text-2xl font-bold text-slate-700 font-mono mt-0.5">{importResult.errorCount ?? 0}</p>
                </div>
                <div className="bg-white p-3 rounded-lg border border-emerald-200">
                  <span className="text-xs uppercase font-bold text-slate-500">Batch ID</span>
                  <p className="text-xs font-mono text-slate-700 mt-1 truncate">{importResult.batchId || '—'}</p>
                </div>
              </div>

              {/* Skipped Entries List */}
              {importResult.skippedLots && importResult.skippedLots.length > 0 && (
                <div className="bg-white p-4 rounded-xl border border-purple-200 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Skipped Entries</h4>
                  <ul className="text-xs space-y-1 text-slate-700 font-mono">
                    {importResult.skippedLots.map((s: any, idx: number) => (
                      <li key={idx} className="flex items-center gap-2">
                        <span className="text-purple-600 font-bold">•</span>
                        <span>Lot <strong>{s.lot_number}</strong> — {s.reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={handleReset}
                  className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-700 transition cursor-pointer"
                >
                  Import Another File
                </button>
                <Link
                  href="/inward"
                  className="px-4 py-2 bg-white text-slate-700 border border-slate-300 rounded-lg font-medium hover:bg-slate-50 transition"
                >
                  View Inward Lots
                </Link>
              </div>
            </div>
          )}

      {/* Server Error Notification */}
      {serverError && (
        <div className="p-4 bg-red-50 border border-red-300 text-red-800 rounded-xl flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm font-medium">
            <strong className="font-bold block mb-1">Validation / Import Error:</strong>
            {serverError}
          </div>
          <button onClick={() => setServerError('')} className="text-red-600 hover:text-red-900 font-bold ml-2">
            ?
          </button>
        </div>
      )}

      {/* Step 1: Upload Zone */}
      {!importResult && step === 'UPLOAD' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Upload className="w-5 h-5 text-blue-600" />
              1. Select or Drop Excel File
            </h2>
            {fileName && (
              <button
                onClick={handleReset}
                className="text-xs font-semibold text-red-600 hover:text-red-800 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove file
              </button>
            )}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition flex flex-col items-center justify-center gap-2 ${
              isDragging
                ? 'border-blue-500 bg-blue-50/50'
                : fileName
                ? 'border-emerald-300 bg-emerald-50/30'
                : 'border-slate-300 hover:border-blue-400 bg-slate-50/50 hover:bg-blue-50/20'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
            />
            {fileName ? (
              <>
                <FileSpreadsheet className="w-10 h-10 text-emerald-600" />
                <div>
                  <p className="text-base font-semibold text-slate-900">{fileName}</p>
                  <p className="text-xs text-slate-500">{parsedRows.length} transactions extracted</p>
                </div>
                <span className="text-xs font-bold text-blue-600 hover:underline mt-1">Click to replace file</span>
              </>
            ) : (
              <>
                <Upload className="w-10 h-10 text-slate-400" />
                <div>
                  <p className="text-sm font-semibold text-slate-700">
                    Click to upload or drag & drop an Excel file
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">Supports .xlsx and .xls files</p>
                </div>
              </>
            )}
          </div>
        </div>
      )}



      {/* Step 2: Preview & Validation Table */}
      {!importResult && step === 'PREVIEW' && parsedRows.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-4 p-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Eye className="w-5 h-5 text-blue-600" />
                2. Preview & Validation ({counts.all} transactions)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Review parsed outward transactions with lot/customer/quality matching and independent meter values.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedRowIndices.size > 0 && (
                <button
                  type="button"
                  onClick={handleRemoveSelected}
                  className="text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-lg transition inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  title="Remove selected rows from preview queue"
                >
                  <Trash2 className="w-3.5 h-3.5 text-red-600" />
                  <span>Remove Selected ({selectedRowIndices.size})</span>
                </button>
              )}
              {unconfirmedWarningCount > 0 && (
                <button
                  type="button"
                  onClick={handleConfirmAllWarnings}
                  className="text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 px-3 py-1.5 rounded-lg transition inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  title="Confirm all quality differences"
                >
                  <Check className="w-3.5 h-3.5 text-amber-700" />
                  <span>Confirm All Warnings ({unconfirmedWarningCount})</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleReset}
                className="text-xs font-semibold text-slate-600 hover:text-red-600 bg-white hover:bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg transition inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <span>Change File</span>
              </button>
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
              <button
                onClick={() => setFilterTab('ALL')}
                className={`px-3 py-1 rounded-md transition ${
                  filterTab === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({counts.all})
              </button>
              <button
                onClick={() => setFilterTab('VALID')}
                className={`px-3 py-1 rounded-md transition ${
                  filterTab === 'VALID' ? 'bg-emerald-600 text-white shadow-xs' : 'text-emerald-700 hover:bg-emerald-100/60'
                }`}
              >
                Valid ({counts.valid})
              </button>
              {counts.warning > 0 && (
                <button
                  onClick={() => setFilterTab('WARNING')}
                  className={`px-3 py-1 rounded-md transition ${
                    filterTab === 'WARNING' ? 'bg-amber-600 text-white shadow-xs' : 'text-amber-700 hover:bg-amber-100/60'
                  }`}
                >
                  Notice ({counts.warning})
                </button>
              )}
              {counts.skipped > 0 && (
                <button
                  onClick={() => setFilterTab('SKIPPED')}
                  className={`px-3 py-1 rounded-md transition ${
                    filterTab === 'SKIPPED' ? 'bg-purple-600 text-white shadow-xs' : 'text-purple-700 hover:bg-purple-100/60'
                  }`}
                >
                  Skipped ({counts.skipped})
                </button>
              )}
              {counts.error > 0 && (
                <button
                  onClick={() => setFilterTab('ERROR')}
                  className={`px-3 py-1 rounded-md transition ${
                    filterTab === 'ERROR' ? 'bg-red-600 text-white shadow-xs' : 'text-red-700 hover:bg-red-100/60'
                  }`}
                >
                  Errors ({counts.error})
                </button>
              )}
            </div>
          </div>

          {/* Scanner Stats & Search Bar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            {scannedStats && (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg">
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>Scanned <strong>{scannedStats.totalScanned}</strong> rows</span>
                <span className="text-slate-300">|</span>
                <span>Extracted <strong>{scannedStats.extractedCount}</strong> transactions</span>
                <span className="text-slate-300">|</span>
                <span>Ignored <strong>{scannedStats.ignoredCount}</strong> title/header/Total rows</span>
              </div>
            )}
            <input
              type="text"
              placeholder="Search Lot, Customer, Quality, Bill No..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 w-full sm:w-80 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-96 overflow-y-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-100 sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2 text-center w-8">
                    <input
                      type="checkbox"
                      checked={filteredRows.length > 0 && filteredRows.every((r) => selectedRowIndices.has(r.rowIndex))}
                      onChange={handleToggleSelectAll}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      title="Select all displayed rows"
                    />
                  </th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700 whitespace-nowrap">#</th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700 whitespace-nowrap">Status</th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700 whitespace-nowrap">Lot Match</th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700 whitespace-nowrap">Date</th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700 whitespace-nowrap">Lot No.</th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700 whitespace-nowrap">Bill No.</th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700 whitespace-nowrap">Customer (Party)</th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700 whitespace-nowrap">Quality (Item)</th>
                  <th className="px-3 py-2 text-right font-bold text-slate-700 whitespace-nowrap">fPcs</th>
                  <th className="px-3 py-2 text-right font-bold text-slate-700 whitespace-nowrap">gMts (Grey)</th>
                  <th className="px-3 py-2 text-right font-bold text-slate-700 whitespace-nowrap">fMts (Fin)</th>
                  <th className="px-3 py-2 text-right font-bold text-slate-700 whitespace-nowrap">sMts (Sort)</th>
                  <th className="px-3 py-2 text-right font-bold text-slate-700 whitespace-nowrap">Bal gMts</th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700 whitespace-nowrap">Validation Details</th>
                  <th className="px-3 py-2 text-center font-bold text-slate-700 whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={16} className="px-4 py-8 text-center text-slate-400">
                      No rows match the selected filter.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => (
                    <tr
                      key={row.rowIndex}
                      className={
                        row.status === 'ERROR'
                          ? 'bg-red-50/50 hover:bg-red-50'
                          : row.status === 'SKIPPED'
                          ? 'bg-purple-50/30 hover:bg-purple-50/60'
                          : row.status === 'WARNING'
                          ? 'bg-amber-50/40 hover:bg-amber-50/70'
                          : 'hover:bg-slate-50'
                      }
                    >
                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={selectedRowIndices.has(row.rowIndex)}
                          onChange={() => handleToggleSelectRow(row.rowIndex)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-500">{row.rowIndex}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {row.status === 'VALID' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <Check className="w-3 h-3" /> Valid
                          </span>
                        )}
                        {row.status === 'WARNING' && (
                          confirmedWarningIndices.has(row.rowIndex) ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200" title="Quality mismatch confirmed">
                              <Check className="w-3 h-3 text-emerald-600" /> Notice (Confirmed)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200" title="Requires user confirmation">
                              <AlertTriangle className="w-3 h-3 text-amber-600" /> Notice
                            </span>
                          )
                        )}
                        {row.status === 'SKIPPED' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                            Skipped
                          </span>
                        )}
                        {row.status === 'ERROR' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-800 border border-red-200">
                            <AlertCircle className="w-3 h-3" /> Error
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {row.matchStatus === 'MATCHED' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200" title={row.matchDetail}>
                            <Check className="w-3 h-3" /> {row.matchedLotCode || 'Matched'}
                          </span>
                        )}
                        {row.matchStatus === 'NOT_FOUND' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-800 border border-red-200" title={row.matchDetail}>
                            <AlertCircle className="w-3 h-3" /> Not Found
                          </span>
                        )}
                        {row.matchStatus === 'AMBIGUOUS' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200" title={row.matchDetail}>
                            <AlertTriangle className="w-3 h-3" /> Ambiguous
                          </span>
                        )}
                        {(!row.matchStatus || row.matchStatus === 'PENDING') && (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap font-mono text-slate-700">
                        {row.outwardDate}
                        {row.isDateDefaulted && <span className="text-[10px] text-slate-400 ml-1">(today)</span>}
                      </td>
                      <td className="px-3 py-2 font-bold font-mono text-blue-900 whitespace-nowrap">
                        {row.lotNumber || <span className="text-red-500 font-normal italic">Missing</span>}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-700 whitespace-nowrap">
                        {row.billNumber || <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-3 py-2 text-slate-800 font-medium whitespace-nowrap">
                        {row.partyName || <span className="text-red-500 font-normal italic">Missing</span>}
                      </td>
                      <td className="px-3 py-2 text-slate-800 whitespace-nowrap">
                        {row.qualityName || <span className="text-red-500 font-normal italic">Missing</span>}
                      </td>
                      <td className="px-3 py-2 text-right font-bold font-mono text-slate-900">
                        {row.outwardTakas !== undefined ? row.outwardTakas : 0}
                      </td>
                      <td className="px-3 py-2 text-right font-bold font-mono text-emerald-700">
                        {row.outwardMeters ? `${row.outwardMeters} m` : <span className="text-red-500 font-normal italic">Missing</span>}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-600">
                        {row.fMeters ? `${row.fMeters} m` : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-600">
                        {row.sMeters ? `${row.sMeters} m` : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-600 whitespace-nowrap">
                        {row.balanceMeters !== undefined ? (
                          parseFloat(row.balanceMeters) <= 0.001 || row.balanceMeters === '' ? (
                            <span className="text-emerald-700 font-semibold">{row.balanceMeters || '0'} (Full)</span>
                          ) : (
                            <span className="text-amber-700 font-semibold">{row.balanceMeters} (Part)</span>
                          )
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {row.status === 'SKIPPED' && (
                          <span className="text-purple-700 font-medium">
                            Already fully outwarded
                          </span>
                        )}
                        {row.status !== 'SKIPPED' && row.errors.length > 0 && (
                          <ul className="text-red-700 list-disc list-inside space-y-0.5">
                            {row.errors.map((e, i) => (
                              <li key={i}>{e}</li>
                            ))}
                          </ul>
                        )}
                        {row.status !== 'SKIPPED' && row.warnings.length > 0 && (
                          <div className="space-y-1.5">
                            <ul className="text-amber-800 list-disc list-inside space-y-0.5">
                              {row.warnings.map((w, i) => (
                                <li key={i}>{w}</li>
                              ))}
                            </ul>
                            {row.qualityDiffers && (
                              <label className="inline-flex items-center gap-1.5 px-2 py-1 bg-amber-100/80 hover:bg-amber-200/80 border border-amber-300 rounded cursor-pointer text-[11px] font-semibold text-amber-900 transition select-none">
                                <input
                                  type="checkbox"
                                  checked={confirmedWarningIndices.has(row.rowIndex)}
                                  onChange={() => handleToggleConfirmWarning(row.rowIndex)}
                                  className="rounded border-amber-400 text-amber-600 focus:ring-amber-500 cursor-pointer"
                                />
                                <span>
                                  {confirmedWarningIndices.has(row.rowIndex)
                                    ? '✓ Confirmed: Outward anyway'
                                    : 'Confirm & allow outward for this lot'}
                                </span>
                              </label>
                            )}
                          </div>
                        )}
                        {row.status !== 'SKIPPED' && row.errors.length === 0 && row.warnings.length === 0 && (
                          <span className="text-emerald-700">Ready to outward</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(row.rowIndex)}
                          className="text-slate-400 hover:text-red-600 p-1 hover:bg-red-50 rounded transition cursor-pointer"
                          title="Remove row from queue"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Action Bar */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pt-4 border-t border-slate-200">
            <div className="text-xs text-slate-500 space-y-1">
              {counts.error > 0 && (
                <span className="text-amber-700 font-medium flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    <strong className="font-semibold text-red-600">{counts.error} row(s)</strong> contain errors. Valid rows can still be imported.
                  </span>
                </span>
              )}
              {counts.skipped > 0 && (
                <span className="text-purple-700 font-medium flex items-center gap-1.5">
                  <span>{counts.skipped} lot(s) are already fully outwarded and will be skipped.</span>
                </span>
              )}
              {unconfirmedWarningCount > 0 && (
                <span className="text-amber-700 font-medium flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    <strong className="font-semibold text-amber-800">{unconfirmedWarningCount} row(s)</strong> have Quality differences requiring confirmation before importing.
                  </span>
                </span>
              )}
              {counts.error === 0 && unconfirmedWarningCount === 0 && (
                <span className="text-emerald-700 font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  {importableRows.length} row(s) ready for outward import.
                </span>
              )}
              {selectedRowIndices.size > 0 && (
                <div className="text-slate-500">
                  <strong className="font-semibold text-slate-700">{selectedRowIndices.size}</strong> row(s) selected
                  {selectedRows.length !== selectedImportableRows.length && (
                    <span className="text-amber-600 ml-1 font-medium">
                      ({selectedImportableRows.length} importable, {selectedRows.length - selectedImportableRows.length} excluded)
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedRowIndices.size > 0 && (
                <button
                  type="button"
                  onClick={handleImportSelected}
                  disabled={selectedImportableRows.length === 0 || submitting}
                  className={`px-4 py-2 rounded-lg font-bold text-xs transition flex items-center gap-1.5 shadow-xs ${
                    selectedImportableRows.length === 0 || submitting
                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      : 'bg-blue-600 text-white hover:bg-blue-700 cursor-pointer'
                  }`}
                  title={
                    selectedImportableRows.length === 0
                      ? 'No valid/confirmed rows selected'
                      : `Import ${selectedImportableRows.length} selected valid row(s)`
                  }
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Importing...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Import Selected ({selectedImportableRows.length})</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={handleImportValid}
                disabled={importableRows.length === 0 || submitting}
                className={`px-5 py-2 rounded-lg font-bold text-xs transition flex items-center gap-1.5 shadow-xs ${
                  importableRows.length === 0 || submitting
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer'
                }`}
                title={
                  unconfirmedWarningCount > 0 && importableRows.length === 0
                    ? 'Please confirm quality warnings above before importing'
                    : `Import ${importableRows.length} valid row(s)`
                }
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Importing...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Import Valid ({importableRows.length})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}

export default function OutwardExcelImportPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading outward import...</div>}>
      <OutwardExcelImportContent />
    </Suspense>
  );
}
