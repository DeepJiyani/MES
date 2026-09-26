/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useState, useMemo, useEffect } from 'react';
import {
  type ImportFieldDefinition,
  type MatchConfidence,
  autoMatchColumns,
  validateColumnMapping,
} from '@/lib/excel-column-mapper';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  RotateCcw,
  Sparkles,
  FileSpreadsheet,
  Check,
  ChevronDown,
  Info,
} from 'lucide-react';

export interface ExcelColumnMappingStepProps {
  fileName: string;
  sheetName?: string;
  availableSheets?: string[];
  onSheetChange?: (sheet: string) => void;
  headers: string[];
  sampleValues: Record<string, any[]>;
  systemFields: ImportFieldDefinition[];
  initialMapping?: Record<string, string | null>;
  onConfirmMapping: (confirmedMapping: Record<string, string | null>) => void;
  onCancel: () => void;
  title?: string;
  subtitle?: string;
}

export function ExcelColumnMappingStep({
  fileName,
  sheetName,
  availableSheets = [],
  onSheetChange,
  headers,
  sampleValues,
  systemFields,
  initialMapping,
  onConfirmMapping,
  onCancel,
  title = 'Map Excel Columns to System Fields',
  subtitle = 'Review and confirm how columns in your file match the required system fields.',
}: ExcelColumnMappingStepProps) {
  // Current mapping state: excelHeader -> systemFieldKey (or null if unmapped)
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  // Confidence metadata for badge display
  const [confidence, setConfidence] = useState<Record<string, MatchConfidence>>({});

  // Initialize automatic match or restore initialMapping
  useEffect(() => {
    if (headers && headers.length > 0) {
      if (initialMapping && Object.keys(initialMapping).length > 0) {
        setMapping(initialMapping);
      } else {
        const matchResult = autoMatchColumns(headers, systemFields);
        setMapping(matchResult.mapping);
        setConfidence(matchResult.confidence);
      }
    }
  }, [headers, systemFields, initialMapping]);

  // Handle single column mapping change
  const handleFieldChange = (excelCol: string, fieldKey: string | null) => {
    setMapping((prev) => ({
      ...prev,
      [excelCol]: fieldKey || null,
    }));
    // When user manually selects or unmaps, update confidence state
    setConfidence((prev) => ({
      ...prev,
      [excelCol]: fieldKey ? 'EXACT' : 'NONE',
    }));
  };

  // Reset to automated suggestions
  const handleResetSuggestions = () => {
    const matchResult = autoMatchColumns(headers, systemFields);
    setMapping(matchResult.mapping);
    setConfidence(matchResult.confidence);
  };

  // Clear all mappings
  const handleClearAll = () => {
    const cleared: Record<string, string | null> = {};
    const noConfidence: Record<string, MatchConfidence> = {};
    for (const h of headers) {
      cleared[h] = null;
      noConfidence[h] = 'NONE';
    }
    setMapping(cleared);
    setConfidence(noConfidence);
  };

  // Mapping Validation
  const validation = useMemo(() => {
    return validateColumnMapping(mapping, systemFields);
  }, [mapping, systemFields]);

  // Set of already mapped field keys to highlight duplicates/used fields
  const mappedFieldKeys = useMemo(() => {
    const map = new Map<string, number>();
    for (const val of Object.values(mapping)) {
      if (val) {
        map.set(val, (map.get(val) || 0) + 1);
      }
    }
    return map;
  }, [mapping]);

  // Count stats
  const stats = useMemo(() => {
    let mappedCount = 0;
    let ignoredCount = 0;
    for (const h of headers) {
      if (mapping[h]) mappedCount++;
      else ignoredCount++;
    }

    const requiredFields = systemFields.filter((f) => f.required);
    const mappedRequiredCount = requiredFields.filter((f) =>
      Boolean(Object.values(mapping).includes(f.key))
    ).length;

    return {
      total: headers.length,
      mappedCount,
      ignoredCount,
      requiredTotal: requiredFields.length,
      mappedRequiredCount,
      allRequiredSatisfied: mappedRequiredCount === requiredFields.length,
    };
  }, [headers, mapping, systemFields]);

  const handleConfirm = () => {
    if (!validation.isValid) return;
    onConfirmMapping(mapping);
  };

  return (
    <div className="space-y-6">
      {/* Header & Meta banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-blue-50 text-blue-700 rounded-lg border border-blue-200">
                <FileSpreadsheet className="w-5 h-5" />
              </span>
              <h2 className="text-xl font-bold text-slate-900">{title}</h2>
            </div>
            <p className="text-sm text-slate-500 mt-1">{subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Sheet Selector if multiple sheets available */}
            {availableSheets.length > 1 && onSheetChange && (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg">
                <span>Sheet:</span>
                <select
                  value={sheetName}
                  onChange={(e) => onSheetChange(e.target.value)}
                  className="bg-transparent font-bold text-slate-800 focus:outline-hidden cursor-pointer"
                >
                  {availableSheets.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </div>
            )}

            <button
              type="button"
              onClick={handleResetSuggestions}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition"
              title="Reset mappings to intelligent automatic match suggestions"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              Reset Suggestions
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 rounded-lg transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear All
            </button>
          </div>
        </div>

        {/* File & Mapping Summary Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-100">
          <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200/80">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">File Loaded</span>
            <p className="text-xs font-mono font-bold text-slate-800 truncate mt-0.5" title={fileName}>
              {fileName || 'data.xlsx'}
            </p>
          </div>

          <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200/80">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Excel Columns</span>
            <p className="text-sm font-bold text-slate-800 mt-0.5">
              {stats.total} <span className="text-xs font-normal text-slate-500">detected</span>
            </p>
          </div>

          <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200/80">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Mapped Columns</span>
            <p className="text-sm font-bold text-blue-700 mt-0.5">
              {stats.mappedCount}{' '}
              <span className="text-xs font-normal text-slate-500">({stats.ignoredCount} ignored)</span>
            </p>
          </div>

          <div
            className={`rounded-lg p-2.5 border ${
              stats.allRequiredSatisfied
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <span className="text-[11px] font-semibold uppercase tracking-wide">
              Required Fields
            </span>
            <p className="text-sm font-bold mt-0.5 flex items-center gap-1.5">
              {stats.allRequiredSatisfied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{stats.mappedRequiredCount}/{stats.requiredTotal} Mapped</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{stats.mappedRequiredCount}/{stats.requiredTotal} Mapped</span>
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Validation Warning Alert */}
      {!validation.isValid && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-900 space-y-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span className="font-bold text-sm">Cannot proceed with current column mapping:</span>
          </div>
          <ul className="list-disc list-inside text-xs space-y-1 text-red-800 ml-2">
            {validation.errors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Mapping Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[550px] text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px] font-bold tracking-wider">
              <tr>
                <th className="py-3 px-4 w-[38%]">Excel Column & Sample Value</th>
                <th className="py-3 px-2 w-[5%] text-center"></th>
                <th className="py-3 px-4 w-[42%]">Mapped System Field</th>
                <th className="py-3 px-4 w-[15%] text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {headers.map((excelCol) => {
                const mappedFieldKey = mapping[excelCol];
                const mappedDef = systemFields.find((f) => f.key === mappedFieldKey);
                const isDuplicate = mappedFieldKey ? (mappedFieldKeys.get(mappedFieldKey) || 0) > 1 : false;
                const matchConf = confidence[excelCol] || 'NONE';
                const samples = sampleValues[excelCol] || [];
                const samplePreview = samples.length > 0 ? String(samples[0]) : '';

                return (
                  <tr
                    key={excelCol}
                    className={`hover:bg-slate-50/70 transition-colors ${
                      isDuplicate
                        ? 'bg-red-50/30'
                        : mappedDef?.required
                        ? 'bg-blue-50/15'
                        : ''
                    }`}
                  >
                    {/* Excel Column + Sample Preview */}
                    <td className="py-3.5 px-4 align-middle">
                      <div className="font-bold text-slate-900 flex items-center gap-2">
                        <span>{excelCol}</span>
                      </div>
                      {samplePreview ? (
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                            Sample
                          </span>
                          <span className="font-mono text-slate-700 truncate max-w-[280px]" title={samplePreview}>
                            &quot;{samplePreview}&quot;
                          </span>
                        </div>
                      ) : (
                        <div className="mt-1 text-xs text-slate-400 italic">No preview data</div>
                      )}
                    </td>

                    {/* Arrow */}
                    <td className="py-3.5 px-2 text-center align-middle text-slate-400">
                      <ArrowRight className="w-4 h-4 mx-auto" />
                    </td>

                    {/* System Field Dropdown */}
                    <td className="py-3.5 px-4 align-middle">
                      <div className="space-y-1">
                        <select
                          value={mappedFieldKey || ''}
                          onChange={(e) => handleFieldChange(excelCol, e.target.value || null)}
                          className={`w-full rounded-lg text-sm px-3 py-2 border font-medium transition cursor-pointer ${
                            isDuplicate
                              ? 'border-red-400 bg-red-50 text-red-900 focus:ring-2 focus:ring-red-300'
                              : mappedDef?.required
                              ? 'border-blue-300 bg-blue-50/40 text-blue-950 font-semibold focus:ring-2 focus:ring-blue-300'
                              : mappedFieldKey
                              ? 'border-slate-300 bg-white text-slate-900 focus:ring-2 focus:ring-slate-300'
                              : 'border-slate-200 bg-slate-50/70 text-slate-500 italic'
                          }`}
                        >
                          <option value="" className="text-slate-500 italic font-normal">
                            -- Do Not Import (Ignore) --
                          </option>

                          <optgroup label="── Required System Fields ──">
                            {systemFields
                              .filter((f) => f.required)
                              .map((f) => {
                                const isMappedElsewhere =
                                  mappedFieldKeys.has(f.key) && mappedFieldKey !== f.key;
                                return (
                                  <option
                                    key={f.key}
                                    value={f.key}
                                    className={isMappedElsewhere ? 'text-slate-400' : 'text-slate-900 font-semibold'}
                                  >
                                    ★ {f.label} (Required) {isMappedElsewhere ? '— [Already Mapped]' : ''}
                                  </option>
                                );
                              })}
                          </optgroup>

                          <optgroup label="── Optional System Fields ──">
                            {systemFields
                              .filter((f) => !f.required)
                              .map((f) => {
                                const isMappedElsewhere =
                                  mappedFieldKeys.has(f.key) && mappedFieldKey !== f.key;
                                return (
                                  <option
                                    key={f.key}
                                    value={f.key}
                                    className={isMappedElsewhere ? 'text-slate-400' : 'text-slate-900'}
                                  >
                                    {f.label} (Optional) {isMappedElsewhere ? '— [Already Mapped]' : ''}
                                  </option>
                                );
                              })}
                          </optgroup>
                        </select>

                        {/* Description help note if field is selected */}
                        {mappedDef?.description && (
                          <p className="text-[11px] text-slate-500 flex items-center gap-1">
                            <Info className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{mappedDef.description}</span>
                          </p>
                        )}
                      </div>
                    </td>

                    {/* Status Badge */}
                    <td className="py-3.5 px-4 text-center align-middle">
                      {isDuplicate ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-700 border border-red-200">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          Duplicate
                        </span>
                      ) : mappedDef ? (
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            {mappedDef.required ? 'Required ✓' : 'Mapped ✓'}
                          </span>
                          {matchConf !== 'NONE' && (
                            <span className="text-[10px] text-slate-500 font-medium capitalize">
                              {matchConf === 'EXACT'
                                ? 'Exact match'
                                : matchConf === 'NORMALIZED'
                                ? 'Normalized'
                                : matchConf === 'ALIAS'
                                ? 'Known alias'
                                : 'Suggested'}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-500 border border-slate-200">
                          Ignored
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Unmapped Required Fields Alert if any */}
      {validation.missingRequiredFields.length > 0 && (
        <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-xl flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900">
            <span className="font-bold">Missing Required System Fields:</span>
            <p className="mt-1">
              The following required fields must be assigned to an Excel column before you can proceed:
            </p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {validation.missingRequiredFields.map((f) => (
                <span
                  key={f.key}
                  className="px-2 py-0.5 bg-white border border-amber-300 text-amber-900 font-bold rounded-md shadow-2xs"
                >
                  ★ {f.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Action Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="w-full sm:w-auto px-5 py-2.5 text-sm font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-slate-300 rounded-xl transition shadow-2xs"
        >
          Cancel & Choose Another File
        </button>

        <button
          type="button"
          disabled={!validation.isValid}
          onClick={handleConfirm}
          className={`w-full sm:w-auto px-6 py-2.5 text-sm font-bold rounded-xl transition flex items-center justify-center gap-2 shadow-xs ${
            validation.isValid
              ? 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer'
              : 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
          }`}
        >
          <span>Confirm & Continue to Preview</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
