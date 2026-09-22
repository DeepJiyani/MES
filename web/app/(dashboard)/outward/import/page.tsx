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
  Columns,
  Truck,
} from 'lucide-react';
import {
  OUTWARD_IMPORT_FIELDS,
  readExcelSheetHeadersAndSamples,
  applyColumnMapping,
} from '@/lib/excel-column-mapper';
import { ExcelColumnMappingStep } from '@/components/excel/ExcelColumnMappingStep';

interface ParsedOutwardRow {
  rowIndex: number;
  rawDate: string;
  outwardDate: string;
  isDateDefaulted: boolean;
  lotNumber: string;
  outwardTakas?: number;
  outwardMeters?: string;
  challanNumber?: string;
  remarks?: string;
  status: 'VALID' | 'WARNING' | 'ERROR';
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
      if (parsedTakas > remainingTakas) {
        setManualError(`Outward Takas (${parsedTakas}) exceeds available remaining takas (${remainingTakas}).`);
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

  const [step, setStep] = useState<'UPLOAD' | 'MAPPING' | 'PREVIEW'>('UPLOAD');
  const [fileName, setFileName] = useState('');
  const [loadedWorkbook, setLoadedWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [availableSheets, setAvailableSheets] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [rawJsonRows, setRawJsonRows] = useState<any[]>([]);
  const [detectedHeaders, setDetectedHeaders] = useState<string[]>([]);
  const [sampleValues, setSampleValues] = useState<Record<string, any[]>>({});
  const [activeMapping, setActiveMapping] = useState<Record<string, string | null>>({});

  const [rawRows, setRawRows] = useState<any[]>([]);
  const [parsedRows, setParsedRows] = useState<ParsedOutwardRow[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [filterTab, setFilterTab] = useState<'ALL' | 'VALID' | 'WARNING' | 'ERROR'>('ALL');
  const [searchQuery, setSearchQuery] = useState(targetLot);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [importResult, setImportResult] = useState<any | null>(null);

  const parseFrontendDate = (val: any): { formatted: string; isValid: boolean; isDefaulted: boolean; rawDisplay: string } => {
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) {
      return { formatted: todayStr, isValid: true, isDefaulted: true, rawDisplay: '' };
    }

    if (val instanceof Date && !isNaN(val.getTime())) {
      const y = val.getFullYear();
      const m = String(val.getMonth() + 1).padStart(2, '0');
      const d = String(val.getDate()).padStart(2, '0');
      return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: false, rawDisplay: `${d}/${m}/${y}` };
    }

    if (typeof val === 'number') {
      const jsDate = new Date(Math.round((val - 25569) * 86400 * 1000));
      if (!isNaN(jsDate.getTime())) {
        const y = jsDate.getUTCFullYear();
        const m = String(jsDate.getUTCMonth() + 1).padStart(2, '0');
        const d = String(jsDate.getUTCDate()).padStart(2, '0');
        return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: false, rawDisplay: `${d}/${m}/${y}` };
      }
    }

    const str = String(val).trim();

    const isoMatch = str.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:T.*)?$/);
    if (isoMatch) {
      const y = parseInt(isoMatch[1], 10);
      const m = parseInt(isoMatch[2], 10);
      const d = parseInt(isoMatch[3], 10);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        const dt = new Date(y, m - 1, d);
        if (dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d) {
          const formatted = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          return { formatted, isValid: true, isDefaulted: false, rawDisplay: str };
        }
      }
    }

    const dmyMatch = str.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
    if (dmyMatch) {
      const d = parseInt(dmyMatch[1], 10);
      const m = parseInt(dmyMatch[2], 10);
      const y = parseInt(dmyMatch[3], 10);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        const dt = new Date(y, m - 1, d);
        if (dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d) {
          const formatted = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          return { formatted, isValid: true, isDefaulted: false, rawDisplay: str };
        }
      }
    }

    const parsed = new Date(str);
    if (!isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      const d = String(parsed.getDate()).padStart(2, '0');
      return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: false, rawDisplay: str };
    }

    return { formatted: '', isValid: false, isDefaulted: false, rawDisplay: str };
  };

  const findColumnValue = (row: any, aliases: string[]): any => {
    const keys = Object.keys(row);
    for (const alias of aliases) {
      const matchedKey = keys.find((k) => k.trim().toLowerCase() === alias.toLowerCase());
      if (matchedKey && row[matchedKey] !== undefined && row[matchedKey] !== null) {
        return row[matchedKey];
      }
    }
    return '';
  };

  const validateAndMapRows = useCallback((rows: any[]): ParsedOutwardRow[] => {
    const result: ParsedOutwardRow[] = [];
    const lotOccurrences = new Map<string, number[]>();

    rows.forEach((row, idx) => {
      const rawDateVal = findColumnValue(row, ['Outward Date', 'Date', 'OutwardDate', 'Dispatch Date', 'Outward_Date']);
      const rawLotVal = findColumnValue(row, ['Lot Number', 'Lot No', 'Lot', 'Lot ID', 'LotID', 'Lot_Number']);
      const rawTakasVal = findColumnValue(row, ['Outward Takas', 'Takas', 'Taka', 'OutwardTakas', 'Rolls', 'Outward_Takas']);
      const rawMetersVal = findColumnValue(row, ['Outward Meters', 'Meters', 'Meter', 'OutwardMeters', 'Length', 'Outward_Meters']);
      const rawChallanVal = findColumnValue(row, ['Challan Number', 'Challan No', 'Challan', 'DC Number', 'DC No', 'Challan_Number']);
      const rawRemarksVal = findColumnValue(row, ['Remarks', 'Remark', 'Notes', 'Description']);

      const errors: string[] = [];
      const warnings: string[] = [];

      // 1. Validate Date
      const dateRes = parseFrontendDate(rawDateVal);
      if (!dateRes.isValid) {
        errors.push(`Invalid Outward Date "${dateRes.rawDisplay}". Please use DD/MM/YYYY or YYYY-MM-DD.`);
      }

      // 2. Validate Lot Number
      const lotNumber = String(rawLotVal || '').trim();
      if (!lotNumber) {
        errors.push('Lot Number is required');
      }

      // 3. Validate Outward Takas (Optional)
      let outwardTakas = 0;
      if (rawTakasVal !== '' && rawTakasVal !== undefined && rawTakasVal !== null) {
        const takasNum = Number(rawTakasVal);
        if (isNaN(takasNum) || takasNum < 0 || !Number.isInteger(takasNum)) {
          errors.push(`Outward Takas must be a non-negative integer (got "${rawTakasVal}")`);
        } else {
          outwardTakas = takasNum;
        }
      }

      // 4. Validate Outward Meters
      let outwardMeters: string | undefined = undefined;
      if (rawMetersVal === '' || rawMetersVal === undefined || rawMetersVal === null) {
        errors.push('Outward Meters is required');
      } else {
        const metersNum = parseFloat(String(rawMetersVal));
        if (isNaN(metersNum) || metersNum <= 0) {
          errors.push(`Outward Meters must be positive (got "${rawMetersVal}")`);
        } else {
          outwardMeters = metersNum.toFixed(3);
        }
      }

      // Check multiple occurrences in same file
      if (lotNumber) {
        const key = lotNumber.toLowerCase();
        const existing = lotOccurrences.get(key) || [];
        existing.push(idx + 1);
        lotOccurrences.set(key, existing);
      }

      result.push({
        rowIndex: idx + 1,
        rawDate: dateRes.rawDisplay,
        outwardDate: dateRes.formatted,
        isDateDefaulted: dateRes.isDefaulted,
        lotNumber,
        outwardTakas,
        outwardMeters,
        challanNumber: rawChallanVal ? String(rawChallanVal).trim() : undefined,
        remarks: rawRemarksVal ? String(rawRemarksVal).trim() : undefined,
        status: errors.length > 0 ? 'ERROR' : 'VALID',
        errors,
        warnings,
      });
    });

    // Add informational warnings for lots appearing multiple times
    result.forEach((r) => {
      if (r.lotNumber) {
        const rowsForLot = lotOccurrences.get(r.lotNumber.toLowerCase()) || [];
        if (rowsForLot.length > 1) {
          r.warnings.push(`Lot "${r.lotNumber}" appears ${rowsForLot.length} times in this file (Rows: ${rowsForLot.join(', ')}). Multiple outward events for the same lot will be processed sequentially.`);
          if (r.status !== 'ERROR') {
            r.status = 'WARNING';
          }
        }
      }
    });

    return result;
  }, []);

  const handleFileUpload = (file: File) => {
    if (!file) return;
    setFileName(file.name);
    setServerError('');
    setImportResult(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array', cellDates: true });
        setLoadedWorkbook(workbook);

        const sheetNames = workbook.SheetNames;
        setAvailableSheets(sheetNames);

        const sheetName =
          sheetNames.find((s) => !s.toLowerCase().includes('instruction')) ||
          sheetNames[0];
        setSelectedSheet(sheetName);

        const worksheet = workbook.Sheets[sheetName];
        const jsonRows: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

        if (!jsonRows || jsonRows.length === 0) {
          setServerError('The uploaded Excel file contains no data rows.');
          setRawRows([]);
          setRawJsonRows([]);
          setParsedRows([]);
          return;
        }

        const { headers, sampleValues: samples } = readExcelSheetHeadersAndSamples(worksheet);
        if (!headers || headers.length === 0) {
          setServerError('The uploaded Excel file contains no header row.');
          setRawRows([]);
          setRawJsonRows([]);
          setParsedRows([]);
          return;
        }

        setRawJsonRows(jsonRows);
        setDetectedHeaders(headers);
        setSampleValues(samples);
        setStep('MAPPING');
      } catch (err: any) {
        setServerError(`Failed to parse Excel file: ${err.message}`);
        setRawRows([]);
        setRawJsonRows([]);
        setParsedRows([]);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleSheetChange = (newSheet: string) => {
    setSelectedSheet(newSheet);
    if (!loadedWorkbook) return;
    const worksheet = loadedWorkbook.Sheets[newSheet];
    if (!worksheet) return;
    const jsonRows: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
    const { headers, sampleValues: samples } = readExcelSheetHeadersAndSamples(worksheet);
    setRawJsonRows(jsonRows);
    setDetectedHeaders(headers);
    setSampleValues(samples);
  };

  const handleConfirmMapping = (confirmedMapping: Record<string, string | null>) => {
    setActiveMapping(confirmedMapping);
    const normalizedRows = applyColumnMapping(rawJsonRows, confirmedMapping, OUTWARD_IMPORT_FIELDS);
    setRawRows(normalizedRows);
    setParsedRows(validateAndMapRows(normalizedRows));
    setStep('PREVIEW');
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
    setLoadedWorkbook(null);
    setAvailableSheets([]);
    setSelectedSheet('');
    setRawJsonRows([]);
    setDetectedHeaders([]);
    setSampleValues({});
    setActiveMapping({});
    setRawRows([]);
    setParsedRows([]);
    setServerError('');
    setImportResult(null);
    setStep('UPLOAD');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const counts = useMemo(() => {
    let valid = 0;
    let warning = 0;
    let error = 0;
    parsedRows.forEach((r) => {
      if (r.status === 'VALID') valid++;
      else if (r.status === 'WARNING') warning++;
      else if (r.status === 'ERROR') error++;
    });
    return { all: parsedRows.length, valid, warning, error };
  }, [parsedRows]);

  const filteredRows = useMemo(() => {
    return parsedRows.filter((r) => {
      if (filterTab === 'VALID' && r.status !== 'VALID') return false;
      if (filterTab === 'WARNING' && r.status !== 'WARNING') return false;
      if (filterTab === 'ERROR' && r.status !== 'ERROR') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          r.lotNumber.toLowerCase().includes(q) ||
          (r.challanNumber && r.challanNumber.toLowerCase().includes(q)) ||
          (r.remarks && r.remarks.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [parsedRows, filterTab, searchQuery]);

  const handleConfirmImport = async () => {
    if (counts.error > 0) {
      setServerError(`Please resolve the ${counts.error} error row(s) before importing.`);
      return;
    }
    if (parsedRows.length === 0) {
      setServerError('No rows to import.');
      return;
    }

    setSubmitting(true);
    setServerError('');
    try {
      const payload = {
        rows: parsedRows.map((r) => ({
          lot_number: r.lotNumber,
          outward_date: r.outwardDate,
          outward_takas: r.outwardTakas,
          outward_meters: r.outwardMeters,
          challan_number: r.challanNumber || undefined,
          remarks: r.remarks || undefined,
        })),
      };

      const res = await api.post('/outward/import-lots', payload);
      setImportResult(res.data);
    } catch (err: any) {
      setServerError(err.response?.data?.message || 'Outward import failed on the server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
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
          className="px-4 py-2 bg-white text-blue-700 border border-blue-300 rounded-lg font-medium hover:bg-blue-50 transition flex items-center gap-2 shadow-xs"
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
              <h3 className="text-lg font-bold text-emerald-950">Import Successful!</h3>
              <p className="text-sm text-emerald-800">{importResult.message}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2">
            <div className="bg-white p-3 rounded-lg border border-emerald-200">
              <span className="text-xs uppercase font-bold text-slate-500">Transactions Imported</span>
              <p className="text-2xl font-bold text-emerald-700 font-mono mt-0.5">{importResult.importedCount}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border border-emerald-200 col-span-2">
              <span className="text-xs uppercase font-bold text-slate-500">Batch ID</span>
              <p className="text-xs font-mono text-slate-700 mt-1 truncate">{importResult.batchId}</p>
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button
              onClick={handleReset}
              className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-700 transition"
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
                  <p className="text-xs text-slate-500">{rawRows.length} rows detected & parsed</p>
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

      {/* Column Mapping Step */}
      {!importResult && step === 'MAPPING' && (
        <ExcelColumnMappingStep
          fileName={fileName}
          sheetName={selectedSheet}
          availableSheets={availableSheets}
          onSheetChange={handleSheetChange}
          headers={detectedHeaders}
          sampleValues={sampleValues}
          systemFields={OUTWARD_IMPORT_FIELDS}
          initialMapping={activeMapping}
          onConfirmMapping={handleConfirmMapping}
          onCancel={handleReset}
          title="Outward Lots — Column Mapping"
          subtitle="Confirm how columns in your file map to outward transaction fields (Lot Number, Takas, Meters, etc.)."
        />
      )}

      {/* Step 2: Preview & Validation Table */}
      {!importResult && step === 'PREVIEW' && parsedRows.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-4 p-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Eye className="w-5 h-5 text-blue-600" />
                2. Preview & Validation ({counts.all} rows)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Verify parsed lot numbers, takas, and meters before confirming transaction.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setStep('MAPPING')}
                className="text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 px-3 py-1.5 rounded-lg transition inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                title="Edit column mappings"
              >
                <Columns className="w-3.5 h-3.5 text-blue-600" />
                <span>Edit Mapping</span>
              </button>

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

          {/* Search bar */}
          <div className="flex items-center gap-3">
            <input
              type="text"
              placeholder="Filter preview by Lot Number, Challan, Remarks..."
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
                  <th className="px-3 py-2 text-left font-bold text-slate-700">#</th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700">Status</th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700">Outward Date</th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700">Lot Number</th>
                  <th className="px-3 py-2 text-right font-bold text-slate-700">Outward Takas</th>
                  <th className="px-3 py-2 text-right font-bold text-slate-700">Outward Meters</th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700">Challan Number</th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700">Remarks</th>
                  <th className="px-3 py-2 text-left font-bold text-slate-700">Validation Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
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
                          : row.status === 'WARNING'
                          ? 'bg-amber-50/40 hover:bg-amber-50/70'
                          : 'hover:bg-slate-50'
                      }
                    >
                      <td className="px-3 py-2 font-mono text-slate-500">{row.rowIndex}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {row.status === 'VALID' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <Check className="w-3 h-3" /> Valid
                          </span>
                        )}
                        {row.status === 'WARNING' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            <AlertTriangle className="w-3 h-3" /> Notice
                          </span>
                        )}
                        {row.status === 'ERROR' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-800 border border-red-200">
                            <AlertCircle className="w-3 h-3" /> Error
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap font-mono text-slate-700">
                        {row.outwardDate}
                        {row.isDateDefaulted && <span className="text-[10px] text-slate-400 ml-1">(today)</span>}
                      </td>
                      <td className="px-3 py-2 font-bold font-mono text-blue-900 whitespace-nowrap">
                        {row.lotNumber || <span className="text-red-500 font-normal italic">Missing</span>}
                      </td>
                      <td className="px-3 py-2 text-right font-bold font-mono text-slate-900">
                        {row.outwardTakas !== undefined ? row.outwardTakas : <span className="text-red-500 font-normal italic">—</span>}
                      </td>
                      <td className="px-3 py-2 text-right font-bold font-mono text-slate-900">
                        {row.outwardMeters !== undefined ? `${row.outwardMeters} m` : <span className="text-red-500 font-normal italic">—</span>}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-700 whitespace-nowrap">
                        {row.challanNumber || <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-3 py-2 text-slate-600 max-w-xs truncate" title={row.remarks}>
                        {row.remarks || <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {row.errors.length > 0 && (
                          <ul className="text-red-700 list-disc list-inside space-y-0.5">
                            {row.errors.map((e, i) => (
                              <li key={i}>{e}</li>
                            ))}
                          </ul>
                        )}
                        {row.warnings.length > 0 && (
                          <ul className="text-amber-800 list-disc list-inside space-y-0.5">
                            {row.warnings.map((w, i) => (
                              <li key={i}>{w}</li>
                            ))}
                          </ul>
                        )}
                        {row.errors.length === 0 && row.warnings.length === 0 && (
                          <span className="text-emerald-700">Ready to outward</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Action Bar */}
          <div className="flex flex-col sm:flex-row justify-between items-center gap-3 pt-4 border-t border-slate-200">
            <div className="text-xs text-slate-500">
              {counts.error > 0 ? (
                <span className="text-red-600 font-bold flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  Cannot import while {counts.error} row(s) contain errors. Please fix Excel and re-upload.
                </span>
              ) : (
                <span className="text-emerald-700 font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  All {counts.valid + counts.warning} row(s) are valid for transactional outward import.
                </span>
              )}
            </div>

            <button
              onClick={handleConfirmImport}
              disabled={counts.error > 0 || counts.all === 0 || submitting}
              className={`px-6 py-2.5 rounded-lg font-bold text-sm transition flex items-center gap-2 shadow-sm ${
                counts.error > 0 || counts.all === 0 || submitting
                  ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer'
              }`}
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Importing Outward Transactions...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  Confirm & Import ({counts.valid + counts.warning} Rows)
                </>
              )}
            </button>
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
