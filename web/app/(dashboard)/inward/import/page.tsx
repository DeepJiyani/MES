/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import { api } from '@/lib/api';
import { generateInwardExcelTemplate } from '@/lib/excel-template';
import { useAuth } from '@/lib/auth/AuthContext';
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
  Plus,
  Sparkles,
  X,
  Columns,
} from 'lucide-react';
import {
  INWARD_IMPORT_FIELDS,
  readExcelSheetHeadersAndSamples,
  applyColumnMapping,
  parseDynamicInwardSheet,
} from '@/lib/excel-column-mapper';
import { ExcelColumnMappingStep } from '@/components/excel/ExcelColumnMappingStep';

interface ParsedLotRow {
  rowIndex: number;
  // Raw Excel values
  rawImportDate: string;
  importDate: string;
  isImportDateDefaulted: boolean;
  rawGroupCode: string;
  groupCode?: string;
  rawCustomer: string;
  rawWeaver: string;
  rawQuality: string;
  rawGsm: string;
  rawGlm: string;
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

function getMissingMastersForRow(row: ParsedLotRow) {
  return {
    customer: row.rawCustomer && !row.customerId ? row.rawCustomer : undefined,
    weaver: row.rawWeaver && !row.weaverId ? row.rawWeaver : undefined,
    quality: row.rawQuality && !row.qualityId ? row.rawQuality : undefined,
    gsm: row.rawGsm || undefined,
    customerId: row.customerId,
    customerName: row.customerName || row.rawCustomer,
  };
}

function hasMissingMasters(row: ParsedLotRow): boolean {
  const m = getMissingMastersForRow(row);
  return Boolean(m.customer || m.weaver || m.quality);
}

export default function InwardExcelImportPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { user, hasPermission } = useAuth();

  // Role / Permission capabilities
  const canCreateCustomer = user?.role === 'MILL_MASTER' || user?.role === 'GATE_CLERK' || hasPermission('CUSTOMERS_CREATE');
  const canCreateWeaver = user?.role === 'MILL_MASTER' || user?.role === 'GATE_CLERK' || hasPermission('WEAVERS_CREATE');
  const canCreateQuality = user?.role === 'MILL_MASTER' || hasPermission('QUALITIES_CREATE');

  // Master data
  const [customers, setCustomers] = useState<any[]>([]);
  const [weavers, setWeavers] = useState<any[]>([]);
  const [qualities, setQualities] = useState<any[]>([]);
  const [loadingMasters, setLoadingMasters] = useState(true);

  // File & parsed data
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
  const [parsedRows, setParsedRows] = useState<ParsedLotRow[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  // Row selection state
  const [selectedRowIndices, setSelectedRowIndices] = useState<Set<number>>(new Set());

  // Filter in preview
  const [filterTab, setFilterTab] = useState<'ALL' | 'VALID' | 'WARNING' | 'ERROR'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Submit states
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [importResult, setImportResult] = useState<any | null>(null);

  // Row-Level Resolution Modal State
  const [rowModalOpen, setRowModalOpen] = useState(false);
  const [resolvingRow, setResolvingRow] = useState<ParsedLotRow | null>(null);
  const [rowFormData, setRowFormData] = useState<{
    customerName?: string;
    weaverName?: string;
    qualityName?: string;
    qualityGsm?: string;
  }>({});
  const [savingRowMasters, setSavingRowMasters] = useState(false);
  const [rowModalError, setRowModalError] = useState('');

  // Bulk Resolution Modal State
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkTargetRows, setBulkTargetRows] = useState<ParsedLotRow[]>([]);
  const [savingBulkMasters, setSavingBulkMasters] = useState(false);
  const [bulkProgress, setBulkProgress] = useState('');
  const [bulkModalError, setBulkModalError] = useState('');

  const refreshAllMasters = useCallback(async () => {
    setLoadingMasters(true);
    try {
      const [cRes, wRes, qRes] = await Promise.all([
        api.get('/customers?all=true').catch(() => ({ data: [] })),
        api.get('/weavers?all=true').catch(() => ({ data: [] })),
        api.get('/qualities?all=true').catch(() => ({ data: [] })),
      ]);
      const getList = (r: any) => (Array.isArray(r?.data) ? r.data : (r?.data?.data || []));
      setCustomers(getList(cRes).filter((c: any) => c.is_active !== false));
      setWeavers(getList(wRes).filter((w: any) => w.is_active !== false));
      setQualities(getList(qRes).filter((q: any) => q.is_active !== false));
    } finally {
      setLoadingMasters(false);
    }
  }, []);

  // Load masters on mount
  useEffect(() => {
    refreshAllMasters();
  }, [refreshAllMasters]);

  const parseFrontendImportDate = (val: any): { formatted: string; isValid: boolean; isDefaulted: boolean; rawDisplay: string } => {
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const todayDisplay = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;

    if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) {
      return { formatted: todayStr, isValid: true, isDefaulted: true, rawDisplay: todayDisplay };
    }

    // If val is JS Date (preserve exact calendar date without timezone shift)
    if (val instanceof Date && !isNaN(val.getTime())) {
      const dObj = new Date(val.getTime() + 12 * 3600 * 1000);
      const y = dObj.getUTCFullYear();
      const m = String(dObj.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dObj.getUTCDate()).padStart(2, '0');
      return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: false, rawDisplay: `${d}/${m}/${y}` };
    }

    // If val is a number (Excel serial date number)
    if (typeof val === 'number') {
      if (typeof XLSX !== 'undefined' && XLSX.SSF && typeof XLSX.SSF.parse_date_code === 'function') {
        const p = XLSX.SSF.parse_date_code(val);
        if (p && p.y && p.m && p.d) {
          const y = p.y;
          const m = String(p.m).padStart(2, '0');
          const d = String(p.d).padStart(2, '0');
          return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: false, rawDisplay: `${d}/${m}/${y}` };
        }
      }
      const intVal = Math.floor(val);
      const adjusted = intVal > 60 ? intVal - 1 : intVal;
      const dObj = new Date(Date.UTC(1900, 0, adjusted));
      if (!isNaN(dObj.getTime())) {
        const y = dObj.getUTCFullYear();
        const m = String(dObj.getUTCMonth() + 1).padStart(2, '0');
        const d = String(dObj.getUTCDate()).padStart(2, '0');
        return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: false, rawDisplay: `${d}/${m}/${y}` };
      }
    }

    const str = String(val).trim();

    // Check DD/MM/YYYY or DD-MM-YYYY (e.g. 23-09-2026 -> 23/09/2026)
    const dmyMatch = str.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/);
    if (dmyMatch) {
      const d = parseInt(dmyMatch[1], 10);
      const m = parseInt(dmyMatch[2], 10);
      const y = parseInt(dmyMatch[3], 10);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 && y <= 2100) {
        const formatted = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const rawDisplay = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
        return { formatted, isValid: true, isDefaulted: false, rawDisplay };
      }
    }

    // Check YYYY-MM-DD or YYYY/MM/DD
    const isoMatch = str.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:T.*)?$/);
    if (isoMatch) {
      const y = parseInt(isoMatch[1], 10);
      const m = parseInt(isoMatch[2], 10);
      const d = parseInt(isoMatch[3], 10);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 && y <= 2100) {
        const formatted = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const rawDisplay = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
        return { formatted, isValid: true, isDefaulted: false, rawDisplay };
      }
    }

    // Fallback Date.parse
    const parsed = new Date(str);
    if (!isNaN(parsed.getTime())) {
      const dObj = new Date(parsed.getTime() + 12 * 3600 * 1000);
      const y = dObj.getUTCFullYear();
      const m = String(dObj.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dObj.getUTCDate()).padStart(2, '0');
      return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: false, rawDisplay: `${d}/${m}/${y}` };
    }

    return { formatted: '', isValid: false, isDefaulted: false, rawDisplay: str };
  };

  // Header detection helper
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

  // Process rows with master data matching & validation
  const validateAndMapRows = useCallback((rows: any[]): ParsedLotRow[] => {
    const result: ParsedLotRow[] = [];
    const intraFileKeys = new Map<string, number>();

    rows.forEach((row, idx) => {
      const rawImportDateVal = findColumnValue(row, ['Lot Import Date', 'Import Date', 'Inward Date', 'Lot Date', 'Received Date', 'Date', '__sectionDateFormatted']);
      const rawGroupCode = String(findColumnValue(row, ['Group Code', 'Group', 'Grp Code', 'GroupCode', 'Grp', 'GrpCd', 'Grp Cd']) || '').trim();
      const rawCustomer = String(findColumnValue(row, ['Customer', 'Customer Name', 'Customer Code', 'Cust', 'Party', 'Party Name', 'PartyName', 'Client', 'Name', 'Company Name', 'Company']) || '').trim();
      const rawWeaver = String(findColumnValue(row, ['Weaver', 'Weaver Name', 'Weaver Code', 'Mill', 'Loom', 'Weaving Mill']) || '').trim();
      const rawQuality = String(findColumnValue(row, ['Quality', 'Fabric Quality', 'Quality Name', 'Quality Code', 'Item', 'Fabric', 'Item Name', 'Sort Name']) || '').trim();
      const rawGsm = String(findColumnValue(row, ['GSM', 'G.S.M.', 'Weight GSM', 'Gsm']) || '').trim();
      const rawGlm = String(findColumnValue(row, ['GLM', 'G.L.M.', 'Weight GLM', 'Glm']) || '').trim();
      const rawChallan = String(findColumnValue(row, ['Challan Number', 'challan_number', 'Challan No.', 'Challan No', 'Challan', 'Challan #', 'Delivery Challan', 'DC No', 'DC Number', 'P.C.No.', 'P.C. No.', 'P.C.No', 'PC No', 'PC Number', 'PC.No.', 'PC.No']) || '').trim();
      const rawLotNumber = String(findColumnValue(row, ['Lot Number', 'Lot No', 'Lot', 'Lot #', 'Lot ID', 'LotID', 'Lot_Id', 'Lot_Number', 'Lot No.', 'LotId', 'LotNo.', 'LotNo', 'Batch Number', 'Batch No', 'Batch']) || '').trim();
      const rawMeters = String(findColumnValue(row, ['Received Meters', 'Meters', 'Total Meters', 'Length', 'Mtrs', 'Qty (Mtrs)', 'G.Mts', 'G. Mts', 'GMts', 'gMts', 'Grey Meters', 'Grey Mts']) || '').trim();
      const rawKg = String(findColumnValue(row, ['Received KGs', 'Received Kg', 'KGs', 'Weight', 'Weight (kg)', 'Kg', 'Gross Kg', 'Net Kg']) || '').trim();
      const rawTakas = String(findColumnValue(row, ['Received Takas', 'Takas', 'Rolls', 'No of Rolls', 'No. of Takas', 'Total Rolls', 'Pcs', 'Pieces', 'Taka', 'Total Takas']) || '').trim();
      const rawDescription = String(findColumnValue(row, ['Description', 'Remarks', 'Notes', 'Comment', 'Comments', 'Remark']) || '').trim();

      // Skip totally blank rows
      if (
        !rawCustomer &&
        !rawQuality &&
        !rawMeters &&
        !rawTakas &&
        !rawChallan &&
        !rawLotNumber &&
        !rawGroupCode &&
        (rawImportDateVal === '' || rawImportDateVal === undefined || rawImportDateVal === null)
      ) {
        return;
      }

      const errors: string[] = [];
      const warnings: string[] = [];

      // Parse & Validate Lot Import Date (optional, defaults to current date)
      const dateRes = parseFrontendImportDate(rawImportDateVal);
      if (!dateRes.isValid) {
        errors.push(`Invalid Lot Import Date "${dateRes.rawDisplay}". Please use DD/MM/YYYY or YYYY-MM-DD.`);
      }

      // Validate Group Code (optional, max 64 chars)
      if (rawGroupCode.length > 64) {
        errors.push('Group Code cannot exceed 64 characters');
      }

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

      // 3. Resolve Quality (Required, Customer-Scoped) + GSM Disambiguation
      let matchedQuality: any = null;
      if (!rawQuality) {
        errors.push('Fabric Quality is required');
      } else if (!matchedCustomer) {
        // Customer must be resolved first before Quality can be matched
        errors.push('Customer must be resolved before matching fabric quality');
      } else {
        const activeCandidates = qualities.filter(
          (q) =>
            (q.quality_name?.trim().toLowerCase() === rawQuality.toLowerCase() ||
             q.quality_code?.trim().toLowerCase() === rawQuality.toLowerCase()) &&
            q.is_active !== false
        );

        // Scope priority:
        // 1. Reuse Global Quality if available
        const globalCandidates = activeCandidates.filter((q) => (q.customer_scope || 'GLOBAL') === 'GLOBAL');
        // 2. Otherwise reuse Customer-Specific Quality assigned to that row's Customer
        const customerSpecificCandidates = activeCandidates.filter(
          (q) => q.customer_scope === 'CUSTOMER_SPECIFIC' && Array.isArray(q.customer_ids) && q.customer_ids.includes(matchedCustomer.id)
        );

        let validCandidates: any[] = [];
        if (globalCandidates.length > 0) {
          validCandidates = globalCandidates;
        } else if (customerSpecificCandidates.length > 0) {
          validCandidates = customerSpecificCandidates;
        }

        if (validCandidates.length === 0) {
          // If a Customer-Specific Quality exists for another customer, do NOT treat as duplicate/error globally.
          // It is simply missing for this Customer.
          errors.push(`Quality "${rawQuality}" not found in master data`);
        } else if (validCandidates.length === 1) {
          matchedQuality = validCandidates[0];
        } else {
          // Try GSM disambiguation if provided
          if (rawGsm && !isNaN(parseFloat(rawGsm))) {
            const gsmNum = parseFloat(rawGsm);
            const gsmMatches = validCandidates.filter(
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

      // 4. Validate Received Meters (Required, > 0)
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

      // 5. Validate Received Takas (Optional, integer: positive, zero, or negative)
      let validTakas: number | undefined;
      if (rawTakas) {
        const num = Number(rawTakas);
        if (isNaN(num) || !Number.isInteger(num)) {
          errors.push('Received Takas must be an integer (e.g. 10)');
        } else {
          validTakas = num;
        }
      }

      // 6. Validate Received KGs (Optional, > 0)
      let validKg: string | undefined;
      if (rawKg) {
        const kg = parseFloat(rawKg);
        if (isNaN(kg) || kg <= 0) {
          errors.push('Received KGs must be positive if provided');
        } else {
          validKg = kg.toFixed(3);
        }
      }

      // 7. Validate GLM (Optional, > 0)
      let validGlm: string | undefined;
      if (rawGlm) {
        const glm = parseFloat(rawGlm);
        if (isNaN(glm) || glm <= 0) {
          errors.push('GLM must be positive if provided');
        } else {
          validGlm = glm.toFixed(2);
        }
      }

      // 8. Intra-file duplicate check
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
        rawImportDate: dateRes.rawDisplay,
        importDate: dateRes.formatted,
        isImportDateDefaulted: dateRes.isDefaulted,
        rawGroupCode,
        groupCode: rawGroupCode || undefined,
        rawCustomer,
        rawWeaver,
        rawQuality,
        rawGsm,
        rawGlm,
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
  }, [customers, weavers, qualities]);

  // Re-run validation whenever master data or raw rows change
  useEffect(() => {
    if (rawRows.length > 0 && !loadingMasters) {
      setParsedRows(validateAndMapRows(rawRows));
    }
  }, [rawRows, loadingMasters, validateAndMapRows]);

  // File parsing & Header inspection
  const handleFile = (file: File) => {
    setServerError('');
    setImportResult(null);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array', cellDates: false });
        setLoadedWorkbook(workbook);

        const sheetNames = workbook.SheetNames;
        setAvailableSheets(sheetNames);

        // Prefer first sheet or sheet named 'Inward_Lots'
        const sheetName = sheetNames.includes('Inward_Lots')
          ? 'Inward_Lots'
          : sheetNames[0];
        setSelectedSheet(sheetName);

        const worksheet = workbook.Sheets[sheetName];
        const dynamicResult = parseDynamicInwardSheet(worksheet);
        if (!dynamicResult.headers || dynamicResult.headers.length === 0) {
          setServerError('The uploaded Excel file contains no recognizable header row.');
          setRawRows([]);
          setRawJsonRows([]);
          setParsedRows([]);
          return;
        }

        if (!dynamicResult.rows || dynamicResult.rows.length === 0) {
          setServerError('The uploaded Excel file contains no data rows.');
          setRawRows([]);
          setRawJsonRows([]);
          setParsedRows([]);
          return;
        }

        setRawJsonRows(dynamicResult.rows);
        setDetectedHeaders(dynamicResult.headers);
        setSampleValues(dynamicResult.sampleValues);
        setStep('MAPPING');
      } catch (err: any) {
        setServerError(`Failed to parse Excel file: ${err.message || 'Unknown error'}`);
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
    const dynamicResult = parseDynamicInwardSheet(worksheet);
    setRawJsonRows(dynamicResult.rows);
    setDetectedHeaders(dynamicResult.headers);
    setSampleValues(dynamicResult.sampleValues);
  };

  const handleConfirmMapping = (confirmedMapping: Record<string, string | null>) => {
    setActiveMapping(confirmedMapping);
    let normalizedRows: Record<string, any>[] = [];
    if (loadedWorkbook && selectedSheet && loadedWorkbook.Sheets[selectedSheet]) {
      const dynamicResult = parseDynamicInwardSheet(loadedWorkbook.Sheets[selectedSheet], confirmedMapping);
      normalizedRows = dynamicResult.rows;
    } else {
      normalizedRows = applyColumnMapping(rawJsonRows, confirmedMapping, INWARD_IMPORT_FIELDS);
    }
    setRawRows(normalizedRows);
    setParsedRows(validateAndMapRows(normalizedRows));
    setStep('PREVIEW');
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
          row.importDate,
          row.groupCode,
          row.rawGroupCode,
          row.rawCustomer,
          row.rawWeaver,
          row.rawQuality,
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

  // Row selection helpers
  const handleToggleSelectRow = (rowIndex: number) => {
    const next = new Set(selectedRowIndices);
    if (next.has(rowIndex)) {
      next.delete(rowIndex);
    } else {
      next.add(rowIndex);
    }
    setSelectedRowIndices(next);
  };

  const handleToggleSelectAllDisplayed = () => {
    const displayedIndices = displayedRows.map((r) => r.rowIndex);
    const allSelected = displayedIndices.length > 0 && displayedIndices.every((idx) => selectedRowIndices.has(idx));
    const next = new Set(selectedRowIndices);
    if (allSelected) {
      displayedIndices.forEach((idx) => next.delete(idx));
    } else {
      displayedIndices.forEach((idx) => next.add(idx));
    }
    setSelectedRowIndices(next);
  };

  // Grouped summary of unique missing entities for bulk creation
  const getMissingEntitiesSummary = (rows: ParsedLotRow[]) => {
    const custMap = new Map<string, string>();
    const weaverMap = new Map<string, string>();
    const qualityMap = new Map<string, { name: string; gsm?: string; customerId?: string; customerName: string }>();

    rows.forEach((r) => {
      const missing = getMissingMastersForRow(r);
      if (missing.customer) {
        const norm = missing.customer.trim().toLowerCase();
        if (!custMap.has(norm)) custMap.set(norm, missing.customer.trim());
      }
      if (missing.weaver) {
        const norm = missing.weaver.trim().toLowerCase();
        if (!weaverMap.has(norm)) weaverMap.set(norm, missing.weaver.trim());
      }
      if (missing.quality) {
        // Customer + Quality scoped deduplication
        const custKey = (missing.customerId || missing.customerName || '').trim().toLowerCase();
        const qualKey = missing.quality.trim().toLowerCase();
        const comboKey = `${custKey}::${qualKey}`;
        if (!qualityMap.has(comboKey)) {
          qualityMap.set(comboKey, {
            name: missing.quality.trim(),
            gsm: missing.gsm,
            customerId: missing.customerId,
            customerName: (missing.customerName || missing.customer || '').trim(),
          });
        }
      }
    });

    return {
      customers: Array.from(custMap.values()),
      weavers: Array.from(weaverMap.values()),
      qualities: Array.from(qualityMap.values()),
      totalCount: custMap.size + weaverMap.size + qualityMap.size,
    };
  };

  const selectedRowsWithMissingCount = useMemo(() => {
    return parsedRows.filter((r) => selectedRowIndices.has(r.rowIndex) && hasMissingMasters(r)).length;
  }, [parsedRows, selectedRowIndices]);

  const allRowsWithMissingCount = useMemo(() => {
    return parsedRows.filter((r) => hasMissingMasters(r)).length;
  }, [parsedRows]);

  // Open Row-Level Resolution
  const handleOpenRowResolution = (row: ParsedLotRow) => {
    const missing = getMissingMastersForRow(row);
    setResolvingRow(row);
    setRowFormData({
      customerName: missing.customer || '',
      weaverName: missing.weaver || '',
      qualityName: missing.quality || '',
      qualityGsm: missing.gsm || '',
    });
    setRowModalError('');
    setRowModalOpen(true);
  };

  // Save Row-Level Resolution
  const handleSaveRowMasters = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingRow) return;
    setSavingRowMasters(true);
    setRowModalError('');

    try {
      const missing = getMissingMastersForRow(resolvingRow);

      // 1. Customer
      let targetCustomerId = resolvingRow.customerId;
      if (missing.customer && rowFormData.customerName?.trim()) {
        if (!canCreateCustomer) {
          throw new Error('You do not have permission to create Customer masters.');
        }
        const existing = customers.find(
          (c) => c.company_name?.trim().toLowerCase() === rowFormData.customerName!.trim().toLowerCase()
        );
        if (!existing) {
          try {
            const res = await api.post('/customers', { company_name: rowFormData.customerName.trim() });
            if (res.data?.id) targetCustomerId = res.data.id;
          } catch (err: any) {
            if (err.response?.status !== 409) throw err;
          }
        } else {
          targetCustomerId = existing.id;
        }
      } else if (!targetCustomerId && (resolvingRow.rawCustomer || rowFormData.customerName)) {
        const lookup = (rowFormData.customerName || resolvingRow.rawCustomer)!.trim().toLowerCase();
        const match = customers.find(
          (c) => c.company_name?.trim().toLowerCase() === lookup ||
                 c.customer_code?.trim().toLowerCase() === lookup
        );
        if (match) targetCustomerId = match.id;
      }

      // 2. Weaver
      if (missing.weaver && rowFormData.weaverName?.trim()) {
        if (!canCreateWeaver) {
          throw new Error('You do not have permission to create Weaver masters.');
        }
        const existing = weavers.find(
          (w) => w.weaver_name?.trim().toLowerCase() === rowFormData.weaverName!.trim().toLowerCase()
        );
        if (!existing) {
          try {
            await api.post('/weavers', { weaver_name: rowFormData.weaverName.trim() });
          } catch (err: any) {
            if (err.response?.status !== 409) throw err;
          }
        }
      }

      // 3. Fabric Quality (Customer-Specific)
      if (missing.quality && rowFormData.qualityName?.trim()) {
        if (!canCreateQuality) {
          throw new Error('You do not have permission to create Fabric Quality masters. (Requires MILL_MASTER role)');
        }
        if (!targetCustomerId) {
          throw new Error('Customer must be resolved before creating a customer-specific fabric quality.');
        }

        const latestQRes = await api.get('/qualities?all=true');
        const currentQualities: any[] = Array.isArray(latestQRes?.data) ? latestQRes.data : (latestQRes?.data?.data || []);
        const normName = rowFormData.qualityName.trim().toLowerCase();

        // Reuse Global Quality if available
        const existingGlobal = currentQualities.find(
          (q) => (q.quality_name?.trim().toLowerCase() === normName || q.quality_code?.trim().toLowerCase() === normName) &&
                 (q.customer_scope || 'GLOBAL') === 'GLOBAL' &&
                 q.is_active !== false
        );

        // Otherwise reuse Customer-Specific Quality assigned to this customer
        const existingForCust = currentQualities.find(
          (q) => (q.quality_name?.trim().toLowerCase() === normName || q.quality_code?.trim().toLowerCase() === normName) &&
                 q.customer_scope === 'CUSTOMER_SPECIFIC' &&
                 Array.isArray(q.customer_ids) &&
                 q.customer_ids.includes(targetCustomerId) &&
                 q.is_active !== false
        );

        // Otherwise create new Customer-Specific Quality assigned to this customer
        if (!existingGlobal && !existingForCust) {
          const payload: any = {
            quality_name: rowFormData.qualityName.trim(),
            customer_scope: 'CUSTOMER_SPECIFIC',
            customer_ids: [targetCustomerId],
          };
          if (rowFormData.qualityGsm && !isNaN(parseFloat(rowFormData.qualityGsm))) {
            payload.weight_gsm = parseFloat(rowFormData.qualityGsm).toFixed(2);
          }
          try {
            await api.post('/qualities', payload);
          } catch (err: any) {
            if (err.response?.status !== 409) throw err;
          }
        }
      }

      await refreshAllMasters();
      setRowModalOpen(false);
      setResolvingRow(null);
    } catch (err: any) {
      setRowModalError(err.response?.data?.message || err.message || 'Failed to create master record.');
    } finally {
      setSavingRowMasters(false);
    }
  };

  // Open Bulk Resolution
  const handleOpenBulkResolution = (target: 'SELECTED' | 'ALL') => {
    let rowsToResolve: ParsedLotRow[] = [];
    if (target === 'SELECTED') {
      rowsToResolve = parsedRows.filter((r) => selectedRowIndices.has(r.rowIndex) && hasMissingMasters(r));
    } else {
      rowsToResolve = parsedRows.filter((r) => hasMissingMasters(r));
    }

    if (rowsToResolve.length === 0) return;
    setBulkTargetRows(rowsToResolve);
    setBulkModalError('');
    setBulkProgress('');
    setBulkModalOpen(true);
  };

  // Confirm Bulk Master Creation
  const handleConfirmBulkCreate = async () => {
    setSavingBulkMasters(true);
    setBulkModalError('');

    try {
      const summary = getMissingEntitiesSummary(bulkTargetRows);
      let completed = 0;
      const total = summary.totalCount;

      // Check permissions
      if (summary.customers.length > 0 && !canCreateCustomer) {
        throw new Error('You do not have permission to create Customer masters.');
      }
      if (summary.weavers.length > 0 && !canCreateWeaver) {
        throw new Error('You do not have permission to create Weaver masters.');
      }
      if (summary.qualities.length > 0 && !canCreateQuality) {
        throw new Error('You do not have permission to create Fabric Quality masters. (Requires MILL_MASTER role)');
      }

      // 1. Customers
      for (const custName of summary.customers) {
        setBulkProgress(`Creating Customer "${custName}" (${++completed}/${total})...`);
        const existing = customers.find(
          (c) => c.company_name?.trim().toLowerCase() === custName.trim().toLowerCase()
        );
        if (!existing) {
          try {
            await api.post('/customers', { company_name: custName.trim() });
          } catch (err: any) {
            if (err.response?.status !== 409) throw err;
          }
        }
      }

      // Refresh customers to resolve IDs for qualities
      const cRes = await api.get('/customers?all=true');
      const currentCustomers: any[] = (Array.isArray(cRes?.data) ? cRes.data : (cRes?.data?.data || [])).filter((c: any) => c.is_active !== false);
      setCustomers(currentCustomers);

      // 2. Weavers
      for (const weaverName of summary.weavers) {
        setBulkProgress(`Creating Weaver "${weaverName}" (${++completed}/${total})...`);
        const existing = weavers.find(
          (w) => w.weaver_name?.trim().toLowerCase() === weaverName.trim().toLowerCase()
        );
        if (!existing) {
          try {
            await api.post('/weavers', { weaver_name: weaverName.trim() });
          } catch (err: any) {
            if (err.response?.status !== 409) throw err;
          }
        }
      }

      // 3. Fabric Qualities (Customer-Specific)
      const qRes = await api.get('/qualities?all=true');
      let currentQualities: any[] = Array.isArray(qRes?.data) ? qRes.data : (qRes?.data?.data || []);

      for (const qual of summary.qualities) {
        setBulkProgress(`Creating Quality "${qual.name}" for "${qual.customerName}" (${++completed}/${total})...`);

        let targetCustId = qual.customerId;
        if (!targetCustId && qual.customerName) {
          const match = currentCustomers.find(
            (c) => c.company_name?.trim().toLowerCase() === qual.customerName.toLowerCase() ||
                   c.customer_code?.trim().toLowerCase() === qual.customerName.toLowerCase()
          );
          if (match) targetCustId = match.id;
        }

        if (!targetCustId) {
          throw new Error(`Cannot create quality "${qual.name}": Customer "${qual.customerName}" could not be resolved.`);
        }

        const normName = qual.name.trim().toLowerCase();

        // 1. Reuse Global Quality if available
        const existingGlobal = currentQualities.find(
          (q) => (q.quality_name?.trim().toLowerCase() === normName || q.quality_code?.trim().toLowerCase() === normName) &&
                 (q.customer_scope || 'GLOBAL') === 'GLOBAL' &&
                 q.is_active !== false
        );

        // 2. Otherwise reuse Customer-Specific Quality assigned to this customer
        const existingForCust = currentQualities.find(
          (q) => (q.quality_name?.trim().toLowerCase() === normName || q.quality_code?.trim().toLowerCase() === normName) &&
                 q.customer_scope === 'CUSTOMER_SPECIFIC' &&
                 Array.isArray(q.customer_ids) &&
                 q.customer_ids.includes(targetCustId) &&
                 q.is_active !== false
        );

        // 3. Otherwise create new Customer-Specific Quality assigned to that customer
        if (!existingGlobal && !existingForCust) {
          const payload: any = {
            quality_name: qual.name.trim(),
            customer_scope: 'CUSTOMER_SPECIFIC',
            customer_ids: [targetCustId],
          };
          if (qual.gsm && !isNaN(parseFloat(qual.gsm))) {
            payload.weight_gsm = parseFloat(qual.gsm).toFixed(2);
          }
          try {
            const createdRes = await api.post('/qualities', payload);
            if (createdRes.data) {
              currentQualities = [...currentQualities, createdRes.data];
            }
          } catch (err: any) {
            if (err.response?.status !== 409) throw err;
          }
        }
      }

      setBulkProgress('Refreshing master data & revalidating rows...');
      await refreshAllMasters();
      setBulkModalOpen(false);
      setSelectedRowIndices(new Set());
    } catch (err: any) {
      setBulkModalError(err.response?.data?.message || err.message || 'Failed to create bulk masters.');
    } finally {
      setSavingBulkMasters(false);
    }
  };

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
          import_date: r.importDate,
          group_code: r.groupCode || undefined,
          challan_number: r.challanNumber || undefined,
          lot_id: r.lotNumber || undefined,
          lot_number: r.lotNumber || undefined,
          total_received_meters: r.totalReceivedMeters!,
          received_kg: r.receivedKg || undefined,
          received_takas: r.receivedTakas !== undefined ? r.receivedTakas : undefined,
          glm: r.glm || undefined,
          description: r.description || undefined,
          remarks: r.description || undefined,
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
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-emerald-600" />
            <h1 className="text-2xl font-bold text-slate-900">Bulk Import Inward Lots</h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Upload Excel (.xlsx / .xls) with multiple fabric lots. Physical takas and inventory receipts are generated automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={generateInwardExcelTemplate}
            className="px-3.5 py-2 bg-white text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer w-full sm:w-auto"
          >
            <Download className="w-4 h-4 text-slate-600" />
            Download Excel Template
          </button>
          <Link
            href="/inward"
            className="px-3.5 py-2 bg-white text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-xs w-full sm:w-auto text-center"
          >
            <ArrowLeft className="w-4 h-4 text-slate-600" />
            Back to Inward Lots
          </Link>
        </div>
      </div>

      {/* Success / Completion Banner */}
      {importResult && (
        <div className={`border rounded-xl p-6 space-y-4 ${
          (importResult.importedLotsCount ?? 0) > 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'
        }`}>
          <div className="flex items-center gap-3 font-bold text-lg">
            <CheckCircle2 className={`w-6 h-6 ${
              (importResult.importedLotsCount ?? 0) > 0 ? 'text-emerald-600' : 'text-amber-600'
            }`} />
            <span className={(importResult.importedLotsCount ?? 0) > 0 ? 'text-emerald-800' : 'text-amber-800'}>
              {(importResult.importedLotsCount ?? 0) > 0 ? 'Import Successful!' : 'Import Completed'}
            </span>
          </div>
          <p className="text-sm text-slate-700">{importResult.message}</p>

          {/* Final Summary Counts */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2">
            <div className="bg-white p-3 rounded-lg border border-emerald-100 shadow-xs">
              <span className="text-xs uppercase font-bold text-slate-500">Imported count</span>
              <p className="text-xl font-bold text-emerald-700 font-mono mt-0.5">{importResult.importedLotsCount ?? 0}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border border-amber-100 shadow-xs">
              <span className="text-xs uppercase font-bold text-slate-500">Skipped count</span>
              <p className="text-xl font-bold text-amber-700 font-mono mt-0.5">{importResult.skippedCount ?? 0}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-xs">
              <span className="text-xs uppercase font-bold text-slate-500">Error count</span>
              <p className="text-xl font-bold text-slate-700 font-mono mt-0.5">{importResult.errorCount ?? 0}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border border-blue-100 shadow-xs">
              <span className="text-xs uppercase font-bold text-slate-500">Parent Receipts Created</span>
              <p className="text-xl font-bold text-blue-700 font-mono mt-0.5">{importResult.receiptsCount ?? 0}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border border-emerald-100 shadow-xs">
              <span className="text-xs uppercase font-bold text-slate-500">Physical Takas Auto-Generated</span>
              <p className="text-xl font-bold text-emerald-700 font-mono mt-0.5">{importResult.rollsCount ?? 0}</p>
            </div>
          </div>

          {/* Skipped Entries List */}
          {importResult.skippedEntries && importResult.skippedEntries.length > 0 && (
            <div className="bg-white border border-amber-200 rounded-lg p-4 space-y-2">
              <h3 className="text-sm font-bold text-slate-900">Skipped Entries</h3>
              <ul className="space-y-1 text-sm text-slate-700 font-mono">
                {importResult.skippedEntries.map((entry: any, i: number) => {
                  const displayLot = entry.lot_id?.toLowerCase().startsWith('lot')
                    ? entry.lot_id
                    : `Lot ${entry.lot_id}`;
                  return (
                    <li key={i}>
                      - {displayLot} — {entry.reason || 'Already exists'}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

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
      {!importResult && step === 'UPLOAD' && (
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

      {/* Column Mapping Step */}
      {!importResult && step === 'MAPPING' && (
        <ExcelColumnMappingStep
          fileName={fileName}
          sheetName={selectedSheet}
          availableSheets={availableSheets}
          onSheetChange={handleSheetChange}
          headers={detectedHeaders}
          sampleValues={sampleValues}
          systemFields={INWARD_IMPORT_FIELDS}
          initialMapping={activeMapping}
          onConfirmMapping={handleConfirmMapping}
          onCancel={handleReset}
          title="Inward Lots — Column Mapping"
          subtitle="Confirm how your Excel columns map to inward lot fields (Customer, Quality, Received Meters, Takas, etc.)."
        />
      )}

      {/* Step 2: Preview & Validation Table */}
      {!importResult && step === 'PREVIEW' && parsedRows.length > 0 && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 space-y-5">
          {/* Preview Header & Summary Cards */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <Eye className="w-5 h-5 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">2. Review &amp; Resolve Rows ({parsedRows.length})</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setStep('MAPPING')}
                className="text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 px-3 py-1.5 rounded-lg transition inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                title="Review or edit column mappings"
              >
                <Columns className="w-3.5 h-3.5 text-blue-600" />
                <span>Edit Mapping</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="text-xs font-semibold text-slate-600 hover:text-red-600 bg-white hover:bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg transition inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                title="Discard file and upload another"
              >
                <span>Change File</span>
              </button>
              {allRowsWithMissingCount > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => handleOpenBulkResolution('SELECTED')}
                    disabled={selectedRowsWithMissingCount === 0}
                    className="text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-40 disabled:cursor-not-allowed px-3 py-1.5 rounded-lg border border-blue-200 transition inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                    title="Create missing masters for selected rows"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Selected {selectedRowsWithMissingCount > 0 ? `(${selectedRowsWithMissingCount})` : ''}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenBulkResolution('ALL')}
                    className="text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 rounded-lg transition inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                    title="Create all missing masters across all rows"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Create All ({allRowsWithMissingCount})</span>
                  </button>
                </>
              )}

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

          {/* Search bar & Selection Info within preview */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <input
              type="text"
              placeholder="Search in preview table..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full max-w-sm border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white text-slate-900 focus:ring-2 focus:ring-blue-500"
            />
            <div className="flex items-center gap-3 text-xs text-slate-500">
              {selectedRowIndices.size > 0 && (
                <span className="text-blue-600 font-semibold">
                  {selectedRowIndices.size} row(s) selected
                </span>
              )}
              <span>
                Showing {displayedRows.length} of {parsedRows.length} rows
              </span>
            </div>
          </div>

          {/* Data Grid Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-[500px]">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-100 sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2.5 text-center w-8">
                    <input
                      type="checkbox"
                      checked={displayedRows.length > 0 && displayedRows.every((r) => selectedRowIndices.has(r.rowIndex))}
                      onChange={handleToggleSelectAllDisplayed}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      title="Select all displayed rows"
                    />
                  </th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">#</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">Status</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">Import Date</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">Group</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">Customer</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">Weaver</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">Fabric Quality</th>
                  <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase">GSM / GLM</th>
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
                    <td colSpan={15} className="px-4 py-8 text-center text-slate-400">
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
                        <td className="px-3 py-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={selectedRowIndices.has(row.rowIndex)}
                            onChange={() => handleToggleSelectRow(row.rowIndex)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>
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

                        {/* Import Date */}
                        <td className="px-3 py-2.5 whitespace-nowrap font-mono text-slate-700">
                          <div className="font-semibold text-slate-900">{row.importDate}</div>
                          {row.isImportDateDefaulted ? (
                            <span className="text-[10px] text-slate-400 font-sans italic">(Current Date)</span>
                          ) : (
                            row.rawImportDate && row.rawImportDate !== row.importDate && (
                              <span className="text-[10px] text-slate-400 font-mono">(Excel: {row.rawImportDate})</span>
                            )
                          )}
                        </td>

                        {/* Group Code */}
                        <td className="px-3 py-2.5 whitespace-nowrap font-mono">
                          {row.groupCode ? (
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-bold text-xs">
                              {row.groupCode}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-xs">—</span>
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
                          <div className="flex items-center justify-end gap-1.5">
                            {hasMissingMasters(row) && (
                              <button
                                type="button"
                                onClick={() => handleOpenRowResolution(row)}
                                className="px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                                title="Create missing master data for this row"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Create New</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(originalIdx)}
                              className="text-red-500 hover:text-red-800 p-1 hover:bg-red-50 rounded transition cursor-pointer"
                              title="Remove row from import"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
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
                  Cannot import while {counts.error} error row(s) remain. Please resolve or remove them.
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

      {/* Row-Level Resolution Modal */}
      {rowModalOpen && resolvingRow && (() => {
        const missing = getMissingMastersForRow(resolvingRow);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
            <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 animate-in zoom-in-95 duration-150 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center border-b pb-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Resolve Missing Masters</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Row #{resolvingRow.rowIndex} — {resolvingRow.rawCustomer || 'Lot'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRowModalOpen(false);
                    setResolvingRow(null);
                  }}
                  className="text-slate-400 hover:text-slate-600 font-bold p-1 rounded transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {rowModalError && (
                <div className="p-3 bg-red-50 text-red-700 rounded-lg text-xs border border-red-200">
                  {rowModalError}
                </div>
              )}

              <form onSubmit={handleSaveRowMasters} className="space-y-4">
                {/* Customer */}
                {missing.customer && (
                  <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700">🏢 Customer Master</span>
                      {!canCreateCustomer && (
                        <span className="text-[10px] text-amber-700 bg-amber-100 px-2 py-0.5 rounded font-medium">
                          No Permission
                        </span>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Company Name *</label>
                      <input
                        type="text"
                        value={rowFormData.customerName || ''}
                        onChange={(e) => setRowFormData({ ...rowFormData, customerName: e.target.value })}
                        disabled={!canCreateCustomer || savingRowMasters}
                        required
                        className="w-full border border-slate-300 bg-white text-slate-900 rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                      />
                    </div>
                  </div>
                )}

                {/* Weaver */}
                {missing.weaver && (
                  <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700">🧵 Weaver Master</span>
                      {!canCreateWeaver && (
                        <span className="text-[10px] text-amber-700 bg-amber-100 px-2 py-0.5 rounded font-medium">
                          No Permission
                        </span>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Weaver Name *</label>
                      <input
                        type="text"
                        value={rowFormData.weaverName || ''}
                        onChange={(e) => setRowFormData({ ...rowFormData, weaverName: e.target.value })}
                        disabled={!canCreateWeaver || savingRowMasters}
                        required
                        className="w-full border border-slate-300 bg-white text-slate-900 rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                      />
                    </div>
                  </div>
                )}

                {/* Fabric Quality */}
                {missing.quality && (
                  <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-700">📜 Fabric Quality Master</span>
                        <span className="text-[10px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-semibold">
                          Customer-Specific
                        </span>
                      </div>
                      {!canCreateQuality && (
                        <span className="text-[10px] text-amber-700 bg-amber-100 px-2 py-0.5 rounded font-medium">
                          Requires MILL_MASTER role
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Will be created as Customer-Specific and assigned to{' '}
                      <span className="font-semibold text-slate-700">
                        {resolvingRow.customerName || rowFormData.customerName || resolvingRow.rawCustomer || 'Customer'}
                      </span>.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-slate-600 mb-1">Quality Name *</label>
                        <input
                          type="text"
                          value={rowFormData.qualityName || ''}
                          onChange={(e) => setRowFormData({ ...rowFormData, qualityName: e.target.value })}
                          disabled={!canCreateQuality || savingRowMasters}
                          required
                          className="w-full border border-slate-300 bg-white text-slate-900 rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">GSM (Optional)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={rowFormData.qualityGsm || ''}
                          onChange={(e) => setRowFormData({ ...rowFormData, qualityGsm: e.target.value })}
                          disabled={!canCreateQuality || savingRowMasters}
                          placeholder="e.g. 180"
                          className="w-full border border-slate-300 bg-white text-slate-900 rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="pt-2 flex justify-end gap-3 border-t">
                  <button
                    type="button"
                    onClick={() => {
                      setRowModalOpen(false);
                      setResolvingRow(null);
                    }}
                    disabled={savingRowMasters}
                    className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 text-sm font-medium transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingRowMasters}
                    className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-semibold transition disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer shadow-xs"
                  >
                    {savingRowMasters ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Creating...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        <span>Create &amp; Resolve</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Bulk Master Resolution Modal */}
      {bulkModalOpen && (() => {
        const summary = getMissingEntitiesSummary(bulkTargetRows);
        const hasPermissionIssues =
          (summary.customers.length > 0 && !canCreateCustomer) ||
          (summary.weavers.length > 0 && !canCreateWeaver) ||
          (summary.qualities.length > 0 && !canCreateQuality);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
            <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 animate-in zoom-in-95 duration-150 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center border-b pb-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Bulk Master Creation</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Creating {summary.totalCount} unique master(s) across {bulkTargetRows.length} affected row(s)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(false)}
                  disabled={savingBulkMasters}
                  className="text-slate-400 hover:text-slate-600 font-bold p-1 rounded transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {bulkModalError && (
                <div className="p-3 bg-red-50 text-red-700 rounded-lg text-xs border border-red-200">
                  {bulkModalError}
                </div>
              )}

              {hasPermissionIssues && (
                <div className="p-3 bg-amber-50 text-amber-800 rounded-lg text-xs border border-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Your current role does not have permission to create some of the master types below (e.g. Fabric Qualities require MILL_MASTER role).
                  </span>
                </div>
              )}

              <div className="space-y-3 text-xs">
                <p className="text-slate-600">
                  The following unique records will be created once and automatically mapped to all matching rows:
                </p>

                {/* Customers */}
                {summary.customers.length > 0 && (
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between font-bold text-slate-700 uppercase tracking-wider">
                      <span>🏢 Customers ({summary.customers.length})</span>
                      {!canCreateCustomer && <span className="text-amber-700 text-[10px]">No permission</span>}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {summary.customers.map((c, i) => (
                        <span key={i} className="px-2 py-0.5 bg-white border border-slate-300 rounded text-slate-800 font-medium">
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Weavers */}
                {summary.weavers.length > 0 && (
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between font-bold text-slate-700 uppercase tracking-wider">
                      <span>🧵 Weavers ({summary.weavers.length})</span>
                      {!canCreateWeaver && <span className="text-amber-700 text-[10px]">No permission</span>}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {summary.weavers.map((w, i) => (
                        <span key={i} className="px-2 py-0.5 bg-white border border-slate-300 rounded text-slate-800 font-medium">
                          {w}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Qualities */}
                {summary.qualities.length > 0 && (
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between font-bold text-slate-700 uppercase tracking-wider">
                      <span>📜 Fabric Qualities ({summary.qualities.length})</span>
                      {!canCreateQuality && <span className="text-amber-700 text-[10px]">MILL_MASTER only</span>}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {summary.qualities.map((q, i) => (
                        <span key={i} className="px-2 py-0.5 bg-white border border-slate-300 rounded text-slate-800 font-medium">
                          {q.name} {q.gsm ? `(${q.gsm} GSM)` : ''} {q.customerName ? <span className="text-slate-500 font-normal">for {q.customerName}</span> : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {savingBulkMasters && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800 flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                  <span>{bulkProgress || 'Processing master creation...'}</span>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-3 border-t">
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(false)}
                  disabled={savingBulkMasters}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 text-sm font-medium transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmBulkCreate}
                  disabled={savingBulkMasters || summary.totalCount === 0 || hasPermissionIssues}
                  className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-semibold transition disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer shadow-xs"
                >
                  {savingBulkMasters ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Creating Masters...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Create {summary.totalCount} Master(s)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
