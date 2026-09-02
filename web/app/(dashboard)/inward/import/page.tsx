/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import { api } from '@/lib/api';
import { generateInwardExcelTemplate } from '@/lib/excel-template';
import {
  Upload,
  Download,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Layers,
  ArrowLeft,
  FileSpreadsheet,
  RefreshCw,
  Eye,
  Check,
} from 'lucide-react';

interface ParsedLotRow {
  rowIndex: number;
  // Raw Excel values
  rawCustomer: string;
  rawWeaver: string;
  rawQuality: string;
  rawGsm: string;
  rawGlm: string;
  rawColor: string;
  rawChallan: string;
  rawLotNumber: string;
  rawMeters: string;
  rawKg: string;
  rawTakas: string;
  rawDescription: string;

  // Resolved entities
  customerId?: string;
  customerName?: string;
  weaverId?: string;
  weaverName?: string;
  qualityId?: string;
  qualityName?: string;
  colorId?: string;
  colorName?: string;

  // Normalized values
  totalReceivedMeters?: string;
  receivedKg?: string;
  receivedTakas?: number;
  glm?: string;
  description?: string;
  challanNumber?: string;
  lotNumber?: string;

  // Status & Validation
  status: 'VALID' | 'WARNING' | 'ERROR';
  errors: string[];
  warnings: string[];
}

export default function InwardExcelImportPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Master data
  const [customers, setCustomers] = useState<any[]>([]);
  const [weavers, setWeavers] = useState<any[]>([]);
  const [qualities, setQualities] = useState<any[]>([]);
  const [colors, setColors] = useState<any[]>([]);
  const [loadingMasters, setLoadingMasters] = useState(true);

  // File & parsed data
  const [fileName, setFileName] = useState('');
  const [rawRows, setRawRows] = useState<any[]>([]);
  const [parsedRows, setParsedRows] = useState<ParsedLotRow[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  // Filter in preview
  const [filterTab, setFilterTab] = useState<'ALL' | 'VALID' | 'WARNING' | 'ERROR'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Submit states
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [importResult, setImportResult] = useState<any | null>(null);

  // Load masters
  useEffect(() => {
    setLoadingMasters(true);
    Promise.all([
      api.get('/customers').catch(() => ({ data: [] })),
      api.get('/weavers').catch(() => ({ data: [] })),
      api.get('/qualities').catch(() => ({ data: [] })),
      api.get('/colors').catch(() => ({ data: [] })),
    ])
      .then(([cRes, wRes, qRes, colRes]) => {
        setCustomers((cRes.data || []).filter((c: any) => c.is_active !== false));
        setWeavers((wRes.data || []).filter((w: any) => w.is_active !== false));
        setQualities((qRes.data || []).filter((q: any) => q.is_active !== false));
        setColors((colRes.data || []).filter((c: any) => c.is_active !== false));
      })
      .finally(() => setLoadingMasters(false));
  }, []);

  // Header detection helper
  const findColumnValue = (row: any, aliases: string[]): string => {
    const keys = Object.keys(row);
    for (const alias of aliases) {
      const matchedKey = keys.find((k) => k.trim().toLowerCase() === alias.toLowerCase());
      if (matchedKey && row[matchedKey] !== undefined && row[matchedKey] !== null) {
        return String(row[matchedKey]).trim();
      }
    }
    return '';
  };

  // Process rows with master data matching & validation
  const validateAndMapRows = useCallback((rows: any[]): ParsedLotRow[] => {
    const result: ParsedLotRow[] = [];
    const intraFileKeys = new Map<string, number>();

    rows.forEach((row, idx) => {
      const rawCustomer = findColumnValue(row, ['Customer', 'Customer Name', 'Customer Code', 'Cust', 'Party', 'Client']);
      const rawWeaver = findColumnValue(row, ['Weaver', 'Weaver Name', 'Weaver Code', 'Mill', 'Loom']);
      const rawQuality = findColumnValue(row, ['Quality', 'Fabric Quality', 'Quality Name', 'Quality Code', 'Item', 'Fabric']);
      const rawGsm = findColumnValue(row, ['GSM', 'G.S.M.', 'Weight GSM', 'Gsm']);
      const rawGlm = findColumnValue(row, ['GLM', 'G.L.M.', 'Weight GLM', 'Glm']);
      const rawColor = findColumnValue(row, ['Color', 'Colour', 'Shade', 'Color Name', 'Color Code']);
      const rawChallan = findColumnValue(row, ['Challan Number', 'Challan No', 'Challan', 'Challan #', 'Delivery Challan', 'DC No']);
      const rawLotNumber = findColumnValue(row, ['Lot Number', 'Lot No', 'Lot', 'Lot #', 'Batch Number', 'Batch No']);
      const rawMeters = findColumnValue(row, ['Received Meters', 'Meters', 'Total Meters', 'Length', 'Mtrs', 'Qty (Mtrs)']);
      const rawKg = findColumnValue(row, ['Received KGs', 'Received Kg', 'KGs', 'Weight', 'Weight (kg)', 'Kg', 'Gross Kg', 'Net Kg']);
      const rawTakas = findColumnValue(row, ['Received Takas', 'Takas', 'Rolls', 'No of Rolls', 'No. of Takas', 'Total Rolls', 'Pcs', 'Pieces']);
      const rawDescription = findColumnValue(row, ['Description', 'Remarks', 'Notes', 'Comment', 'Comments']);

      // Skip totally blank rows
      if (
        !rawCustomer &&
        !rawQuality &&
        !rawMeters &&
        !rawTakas &&
        !rawChallan &&
        !rawLotNumber
      ) {
        return;
      }

      const errors: string[] = [];
      const warnings: string[] = [];

      // 1. Resolve Customer (Required)
      let matchedCustomer: any = null;
      if (!rawCustomer) {
        errors.push('Customer is required');
      } else {
        const custMatches = customers.filter(
          (c) =>
            c.company_name?.trim().toLowerCase() === rawCustomer.toLowerCase() ||
            c.customer_code?.trim().toLowerCase() === rawCustomer.toLowerCase()
        );
        if (custMatches.length === 1) {
          matchedCustomer = custMatches[0];
        } else if (custMatches.length > 1) {
          errors.push(`Multiple customers match "${rawCustomer}". Use Customer Code.`);
        } else {
          errors.push(`Customer "${rawCustomer}" not found in master data`);
        }
      }

      // 2. Resolve Weaver (Optional)
      let matchedWeaver: any = null;
      if (rawWeaver) {
        const weaverMatches = weavers.filter(
          (w) =>
            w.weaver_name?.trim().toLowerCase() === rawWeaver.toLowerCase() ||
            w.weaver_code?.trim().toLowerCase() === rawWeaver.toLowerCase()
        );
        if (weaverMatches.length === 1) {
          matchedWeaver = weaverMatches[0];
        } else if (weaverMatches.length > 1) {
          errors.push(`Multiple weavers match "${rawWeaver}". Use Weaver Code.`);
        } else {
          errors.push(`Weaver "${rawWeaver}" not found in master data`);
        }
      }

      // 3. Resolve Quality (Required) + GSM Disambiguation
      let matchedQuality: any = null;
      if (!rawQuality) {
        errors.push('Fabric Quality is required');
      } else {
        const qualCandidates = qualities.filter(
          (q) =>
            q.quality_name?.trim().toLowerCase() === rawQuality.toLowerCase() ||
            q.quality_code?.trim().toLowerCase() === rawQuality.toLowerCase()
        );

        if (qualCandidates.length === 1) {
          matchedQuality = qualCandidates[0];
        } else if (qualCandidates.length > 1) {
          // Try GSM disambiguation if provided
          if (rawGsm && !isNaN(parseFloat(rawGsm))) {
            const gsmNum = parseFloat(rawGsm);
            const gsmMatches = qualCandidates.filter(
              (q) => q.weight_gsm && Math.abs(parseFloat(q.weight_gsm) - gsmNum) <= 1.0
            );
            if (gsmMatches.length === 1) {
              matchedQuality = gsmMatches[0];
            } else {
              errors.push(
                `Multiple qualities match "${rawQuality}" and GSM (${rawGsm}). Please specify exact Quality Code.`
              );
            }
          } else {
            errors.push(`Multiple qualities match "${rawQuality}". Use Quality Code or specify GSM.`);
          }
        } else {
          errors.push(`Quality "${rawQuality}" not found in master data`);
        }

        // GSM Mismatch Warning on matched Quality
        if (matchedQuality && rawGsm && !isNaN(parseFloat(rawGsm)) && matchedQuality.weight_gsm) {
          const masterGsm = parseFloat(matchedQuality.weight_gsm);
          const rowGsm = parseFloat(rawGsm);
          if (Math.abs(masterGsm - rowGsm) > 1.0) {
            warnings.push(`Excel GSM (${rowGsm}) differs from Quality master (${masterGsm} GSM)`);
          }
        }
      }

      // 4. Resolve Color (Optional)
      let matchedColor: any = null;
      if (rawColor) {
        const colMatches = colors.filter(
          (c) =>
            c.color_name?.trim().toLowerCase() === rawColor.toLowerCase() ||
            c.color_code?.trim().toLowerCase() === rawColor.toLowerCase()
        );
        if (colMatches.length === 1) {
          matchedColor = colMatches[0];
        } else if (colMatches.length > 1) {
          errors.push(`Multiple colors match "${rawColor}". Use Color Code.`);
        } else {
          errors.push(`Color "${rawColor}" not found in master data`);
        }
      }

      // 5. Validate Received Meters (Required, > 0)
      let validMeters: string | undefined;
      if (!rawMeters) {
        errors.push('Received Meters is required');
      } else {
        const m = parseFloat(rawMeters);
        if (isNaN(m) || m <= 0) {
          errors.push('Received Meters must be a positive number');
        } else {
          validMeters = m.toFixed(3);
        }
      }

      // 6. Validate Received Takas (Required, int >= 1)
      let validTakas: number | undefined;
      if (!rawTakas) {
        errors.push('Received Takas (rolls) is required');
      } else {
        const t = parseInt(rawTakas, 10);
        if (isNaN(t) || t < 1 || !Number.isInteger(parseFloat(rawTakas))) {
          errors.push('Received Takas must be a positive integer (e.g. 10)');
        } else {
          validTakas = t;
        }
      }

      // 7. Validate Received KGs (Optional, > 0)
      let validKg: string | undefined;
      if (rawKg) {
        const kg = parseFloat(rawKg);
        if (isNaN(kg) || kg <= 0) {
          errors.push('Received KGs must be positive if provided');
        } else {
          validKg = kg.toFixed(3);
        }
      }

      // 8. Validate GLM (Optional, > 0)
      let validGlm: string | undefined;
      if (rawGlm) {
        const glm = parseFloat(rawGlm);
        if (isNaN(glm) || glm <= 0) {
          errors.push('GLM must be positive if provided');
        } else {
          validGlm = glm.toFixed(2);
        }
      }

      // 9. Intra-file duplicate check
      const custId = matchedCustomer?.id || rawCustomer;
      const challanNorm = rawChallan.trim().toLowerCase();
      const lotNorm = rawLotNumber.trim().toLowerCase();
      if (custId && challanNorm && lotNorm) {
        const dupKey = `${custId}|${challanNorm}|${lotNorm}`;
        if (intraFileKeys.has(dupKey)) {
          errors.push(`Duplicate Lot in file: Customer, Challan (${rawChallan}), and Lot (${rawLotNumber}) appears on Row #${intraFileKeys.get(dupKey)! + 1}`);
        } else {
          intraFileKeys.set(dupKey, idx);
        }
      }

      const status = errors.length > 0 ? 'ERROR' : warnings.length > 0 ? 'WARNING' : 'VALID';

      result.push({
        rowIndex: idx + 1,
        rawCustomer,
        rawWeaver,
        rawQuality,
        rawGsm,
        rawGlm,
        rawColor,
        rawChallan,
        rawLotNumber,
        rawMeters,
        rawKg,
        rawTakas,
        rawDescription,
        customerId: matchedCustomer?.id,
        customerName: matchedCustomer?.company_name,
        weaverId: matchedWeaver?.id,
        weaverName: matchedWeaver?.weaver_name,
        qualityId: matchedQuality?.id,
        qualityName: matchedQuality?.quality_name,
        colorId: matchedColor?.id,
        colorName: matchedColor?.color_name,
        totalReceivedMeters: validMeters,
        receivedKg: validKg,
        receivedTakas: validTakas,
        glm: validGlm,
        description: rawDescription || undefined,
        challanNumber: rawChallan || undefined,
        lotNumber: rawLotNumber || undefined,
        status,
        errors,
        warnings,
      });
    });

    return result;
  }, [customers, weavers, qualities, colors]);

  // Re-run validation whenever master data or raw rows change
  useEffect(() => {
    if (rawRows.length > 0 && !loadingMasters) {
      setParsedRows(validateAndMapRows(rawRows));
    }
  }, [rawRows, loadingMasters, validateAndMapRows]);

  // File parsing
  const handleFile = (file: File) => {
    setServerError('');
    setImportResult(null);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });

        // Prefer first sheet or sheet named 'Inward_Lots'
        const sheetName = workbook.SheetNames.includes('Inward_Lots')
          ? 'Inward_Lots'
          : workbook.SheetNames[0];

        const worksheet = workbook.Sheets[sheetName];
        const jsonRows: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

        if (!jsonRows || jsonRows.length === 0) {
          setServerError('The uploaded Excel file contains no data rows.');
          setRawRows([]);
          return;
        }

        setRawRows(jsonRows);
      } catch (err: any) {
        setServerError(`Failed to parse Excel file: ${err.message || 'Unknown error'}`);
        setRawRows([]);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleRemoveRow = (index: number) => {
    const updated = [...parsedRows];
    updated.splice(index, 1);
    setParsedRows(updated);
  };

  const handleRemoveAllErrors = () => {
    const updated = parsedRows.filter((r) => r.status !== 'ERROR');
    setParsedRows(updated);
  };

  // Counters
  const counts = useMemo(() => {
    const total = parsedRows.length;
    const valid = parsedRows.filter((r) => r.status === 'VALID').length;
    const warning = parsedRows.filter((r) => r.status === 'WARNING').length;
    const error = parsedRows.filter((r) => r.status === 'ERROR').length;
    return { total, valid, warning, error };
  }, [parsedRows]);

  // Filtered rows for preview
  const displayedRows = useMemo(() => {
    return parsedRows.filter((row) => {
      if (filterTab === 'VALID' && row.status !== 'VALID') return false;
      if (filterTab === 'WARNING' && row.status !== 'WARNING') return false;
      if (filterTab === 'ERROR' && row.status !== 'ERROR') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const str = [
          row.rawCustomer,
          row.rawWeaver,
          row.rawQuality,
          row.rawColor,
          row.rawChallan,
          row.rawLotNumber,
          row.customerName,
          row.qualityName,
          ...row.errors,
          ...row.warnings,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return str.includes(q);
      }

      return true;
    });
  }, [parsedRows, filterTab, searchQuery]);

  // Submit valid rows
  const handleSubmit = async () => {
    if (counts.error > 0) {
      setServerError(`Please resolve or remove the ${counts.error} error row(s) before importing.`);
      return;
    }
    if (parsedRows.length === 0) {
      setServerError('No valid inward lot rows to import.');
      return;
    }

    setSubmitting(true);
    setServerError('');

    try {
      const payload = {
        lots: parsedRows.map((r) => ({
          customer_id: r.customerId!,
          weaver_id: r.weaverId || undefined,
          quality_id: r.qualityId!,
          color_id: r.colorId || undefined,
          challan_number: r.challanNumber || undefined,
          lot_number: r.lotNumber || undefined,
          total_received_meters: r.totalReceivedMeters!,
          received_kg: r.receivedKg || undefined,
          received_takas: r.receivedTakas!,
          glm: r.glm || undefined,
          description: r.description || undefined,
        })),
      };

      const res = await api.post('/inward-lots/import', payload);
      setImportResult(res.data);
    } catch (err: any) {
      setServerError(err.response?.data?.message || 'Bulk import failed on the server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-emerald-600" />
            <h1 className="text-2xl font-bold text-slate-900">Bulk Import Inward Lots</h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Upload Excel (.xlsx / .xls) with multiple fabric lots. Physical rolls and inventory receipts are generated automatically.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={generateInwardExcelTemplate}
            className="px-3.5 py-2 bg-white text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition text-sm font-semibold inline-flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-600" />
            Download Excel Template
          </button>
          <Link
            href="/inward"
            className="px-3.5 py-2 bg-white text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition text-sm font-semibold inline-flex items-center gap-2 shadow-xs"
          >
            <ArrowLeft className="w-4 h-4 text-slate-600" />
            Back to Inward Lots
          </Link>
        </div>
      </div>

      {/* Success Modal / Banner */}
      {importResult && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-3 text-emerald-800 font-bold text-lg">
            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            <span>Import Successful!</span>
          </div>
          <p className="text-sm text-emerald-900">{importResult.message}</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="bg-white p-3 rounded-lg border border-emerald-100 shadow-xs">
              <span className="text-xs uppercase font-bold text-slate-500">Quality Lots Imported</span>
              <p className="text-xl font-bold text-slate-900 font-mono mt-0.5">{importResult.importedLotsCount}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border border-emerald-100 shadow-xs">
              <span className="text-xs uppercase font-bold text-slate-500">Parent Receipts Created</span>
              <p className="text-xl font-bold text-blue-700 font-mono mt-0.5">{importResult.receiptsCount}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border border-emerald-100 shadow-xs">
              <span className="text-xs uppercase font-bold text-slate-500">Physical Rolls Auto-Generated</span>
              <p className="text-xl font-bold text-emerald-700 font-mono mt-0.5">{importResult.rollsCount}</p>
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <Link
              href="/inward"
              className="px-5 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-semibold text-sm transition"
            >
              View Inward Lots List →
            </Link>
            <button
              onClick={() => {
                setImportResult(null);
                setParsedRows([]);
                setRawRows([]);
                setFileName('');
              }}
              className="px-4 py-2 bg-white text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 font-semibold text-sm transition cursor-pointer"
            >
              Import Another File
            </button>
          </div>
        </div>
      )}

      {/* Server Error Alert */}
      {serverError && (
        <div className="p-4 bg-red-50 text-red-800 rounded-xl border border-red-200 flex items-start gap-3 text-sm">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <strong className="font-bold block">Import Error:</strong>
            <span>{serverError}</span>
          </div>
          <button onClick={() => setServerError('')} className="text-red-500 hover:text-red-800 font-bold ml-2">✕</button>
        </div>
      )}

      {/* Step 1: Upload Zone */}
      {!importResult && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <Upload className="w-5 h-5 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">1. Select or Drop Excel File</h2>
            </div>
            {loadingMasters && (
              <span className="text-xs text-slate-400 inline-flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Loading master data...
              </span>
            )}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-8 text-center transition cursor-pointer ${
              isDragging ? 'border-blue-500 bg-blue-50/50' : 'border-slate-300 hover:border-slate-400 bg-slate-50/50'
            }`}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              type="file"
              ref={fileInputRef}
              accept=".xlsx,.xls"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  handleFile(e.target.files[0]);
                }
              }}
              className="hidden"
            />
            <FileSpreadsheet className="w-12 h-12 text-emerald-600 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-800">
              {fileName ? `Selected file: ${fileName}` : 'Click to browse or drag and drop an Excel file here'}
            </p>
            <p className="text-xs text-slate-500 mt-1">Supports standard .xlsx and .xls mill packing list formats</p>
          </div>
        </div>
      )}

      {/* Step 2: Preview & Validation Table */}
      {!importResult && parsedRows.length > 0 && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 space-y-5">
          {/* Preview Header & Summary Cards */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <Eye className="w-5 h-5 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">2. Review &amp; Resolve Rows ({parsedRows.length})</h2>
            </div>

            {counts.error > 0 && (
              <button
                type="button"
                onClick={handleRemoveAllErrors}
                className="text-xs font-bold text-red-600 hover:text-red-800 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove All {counts.error} Error Rows
              </button>
            )}
          </div>

          {/* Counters Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div
              onClick={() => setFilterTab('ALL')}
              className={`p-3 rounded-lg border cursor-pointer transition ${
                filterTab === 'ALL' ? 'border-blue-500 bg-blue-50/50 shadow-xs' : 'border-slate-200 bg-slate-50 hover:border-slate-300'
              }`}
            >
              <span className="text-[11px] font-bold uppercase text-slate-500">Total Rows</span>
              <p className="text-xl font-bold text-slate-900 font-mono mt-0.5">{counts.total}</p>
            </div>

            <div
              onClick={() => setFilterTab('VALID')}
              className={`p-3 rounded-lg border cursor-pointer transition ${
                filterTab === 'VALID' ? 'border-emerald-500 bg-emerald-50/50 shadow-xs' : 'border-slate-200 bg-slate-50 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-emerald-700">Valid</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-xl font-bold text-emerald-800 font-mono mt-0.5">{counts.valid}</p>
            </div>

            <div
              onClick={() => setFilterTab('WARNING')}
              className={`p-3 rounded-lg border cursor-pointer transition ${
                filterTab === 'WARNING' ? 'border-amber-500 bg-amber-50/50 shadow-xs' : 'border-slate-200 bg-slate-50 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-amber-700">Warnings</span>
                <AlertTriangle className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-xl font-bold text-amber-800 font-mono mt-0.5">{counts.warning}</p>
            </div>

            <div
              onClick={() => setFilterTab('ERROR')}
              className={`p-3 rounded-lg border cursor-pointer transition ${
                filterTab === 'ERROR' ? 'border-red-500 bg-red-50/50 shadow-xs' : 'border-slate-200 bg-slate-50 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-red-700">Errors</span>
                <AlertCircle className="w-4 h-4 text-red-600" />
              </div>
              <p className="text-xl font-bold text-red-800 font-mono mt-0.5">{counts.error}</p>
            </div>
          </div>

          {/* Search bar within preview */}
          <div className="flex justify-between items-center gap-4">
            <input
              type="text"
              placeholder="Search in preview table..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full max-w-sm border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white text-slate-900 focus:ring-2 focus:ring-blue-500"
            />
            <span className="text-xs text-slate-500">
              Showing {displayedRows.length} of {parsedRows.length} rows
            </span>
          </div>

          {/* Data Grid Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-[500px]">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-100 sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">#</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">Status</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">Customer</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">Weaver</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">Fabric Quality</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">GSM / GLM</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">Color</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">Challan / Lot</th>
                  <th className="px-3 py-2.5 text-right font-bold text-slate-700 uppercase">Takas</th>
                  <th className="px-3 py-2.5 text-right font-bold text-slate-700 uppercase">Meters</th>
                  <th className="px-3 py-2.5 text-right font-bold text-slate-700 uppercase">KGs</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">Description</th>
                  <th className="px-3 py-2.5 text-right font-bold text-slate-700 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {displayedRows.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="px-4 py-8 text-center text-slate-400">
                      No rows match the selected filter.
                    </td>
                  </tr>
                ) : (
                  displayedRows.map((row) => {
                    const originalIdx = parsedRows.findIndex((r) => r.rowIndex === row.rowIndex);

                    return (
                      <tr
                        key={row.rowIndex}
                        className={`hover:bg-slate-50 transition ${
                          row.status === 'ERROR'
                            ? 'bg-red-50/40'
                            : row.status === 'WARNING'
                            ? 'bg-amber-50/40'
                            : ''
                        }`}
                      >
                        <td className="px-3 py-2.5 font-mono text-slate-500">{row.rowIndex}</td>

                        {/* Status Badge with Messages */}
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {row.status === 'VALID' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              Valid
                            </span>
                          )}
                          {row.status === 'WARNING' && (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                <AlertTriangle className="w-3 h-3 text-amber-600" />
                                Warning
                              </span>
                              {row.warnings.map((w, wIdx) => (
                                <p key={wIdx} className="text-[10px] text-amber-700 max-w-xs">{w}</p>
                              ))}
                            </div>
                          )}
                          {row.status === 'ERROR' && (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-800 border border-red-200">
                                <AlertCircle className="w-3 h-3 text-red-600" />
                                Error
                              </span>
                              {row.errors.map((e, eIdx) => (
                                <p key={eIdx} className="text-[10px] text-red-700 font-semibold max-w-xs">{e}</p>
                              ))}
                            </div>
                          )}
                        </td>

                        {/* Customer */}
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{row.customerName || row.rawCustomer || '—'}</div>
                          {row.customerName && row.rawCustomer !== row.customerName && (
                            <span className="text-[10px] text-slate-400 font-mono">(Excel: {row.rawCustomer})</span>
                          )}
                        </td>

                        {/* Weaver */}
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="text-slate-800">{row.weaverName || row.rawWeaver || <span className="text-slate-400 italic">None</span>}</div>
                        </td>

                        {/* Quality */}
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{row.qualityName || row.rawQuality || '—'}</div>
                        </td>

                        {/* GSM / GLM */}
                        <td className="px-3 py-2.5 whitespace-nowrap text-slate-700 font-mono">
                          <div>GSM: {row.rawGsm || '—'}</div>
                          <div>GLM: {row.glm || row.rawGlm || '—'}</div>
                        </td>

                        {/* Color */}
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="text-slate-800">{row.colorName || row.rawColor || <span className="text-slate-400 italic">None</span>}</div>
                        </td>

                        {/* Challan / Lot */}
                        <td className="px-3 py-2.5 whitespace-nowrap font-mono text-slate-700">
                          <div>CH: {row.challanNumber || '—'}</div>
                          <div>LOT: {row.lotNumber || '—'}</div>
                        </td>

                        {/* Takas */}
                        <td className="px-3 py-2.5 text-right font-bold text-blue-900 font-mono">
                          {row.receivedTakas ?? row.rawTakas ?? '—'}
                        </td>

                        {/* Meters */}
                        <td className="px-3 py-2.5 text-right font-bold text-slate-900 font-mono">
                          {row.totalReceivedMeters ? `${row.totalReceivedMeters} m` : row.rawMeters || '—'}
                        </td>

                        {/* KGs */}
                        <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                          {row.receivedKg ? `${row.receivedKg} kg` : row.rawKg || '—'}
                        </td>

                        {/* Description */}
                        <td className="px-3 py-2.5 max-w-xs truncate text-slate-600" title={row.description || row.rawDescription}>
                          {row.description || row.rawDescription || '—'}
                        </td>

                        {/* Actions */}
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(originalIdx)}
                            className="text-red-500 hover:text-red-800 p-1 hover:bg-red-50 rounded transition cursor-pointer"
                            title="Remove row from import"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Submission Bar */}
          <div className="flex flex-col sm:flex-row justify-between items-center gap-4 pt-4 border-t border-slate-200">
            <div className="text-xs text-slate-600">
              {counts.error > 0 ? (
                <span className="text-red-600 font-semibold flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  Cannot import while {counts.error} error row(s) remain. Please remove or fix them.
                </span>
              ) : (
                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                  <Check className="w-4 h-4" />
                  All {parsedRows.length} rows are valid and ready for bulk import.
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <Link
                href="/inward"
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition text-sm font-medium"
              >
                Cancel
              </Link>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting || counts.error > 0 || parsedRows.length === 0}
                className="px-6 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed shadow-sm inline-flex items-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Importing {parsedRows.length} Lots...</span>
                  </>
                ) : (
                  <>
                    <Layers className="w-4 h-4" />
                    <span>Confirm &amp; Import ({parsedRows.length} Lots)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
