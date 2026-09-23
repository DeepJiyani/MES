/* eslint-disable @typescript-eslint/no-explicit-any */
import * as XLSX from 'xlsx';

export interface ImportFieldDefinition {
  key: string;
  label: string;
  required: boolean;
  aliases?: string[];
  description?: string;
}

export type MatchConfidence = 'EXACT' | 'NORMALIZED' | 'ALIAS' | 'SIMILARITY' | 'NONE';

export interface AutoMatchResult {
  mapping: Record<string, string | null>; // excelColumnName -> fieldKey (or null if unmapped)
  confidence: Record<string, MatchConfidence>;
  matchedLabels: Record<string, string>; // excelColumnName -> fieldLabel
}

export interface MappingValidationResult {
  isValid: boolean;
  missingRequiredFields: ImportFieldDefinition[];
  duplicateMappedFields: { fieldKey: string; fieldLabel: string; excelCols: string[] }[];
  errors: string[];
}

/**
 * Normalizes a header string by lowercasing and stripping all non-alphanumeric characters.
 */
export function normalizeHeader(header: string): string {
  return (header || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Calculates Levenshtein edit distance between two strings.
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const matrix: number[][] = [];
  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1,     // insertion
          matrix[i - 1][j] + 1      // deletion
        );
      }
    }
  }

  return matrix[b.length][a.length];
}

/**
 * Calculates normalized string similarity score between 0 and 1.
 */
export function stringSimilarity(a: string, b: string): number {
  const normA = normalizeHeader(a);
  const normB = normalizeHeader(b);
  if (!normA && !normB) return 1;
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const maxLen = Math.max(normA.length, normB.length);
  const dist = levenshteinDistance(normA, normB);
  return Math.max(0, 1 - dist / maxLen);
}

interface CandidateMatch {
  excelCol: string;
  field: ImportFieldDefinition;
  confidence: MatchConfidence;
  score: number;
}

/**
 * Conservative automatic matching of Excel columns to system fields.
 * - Exact, normalized, and curated alias matches are trusted.
 * - Similarity matches are suggested ONLY when confidence >= 0.88 AND unambiguous.
 * - Ambiguous or low-confidence columns remain UNMAPPED (null).
 * - Enforces 1-to-1 matching: each system field is mapped at most once.
 */
export function autoMatchColumns(
  excelHeaders: string[],
  systemFields: ImportFieldDefinition[]
): AutoMatchResult {
  const candidates: CandidateMatch[] = [];

  for (const rawCol of excelHeaders) {
    const colTrimmed = (rawCol || '').trim();
    if (!colTrimmed) continue;

    const normCol = normalizeHeader(colTrimmed);
    let bestForCol: { field: ImportFieldDefinition; confidence: MatchConfidence; score: number } | null = null;
    let secondBestScore = 0;

    for (const field of systemFields) {
      const normFieldLabel = normalizeHeader(field.label);
      const normFieldKey = normalizeHeader(field.key);

      // 1. Exact Match (case-insensitive)
      if (
        colTrimmed.toLowerCase() === field.label.trim().toLowerCase() ||
        colTrimmed.toLowerCase() === field.key.trim().toLowerCase()
      ) {
        bestForCol = { field, confidence: 'EXACT', score: 1.0 };
        break;
      }

      // 2. Normalized Match
      if (normCol === normFieldLabel || normCol === normFieldKey) {
        if (!bestForCol || bestForCol.score < 0.96) {
          bestForCol = { field, confidence: 'NORMALIZED', score: 0.96 };
        }
        continue;
      }

      // 3. Known Aliases Match
      let aliasMatched = false;
      if (Array.isArray(field.aliases)) {
        for (const alias of field.aliases) {
          if (colTrimmed.toLowerCase() === alias.trim().toLowerCase()) {
            bestForCol = { field, confidence: 'ALIAS', score: 0.93 };
            aliasMatched = true;
            break;
          }
          if (normCol === normalizeHeader(alias)) {
            bestForCol = { field, confidence: 'ALIAS', score: 0.90 };
            aliasMatched = true;
            break;
          }
        }
      }
      if (aliasMatched) continue;

      // 4. Conservative Similarity Matching
      // Only evaluate if strings are sufficiently long (>= 4 chars) to prevent spurious short matches
      if (normCol.length >= 4 && normFieldLabel.length >= 4) {
        const sim = stringSimilarity(normCol, normFieldLabel);
        if (sim >= 0.88) {
          if (!bestForCol || sim > bestForCol.score) {
            if (bestForCol) secondBestScore = bestForCol.score;
            bestForCol = { field, confidence: 'SIMILARITY', score: sim };
          } else if (sim > secondBestScore) {
            secondBestScore = sim;
          }
        }
      }
    }

    // Check conservative conditions for SIMILARITY:
    // Must have clear margin over second best (unambiguous)
    if (bestForCol) {
      if (bestForCol.confidence === 'SIMILARITY') {
        const margin = bestForCol.score - secondBestScore;
        if (bestForCol.score < 0.88 || margin < 0.12) {
          // Ambiguous / uncertain - leave unmapped
          continue;
        }
      }

      candidates.push({
        excelCol: rawCol,
        field: bestForCol.field,
        confidence: bestForCol.confidence,
        score: bestForCol.score,
      });
    }
  }

  // Sort candidates by score descending to resolve any competition for the same system field
  candidates.sort((a, b) => b.score - a.score);

  const mapping: Record<string, string | null> = {};
  const confidence: Record<string, MatchConfidence> = {};
  const matchedLabels: Record<string, string> = {};
  const assignedFields = new Set<string>();

  // Initialize all columns as unmapped
  for (const col of excelHeaders) {
    mapping[col] = null;
    confidence[col] = 'NONE';
    matchedLabels[col] = '';
  }

  // Assign best candidate ensuring each system field is mapped at most once
  for (const cand of candidates) {
    if (!assignedFields.has(cand.field.key) && mapping[cand.excelCol] === null) {
      mapping[cand.excelCol] = cand.field.key;
      confidence[cand.excelCol] = cand.confidence;
      matchedLabels[cand.excelCol] = cand.field.label;
      assignedFields.add(cand.field.key);
    }
  }

  return { mapping, confidence, matchedLabels };
}

/**
 * Validates the column mapping configuration before proceeding to import.
 * - All required system fields must be mapped to an Excel column.
 * - No system field can be mapped to multiple Excel columns.
 */
export function validateColumnMapping(
  mapping: Record<string, string | null>,
  systemFields: ImportFieldDefinition[]
): MappingValidationResult {
  const errors: string[] = [];

  // Find which fields have been mapped
  const fieldKeyToCols = new Map<string, string[]>();
  for (const [excelCol, fieldKey] of Object.entries(mapping)) {
    if (fieldKey && fieldKey.trim() !== '') {
      const existing = fieldKeyToCols.get(fieldKey) || [];
      existing.push(excelCol);
      fieldKeyToCols.set(fieldKey, existing);
    }
  }

  // Check 1: Missing Required Fields
  const missingRequiredFields: ImportFieldDefinition[] = [];
  for (const field of systemFields) {
    if (field.required && !fieldKeyToCols.has(field.key)) {
      missingRequiredFields.push(field);
    }
  }

  if (missingRequiredFields.length > 0) {
    const names = missingRequiredFields.map((f) => `"${f.label}"`).join(', ');
    errors.push(`Required field(s) not mapped: ${names}. Please map these fields to proceed.`);
  }

  // Check 2: Duplicate Mapped System Fields
  const duplicateMappedFields: { fieldKey: string; fieldLabel: string; excelCols: string[] }[] = [];
  fieldKeyToCols.forEach((cols, fieldKey) => {
    if (cols.length > 1) {
      const def = systemFields.find((f) => f.key === fieldKey);
      const label = def?.label || fieldKey;
      duplicateMappedFields.push({ fieldKey, fieldLabel: label, excelCols: cols });
      errors.push(
        `System field "${label}" is mapped to multiple Excel columns: ${cols.map((c: string) => `"${c}"`).join(', ')}. Each system field can only be mapped once.`
      );
    }
  });

  return {
    isValid: errors.length === 0,
    missingRequiredFields,
    duplicateMappedFields,
    errors,
  };
}

/**
 * Transforms raw Excel rows using the confirmed mapping into normalized rows.
 * Both `field.label` and `field.key` are populated with the mapped Excel column's value,
 * ensuring complete compatibility with existing validation functions.
 */
export function applyColumnMapping(
  rawRows: Record<string, any>[],
  mapping: Record<string, string | null>,
  systemFields: ImportFieldDefinition[]
): Record<string, any>[] {
  const fieldLookup = new Map<string, ImportFieldDefinition>();
  for (const f of systemFields) {
    fieldLookup.set(f.key, f);
  }

  return rawRows.map((rawRow) => {
    const normalizedRow: Record<string, any> = { ...rawRow };

    for (const [excelCol, fieldKey] of Object.entries(mapping)) {
      if (fieldKey && fieldLookup.has(fieldKey)) {
        const field = fieldLookup.get(fieldKey)!;
        let val = rawRow[excelCol];

        if (val === undefined || val === null || val === '') {
          const normExcelCol = excelCol.trim().toLowerCase();
          for (const [k, v] of Object.entries(rawRow)) {
            if (k.trim().toLowerCase() === normExcelCol) {
              val = v;
              break;
            }
          }
        }

        // Assign to field label and key, plus canonical lowercase/snake_case variations
        normalizedRow[field.label] = val;
        normalizedRow[field.key] = val;
        normalizedRow[field.key.toLowerCase()] = val;
        normalizedRow[field.key.toLowerCase().replace(/\s+/g, '_')] = val;
        normalizedRow[field.label.toLowerCase()] = val;
        normalizedRow[field.label.toLowerCase().replace(/\s+/g, '_')] = val;
      }
    }

    return normalizedRow;
  });
}

/**
 * Extracts headers and sample preview values from an Excel sheet without extracting all rows.
 */
export function readExcelSheetHeadersAndSamples(
  worksheet: XLSX.WorkSheet,
  maxSampleRows = 5
): { headers: string[]; sampleValues: Record<string, any[]>; headerRowIndex: number } {
  // Read first (maxSampleRows + 1) rows using array of arrays to safely get true header row
  const matrix: any[][] = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (!matrix || matrix.length === 0) {
    return { headers: [], sampleValues: {}, headerRowIndex: 0 };
  }

  // Find header row (first non-empty array)
  let headerRowIndex = 0;
  while (headerRowIndex < matrix.length && (!matrix[headerRowIndex] || matrix[headerRowIndex].length === 0)) {
    headerRowIndex++;
  }

  if (headerRowIndex >= matrix.length) {
    return { headers: [], sampleValues: {}, headerRowIndex: 0 };
  }

  const rawHeaderRow = matrix[headerRowIndex] || [];
  const headers: string[] = rawHeaderRow
    .map((h: any) => (h !== undefined && h !== null ? String(h).trim() : ''))
    .filter((h: string) => h.length > 0);

  const sampleValues: Record<string, any[]> = {};
  for (const h of headers) {
    sampleValues[h] = [];
  }

  // Extract sample values from subsequent rows
  for (let r = headerRowIndex + 1; r < Math.min(matrix.length, headerRowIndex + 1 + maxSampleRows); r++) {
    const row = matrix[r];
    if (!row) continue;
    rawHeaderRow.forEach((h: any, colIdx: number) => {
      const headerName = String(h || '').trim();
      if (headerName && sampleValues[headerName]) {
        const val = row[colIdx];
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          sampleValues[headerName].push(val);
        }
      }
    });
  }

  return { headers, sampleValues, headerRowIndex };
}

// ==========================================
// PREDEFINED SCHEMAS
// ==========================================

export const INWARD_IMPORT_FIELDS: ImportFieldDefinition[] = [
  {
    key: 'Customer',
    label: 'Customer',
    required: true,
    aliases: [
      'Customer Name',
      'Customer Code',
      'Cust',
      'Party',
      'Party Name',
      'PartyName',
      'Client',
      'Buyer',
      'Company Name',
      'Company',
    ],
    description: 'Customer or party name/code. Must exist in Customer Master.',
  },
  {
    key: 'Quality',
    label: 'Quality',
    required: true,
    aliases: [
      'Fabric Quality',
      'Quality Name',
      'Quality Code',
      'Quality / Sort',
      'Sort Name',
      'Sort No',
      'Item',
      'Fabric',
      'Item Name',
    ],
    description: 'Fabric quality name or quality code. Must exist in Quality Master.',
  },
  {
    key: 'Received Takas',
    label: 'Received Takas',
    required: true,
    aliases: [
      'Takas',
      'Rolls',
      'No of Rolls',
      'No. of Takas',
      'Total Rolls',
      'Pcs',
      'Pieces',
      'Taka',
      'Total Takas',
      'Roll Count',
      'Taka Qty',
    ],
    description: 'Number of physical takas (integer >= 1).',
  },
  {
    key: 'Received Meters',
    label: 'Received Meters',
    required: true,
    aliases: [
      'Meters',
      'Total Meters',
      'Length',
      'Mtrs',
      'Qty (Mtrs)',
      'Quantity',
      'Total Qty',
      'Qty',
      'Meter',
      'Fabric Meters',
    ],
    description: 'Total received fabric length in meters (positive decimal).',
  },
  {
    key: 'Challan Number',
    label: 'Challan Number',
    required: false,
    aliases: [
      'Challan No',
      'Challan',
      'Challan #',
      'Delivery Challan',
      'DC No',
      'DC Number',
      'P.C.No.',
      'P.C. No.',
      'P.C.No',
      'PC No',
      'PC Number',
      'PC.No.',
      'PC.No',
      'Inv No',
      'Invoice No',
      'Challan / PC No',
    ],
    description: 'Delivery challan or invoice reference number.',
  },
  {
    key: 'Lot Number',
    label: 'Lot Number',
    required: false,
    aliases: [
      'Lot No',
      'Lot',
      'Lot #',
      'Lot ID',
      'LotID',
      'Lot_Id',
      'Lot_Number',
      'Lot No.',
      'LotId',
      'Batch Number',
      'Batch No',
      'Batch',
    ],
    description: 'Lot identification number from mill or customer.',
  },
  {
    key: 'Lot Import Date',
    label: 'Lot Import Date',
    required: false,
    aliases: [
      'Import Date',
      'Inward Date',
      'Lot Date',
      'Received Date',
      'Date',
      'Challan Date',
      'Arrival Date',
    ],
    description: 'Lot arrival date (DD/MM/YYYY or YYYY-MM-DD). Defaults to today if omitted.',
  },
  {
    key: 'Group Code',
    label: 'Group Code',
    required: false,
    aliases: ['Group', 'Grp Code', 'GroupCode', 'Grp', 'Customer Group'],
    description: 'Short customer/group identifier from Inward Book (e.g. ARH, VJS).',
  },
  {
    key: 'Weaver',
    label: 'Weaver',
    required: false,
    aliases: ['Weaver Name', 'Weaver Code', 'Mill', 'Loom', 'Supplier', 'Vendor', 'Weaving Mill'],
    description: 'Weaver name or code. Must exist in Weaver Master if provided.',
  },
  {
    key: 'GSM',
    label: 'GSM',
    required: false,
    aliases: ['G.S.M.', 'Weight GSM', 'Gsm', 'Fabric GSM', 'Weight (GSM)'],
    description: 'Grams per Square Meter to disambiguate qualities.',
  },
  {
    key: 'GLM',
    label: 'GLM',
    required: false,
    aliases: ['G.L.M.', 'Weight GLM', 'Glm', 'Fabric GLM'],
    description: 'Grams per Linear Meter.',
  },
  {
    key: 'Received KGs',
    label: 'Received KGs',
    required: false,
    aliases: [
      'Received Kg',
      'KGs',
      'Weight',
      'Weight (kg)',
      'Kg',
      'Gross Kg',
      'Net Kg',
      'Gross Weight',
      'Net Weight',
      'Wt',
      'Total Weight',
    ],
    description: 'Total weight in kilograms (positive decimal).',
  },
  {
    key: 'Description',
    label: 'Description',
    required: false,
    aliases: ['Remarks', 'Notes', 'Comment', 'Comments', 'Remark', 'Fabric Details'],
    description: 'Free-text notes or remarks regarding this lot.',
  },
];

export const OUTWARD_IMPORT_FIELDS: ImportFieldDefinition[] = [
  {
    key: 'Lot Number',
    label: 'Lot Number',
    required: true,
    aliases: [
      'Lot No',
      'Lot',
      'Lot ID',
      'LotID',
      'Lot_Number',
      'Lot No.',
      'Batch No',
      'Batch Number',
      'Batch',
      'Lot Code',
    ],
    description: 'Lot identification number matching an existing inward lot.',
  },
  {
    key: 'Outward Takas',
    label: 'Outward Takas',
    required: false,
    aliases: [
      'Takas',
      'Taka',
      'OutwardTakas',
      'Rolls',
      'Outward_Takas',
      'Pcs',
      'Pieces',
      'Dispatched Takas',
      'Dispatch Takas',
    ],
    description: 'Optional number of physical takas being dispatched (integer >= 0). Leave unmapped or blank for meters-only outward.',
  },
  {
    key: 'Outward Meters',
    label: 'Outward Meters',
    required: true,
    aliases: [
      'Meters',
      'Meter',
      'OutwardMeters',
      'Length',
      'Outward_Meters',
      'Mtrs',
      'Dispatched Meters',
      'Dispatch Meters',
      'Qty',
      'Qty (Mtrs)',
    ],
    description: 'Total fabric length in meters being dispatched (positive decimal).',
  },
  {
    key: 'Outward Date',
    label: 'Outward Date',
    required: false,
    aliases: [
      'Date',
      'OutwardDate',
      'Dispatch Date',
      'Outward_Date',
      'Delivery Date',
      'Challan Date',
    ],
    description: 'Outward transaction date (DD/MM/YYYY or YYYY-MM-DD). Defaults to today.',
  },
  {
    key: 'Challan Number',
    label: 'Challan Number',
    required: false,
    aliases: [
      'Challan No',
      'Challan',
      'DC Number',
      'DC No',
      'Challan_Number',
      'P.C.No.',
      'P.C. No.',
      'PC No',
      'PC Number',
      'PC.No.',
      'PC.No',
      'Delivery Challan',
      'Dispatch Challan',
    ],
    description: 'Delivery challan or dispatch reference number.',
  },
  {
    key: 'Remarks',
    label: 'Remarks',
    required: false,
    aliases: ['Remark', 'Notes', 'Description', 'Comment', 'Comments'],
    description: 'Optional dispatch notes or remarks.',
  },
];

/**
 * Helper to convert MasterImportConfig.expectedColumns into ImportFieldDefinition[]
 */
export function masterColumnsToImportFields(
  expectedColumns: Array<{ name: string; required: boolean; aliases?: string[]; description?: string }>
): ImportFieldDefinition[] {
  return expectedColumns.map((col) => ({
    key: col.name,
    label: col.name,
    required: col.required,
    aliases: col.aliases,
    description: col.description,
  }));
}
