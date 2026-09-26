/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import * as XLSX from 'xlsx';
import { api } from '@/lib/api';
import {
  MasterImportConfig,
  ParsedRowResult,
} from '@/lib/master-import-configs';
import {
  Upload,
  Download,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  X,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Columns,
} from 'lucide-react';
import {
  masterColumnsToImportFields,
  readExcelSheetHeadersAndSamples,
  applyColumnMapping,
} from '@/lib/excel-column-mapper';
import { ExcelColumnMappingStep } from '@/components/excel/ExcelColumnMappingStep';

interface MasterExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: MasterImportConfig;
  onImportSuccess?: () => void;
}

interface ImportServerResult {
  total: number;
  imported: number;
  skipped: number;
  failed: number;
  details: Array<{
    row: number;
    name: string;
    code?: string;
    status: 'IMPORTED' | 'SKIPPED' | 'FAILED';
    reason?: string;
  }>;
}

export function MasterExcelImportModal({
  isOpen,
  onClose,
  config,
  onImportSuccess,
}: MasterExcelImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Flow Step: UPLOAD -> MAPPING -> PREVIEW
  const [step, setStep] = useState<'UPLOAD' | 'MAPPING' | 'PREVIEW'>('UPLOAD');

  // Parsing & File State
  const [file, setFile] = useState<File | null>(null);
  const [loadedWorkbook, setLoadedWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [detectedHeaders, setDetectedHeaders] = useState<string[]>([]);
  const [sampleValues, setSampleValues] = useState<Record<string, any[]>>({});
  const [activeMapping, setActiveMapping] = useState<Record<string, string | null>>({});

  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedRowResult[]>([]);
  const [availableSheets, setAvailableSheets] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'ALL' | 'VALID' | 'DUPLICATE' | 'ERROR'>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  // Existing DB items cache
  const [existingItems, setExistingItems] = useState<any[]>([]);
  const [fetchingExisting, setFetchingExisting] = useState(false);

  // Submitting State
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [serverResult, setServerResult] = useState<ImportServerResult | null>(null);

  // Convert expectedColumns to ImportFieldDefinition[] for mapper
  const systemFields = useMemo(() => {
    return masterColumnsToImportFields(config.expectedColumns);
  }, [config.expectedColumns]);

  // Reset all state when modal opens or config changes
  useEffect(() => {
    if (isOpen) {
      setFile(null);
      setLoadedWorkbook(null);
      setDetectedHeaders([]);
      setSampleValues({});
      setActiveMapping({});
      setStep('UPLOAD');
      setParsing(false);
      setParseError(null);
      setParsedRows([]);
      setAvailableSheets([]);
      setSelectedSheet('');
      setActiveTab('ALL');
      setPage(1);
      setImporting(false);
      setImportError(null);
      setServerResult(null);

      // Fetch existing records for duplicate detection in preview
      setFetchingExisting(true);
      api
        .get(config.fetchExistingEndpoint)
        .then((res: any) => {
          if (res.data && Array.isArray(res.data.data)) {
            setExistingItems(res.data.data);
          } else if (Array.isArray(res.data)) {
            setExistingItems(res.data);
          } else {
            setExistingItems([]);
          }
        })
        .catch(() => {
          setExistingItems([]);
        })
        .finally(() => {
          setFetchingExisting(false);
        });
    }
  }, [isOpen, config]);

  // Read headers and sample rows for the mapping screen
  const loadSheetHeaders = useCallback(
    (workbook: XLSX.WorkBook, sheetName: string) => {
      setParsing(true);
      setParseError(null);
      try {
        const sheet = workbook.Sheets[sheetName];
        if (!sheet) {
          setParseError(`Sheet "${sheetName}" was not found in the workbook.`);
          setParsing(false);
          return;
        }

        const { headers, sampleValues: samples } = readExcelSheetHeadersAndSamples(sheet);
        if (!headers || headers.length === 0) {
          setParseError(`Sheet "${sheetName}" is empty or has no header row.`);
          setParsing(false);
          return;
        }

        setDetectedHeaders(headers);
        setSampleValues(samples);
        setStep('MAPPING');
      } catch (err: any) {
        setParseError(`Failed to inspect Excel headers: ${err?.message || 'Unknown error'}`);
      } finally {
        setParsing(false);
      }
    },
    []
  );

  // Handle parsing a chosen workbook sheet with confirmed column mapping
  const parseWorkbookSheet = useCallback(
    (
      workbook: XLSX.WorkBook,
      sheetName: string,
      dbItems: any[],
      mappingOverride?: Record<string, string | null>
    ) => {
      setParsing(true);
      setParseError(null);
      setParsedRows([]);

      try {
        const sheet = workbook.Sheets[sheetName];
        if (!sheet) {
          setParseError(`Sheet "${sheetName}" was not found in the workbook.`);
          setParsing(false);
          return;
        }

        const rawJson: any[] = XLSX.utils.sheet_to_json(sheet, {
          defval: '',
          raw: false,
        });

        if (!rawJson || rawJson.length === 0) {
          setParseError(`Sheet "${sheetName}" is empty or has no data rows.`);
          setParsing(false);
          return;
        }

        // Apply confirmed column mapping to normalize raw rows
        const currentMapping = mappingOverride || activeMapping;
        const normalizedRows = applyColumnMapping(rawJson, currentMapping, systemFields);

        // Parse & validate row by row using existing logic
        const seenInFile = {
          names: new Set<string>(),
          codes: new Set<string>(),
        };

        const validatedResults: ParsedRowResult[] = [];
        normalizedRows.forEach((row, index) => {
          // Row 1 is header, so row 2 is the first data row
          const excelRowNumber = index + 2;
          const result = config.parseAndValidateRow(row, excelRowNumber, dbItems, seenInFile);
          validatedResults.push(result);
        });

        setParsedRows(validatedResults);
        setStep('PREVIEW');
        setPage(1);
      } catch (err: any) {
        setParseError(`Failed to parse Excel sheet: ${err?.message || 'Unknown error'}`);
      } finally {
        setParsing(false);
      }
    },
    [config, activeMapping, systemFields]
  );

  // File selection handler
  const handleFileChange = (selectedFile: File) => {
    if (!selectedFile) return;

    if (!selectedFile.name.endsWith('.xlsx') && !selectedFile.name.endsWith('.xls')) {
      setParseError('Please upload a valid Excel file (.xlsx or .xls).');
      return;
    }

    setFile(selectedFile);
    setParsing(true);
    setParseError(null);
    setParsedRows([]);
    setServerResult(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const buffer = e.target?.result as ArrayBuffer;
        const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
        setLoadedWorkbook(workbook);

        const sheetNames = workbook.SheetNames;
        setAvailableSheets(sheetNames);

        // Pick best sheet:
        // 1. Matches config.sheetName exactly
        // 2. Or first sheet that is NOT "Instructions"
        let chosenSheet = sheetNames.find(
          (s) => s.toLowerCase() === config.sheetName.toLowerCase()
        );
        if (!chosenSheet) {
          chosenSheet = sheetNames.find((s) => s.toLowerCase() !== 'instructions');
        }
        if (!chosenSheet) {
          chosenSheet = sheetNames[0];
        }

        setSelectedSheet(chosenSheet);
        loadSheetHeaders(workbook, chosenSheet);
      } catch (err: any) {
        setParseError(`Failed to read Excel file: ${err?.message || 'Invalid file format'}`);
        setParsing(false);
      }
    };
    reader.onerror = () => {
      setParseError('Error reading file from disk.');
      setParsing(false);
    };
    reader.readAsArrayBuffer(selectedFile);
  };

  // Drag and drop handlers
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (importing) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  // Counts
  const counts = useMemo(() => {
    let valid = 0;
    let duplicate = 0;
    let error = 0;
    for (const r of parsedRows) {
      if (r.status === 'VALID') valid++;
      else if (r.status === 'DUPLICATE') duplicate++;
      else if (r.status === 'ERROR') error++;
    }
    return {
      total: parsedRows.length,
      valid,
      duplicate,
      error,
    };
  }, [parsedRows]);

  // Filtered rows for active tab
  const filteredRows = useMemo(() => {
    if (activeTab === 'ALL') return parsedRows;
    return parsedRows.filter((r) => r.status === activeTab);
  }, [parsedRows, activeTab]);

  // Paginated rows
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const paginatedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, page, pageSize]);

  // Handle Import Execution
  const handleExecuteImport = async () => {
    const validRecords = parsedRows
      .filter((r) => r.status === 'VALID' && r.recordPayload !== null)
      .map((r) => r.recordPayload);

    if (validRecords.length === 0) {
      setImportError('No valid records available to import.');
      return;
    }

    setImporting(true);
    setImportError(null);

    try {
      const response = await api.post(config.apiEndpoint, {
        records: validRecords,
      });

      setServerResult(response.data);
      if (onImportSuccess) {
        onImportSuccess();
      }
    } catch (err: any) {
      setImportError(
        err.response?.data?.message || err.message || 'Import failed on server. Please try again.'
      );
    } finally {
      setImporting(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setLoadedWorkbook(null);
    setDetectedHeaders([]);
    setSampleValues({});
    setActiveMapping({});
    setStep('UPLOAD');
    setParsing(false);
    setParseError(null);
    setParsedRows([]);
    setAvailableSheets([]);
    setSelectedSheet('');
    setActiveTab('ALL');
    setPage(1);
    setImporting(false);
    setServerResult(null);
    setImportError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[96vh] sm:max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between bg-slate-50/80 gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 text-blue-700 rounded-lg shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                {config.title} - Import from Excel
              </h2>
              <p className="text-xs text-slate-500">
                Bulk import records with validation, duplicate detection, and safe preview.
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
            <button
              onClick={config.downloadTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition"
              title="Download standard Excel template with sample data and column instructions"
            >
              <Download className="w-3.5 h-3.5" />
              Download Template
            </button>
            <button
              onClick={onClose}
              disabled={importing}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/60 transition disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* SUCCESS / COMPLETION VIEW */}
          {serverResult ? (
            <div className="space-y-6">
              <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900">
                <div className="flex items-center gap-3 mb-2">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 flex-shrink-0" />
                  <h3 className="text-base font-bold text-emerald-950">
                    Import Processing Completed
                  </h3>
                </div>
                <p className="text-sm text-emerald-800">
                  The server processed your batch successfully. Here is the final execution summary:
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                  <div className="bg-white p-3 rounded-lg border border-emerald-200 shadow-sm text-center">
                    <span className="text-xs text-slate-500 font-medium">Total Submitted</span>
                    <p className="text-xl font-bold text-slate-900">{serverResult.total}</p>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-emerald-200 shadow-sm text-center">
                    <span className="text-xs text-emerald-600 font-medium">Successfully Imported</span>
                    <p className="text-xl font-bold text-emerald-700">{serverResult.imported}</p>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-emerald-200 shadow-sm text-center">
                    <span className="text-xs text-amber-600 font-medium">Skipped / Exists</span>
                    <p className="text-xl font-bold text-amber-700">{serverResult.skipped}</p>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-emerald-200 shadow-sm text-center">
                    <span className="text-xs text-red-600 font-medium">Failed</span>
                    <p className="text-xl font-bold text-red-700">{serverResult.failed}</p>
                  </div>
                </div>
              </div>

              {/* Details table if any skipped or failed */}
              {serverResult.details && serverResult.details.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 font-semibold text-xs text-slate-700 uppercase tracking-wider">
                    Execution Details & Audit Breakdown
                  </div>
                  <div className="max-h-64 overflow-y-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-xs">
                      <thead className="bg-slate-50 sticky top-0">
                        <tr>
                          <th className="px-3 py-2 text-left text-slate-600">Row #</th>
                          <th className="px-3 py-2 text-left text-slate-600">Name</th>
                          <th className="px-3 py-2 text-left text-slate-600">Code</th>
                          <th className="px-3 py-2 text-left text-slate-600">Status</th>
                          <th className="px-3 py-2 text-left text-slate-600">Reason / Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {serverResult.details.map((d, i) => (
                          <tr key={i} className="hover:bg-slate-50">
                            <td className="px-3 py-2 font-mono text-slate-600">
                              {d.row ? `Row ${d.row}` : `#${i + 1}`}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-900">{d.name}</td>
                            <td className="px-3 py-2 font-mono text-slate-600">{d.code || '-'}</td>
                            <td className="px-3 py-2">
                              {d.status === 'IMPORTED' && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                                  Imported
                                </span>
                              )}
                              {d.status === 'SKIPPED' && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800">
                                  Skipped
                                </span>
                              )}
                              {d.status === 'FAILED' && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-red-100 text-red-800">
                                  Failed
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-slate-600">{d.reason || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* UPLOAD & PREVIEW VIEW */
            <>
              {/* File Dropzone / Column Mapping / Selected File Header */}
              {!file || step === 'UPLOAD' ? (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50/50 hover:bg-blue-50/20 rounded-xl p-8 text-center cursor-pointer transition flex flex-col items-center justify-center gap-3"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx, .xls"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        handleFileChange(e.target.files[0]);
                      }
                    }}
                  />
                  <div className="p-3 bg-blue-100 text-blue-600 rounded-full">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Click to upload or drag & drop an Excel file
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Standard Microsoft Excel spreadsheets (.xlsx) only
                    </p>
                  </div>
                  <div className="mt-2 text-xs text-slate-400">
                    Need the template? Click <strong className="text-blue-600 font-medium">Download Template</strong> above to get pre-formatted columns.
                  </div>
                </div>
              ) : step === 'MAPPING' ? (
                <ExcelColumnMappingStep
                  fileName={file.name}
                  sheetName={selectedSheet}
                  availableSheets={availableSheets}
                  onSheetChange={(newSheet) => {
                    setSelectedSheet(newSheet);
                    if (loadedWorkbook) {
                      loadSheetHeaders(loadedWorkbook, newSheet);
                    }
                  }}
                  headers={detectedHeaders}
                  sampleValues={sampleValues}
                  systemFields={systemFields}
                  initialMapping={activeMapping}
                  onConfirmMapping={(confirmedMapping) => {
                    setActiveMapping(confirmedMapping);
                    if (loadedWorkbook) {
                      parseWorkbookSheet(loadedWorkbook, selectedSheet, existingItems, confirmedMapping);
                    }
                  }}
                  onCancel={handleReset}
                  title={`${config.title} — Column Mapping`}
                  subtitle={`Review how columns in "${file.name}" match ${config.title} system fields.`}
                />
              ) : (
                /* Selected File Header in PREVIEW step */
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-100 text-blue-700 rounded-lg">
                      <FileSpreadsheet className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{file.name}</p>
                      <p className="text-xs text-slate-500">
                        {(file.size / 1024).toFixed(1)} KB • {counts.total} record(s) parsed
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setStep('MAPPING')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition"
                    >
                      <Columns className="w-3.5 h-3.5 text-blue-600" />
                      Edit Mapping
                    </button>
                    <button
                      onClick={handleReset}
                      disabled={importing}
                      className="text-xs text-slate-600 hover:text-red-600 font-medium px-2 py-1 rounded hover:bg-slate-200/60 transition"
                    >
                      Change File
                    </button>
                  </div>
                </div>
              )}

              {/* Parsing State */}
              {(parsing || fetchingExisting) && (
                <div className="p-8 text-center text-slate-500 flex flex-col items-center justify-center gap-2">
                  <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
                  <p className="text-sm font-medium">Validating file contents against database...</p>
                </div>
              )}

              {/* Parse Error Display */}
              {parseError && (
                <div className="p-4 bg-red-50 text-red-700 rounded-lg border border-red-200 flex items-start gap-3 text-sm">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-red-500" />
                  <div>
                    <h4 className="font-semibold text-red-900">Validation Notice</h4>
                    <p className="mt-0.5">{parseError}</p>
                  </div>
                </div>
              )}

              {/* Import Server Error Display */}
              {importError && (
                <div className="p-4 bg-red-50 text-red-700 rounded-lg border border-red-200 flex items-start gap-3 text-sm">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-red-500" />
                  <div>
                    <h4 className="font-semibold text-red-900">Import Failed</h4>
                    <p className="mt-0.5">{importError}</p>
                  </div>
                </div>
              )}

              {/* PREVIEW SUMMARY & TABLE */}
              {!parsing && step === 'PREVIEW' && parsedRows.length > 0 && (
                <div className="space-y-4">
                  {/* Summary Stat Pills */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('ALL');
                        setPage(1);
                      }}
                      className={`p-3 rounded-lg border text-left transition ${
                        activeTab === 'ALL'
                          ? 'border-blue-500 bg-blue-50/60 ring-2 ring-blue-500/20'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-xs font-medium text-slate-500">Total in File</span>
                      <p className="text-xl font-bold text-slate-900 mt-0.5">{counts.total}</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('VALID');
                        setPage(1);
                      }}
                      className={`p-3 rounded-lg border text-left transition ${
                        activeTab === 'VALID'
                          ? 'border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-500/20'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Ready to Import
                      </span>
                      <p className="text-xl font-bold text-emerald-700 mt-0.5">{counts.valid}</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('DUPLICATE');
                        setPage(1);
                      }}
                      className={`p-3 rounded-lg border text-left transition ${
                        activeTab === 'DUPLICATE'
                          ? 'border-amber-500 bg-amber-50/60 ring-2 ring-amber-500/20'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-xs font-medium text-amber-700 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> Duplicates (Skipped)
                      </span>
                      <p className="text-xl font-bold text-amber-700 mt-0.5">{counts.duplicate}</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('ERROR');
                        setPage(1);
                      }}
                      className={`p-3 rounded-lg border text-left transition ${
                        activeTab === 'ERROR'
                          ? 'border-red-500 bg-red-50/60 ring-2 ring-red-500/20'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-xs font-medium text-red-700 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" /> Invalid / Errors
                      </span>
                      <p className="text-xl font-bold text-red-700 mt-0.5">{counts.error}</p>
                    </button>
                  </div>

                  {/* Informational banner about non-valid rows */}
                  {(counts.duplicate > 0 || counts.error > 0) && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                      <span>
                        <strong>Safe Processing:</strong> When you proceed, only the {counts.valid} valid record(s) will be imported into the database. Duplicates and invalid rows will be bypassed safely without corrupting data.
                      </span>
                    </div>
                  )}

                  {/* Preview Table */}
                  <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-slate-200 text-xs">
                        <thead className="bg-slate-100">
                          <tr>
                            <th className="px-3 py-2.5 text-left font-semibold text-slate-700 w-16">
                              Row #
                            </th>
                            {config.previewColumns.map((col) => (
                              <th
                                key={col.key}
                                className="px-3 py-2.5 text-left font-semibold text-slate-700"
                              >
                                {col.label}
                              </th>
                            ))}
                            <th className="px-3 py-2.5 text-left font-semibold text-slate-700 w-24">
                              Status
                            </th>
                            <th className="px-3 py-2.5 text-left font-semibold text-slate-700">
                              Validation Notes / Reasons
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {paginatedRows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={config.previewColumns.length + 3}
                                className="px-4 py-6 text-center text-slate-400"
                              >
                                No records matching &quot;{activeTab}&quot; filter.
                              </td>
                            </tr>
                          ) : (
                            paginatedRows.map((row) => (
                              <tr
                                key={row.rowNumber}
                                className={`hover:bg-slate-50 ${
                                  row.status === 'ERROR'
                                    ? 'bg-red-50/30'
                                    : row.status === 'DUPLICATE'
                                    ? 'bg-amber-50/30'
                                    : ''
                                }`}
                              >
                                <td className="px-3 py-2 font-mono text-slate-500 font-medium">
                                  Row {row.rowNumber}
                                </td>
                                {config.previewColumns.map((col) => (
                                  <td
                                    key={col.key}
                                    className="px-3 py-2 text-slate-800 max-w-xs truncate"
                                  >
                                    {col.render
                                      ? col.render(row.previewData[col.key], row)
                                      : row.previewData[col.key] || '-'}
                                  </td>
                                ))}
                                <td className="px-3 py-2 whitespace-nowrap">
                                  {row.status === 'VALID' && (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                                      Ready
                                    </span>
                                  )}
                                  {row.status === 'DUPLICATE' && (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800">
                                      Duplicate
                                    </span>
                                  )}
                                  {row.status === 'ERROR' && (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-red-100 text-red-800">
                                      Invalid
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-xs">
                                  {row.reasons.length > 0 ? (
                                    <ul className="space-y-0.5 text-slate-600 list-disc list-inside">
                                      {row.reasons.map((r, ri) => (
                                        <li
                                          key={ri}
                                          className={
                                            row.status === 'ERROR'
                                              ? 'text-red-600'
                                              : 'text-amber-700'
                                          }
                                        >
                                          {r}
                                        </li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <span className="text-emerald-600 font-medium">
                                      Passed all checks
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                        <span>
                          Showing {(page - 1) * pageSize + 1} to{' '}
                          {Math.min(page * pageSize, filteredRows.length)} of {filteredRows.length}{' '}
                          rows
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            disabled={page === 1}
                            className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 transition"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2 font-medium">
                            Page {page} of {totalPages}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                            disabled={page === totalPages}
                            className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 transition"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        {step !== 'MAPPING' && (
          <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-slate-200 bg-slate-50 flex flex-col-reverse sm:flex-row items-center justify-between gap-3">
            {serverResult ? (
              <div className="flex flex-col sm:flex-row items-center justify-end w-full gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={handleReset}
                  className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition text-center"
                >
                  Import Another File
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition shadow-sm text-center"
                >
                  Done
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={importing}
                  className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition disabled:opacity-50 text-center"
                >
                  Cancel
                </button>

                <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 w-full sm:w-auto">
                  {parsedRows.length > 0 && (
                    <span className="text-xs text-slate-500 hidden sm:inline">
                      {counts.valid} of {counts.total} rows ready
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleExecuteImport}
                    disabled={counts.valid === 0 || importing || parsing}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition shadow-sm"
                  >
                    {importing && <RefreshCw className="w-4 h-4 animate-spin" />}
                    {importing
                      ? 'Importing records...'
                      : `Import ${counts.valid} Record${counts.valid === 1 ? '' : 's'}`}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
