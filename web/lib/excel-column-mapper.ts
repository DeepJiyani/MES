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
 * Checks if a row is completely empty or blank.
 */
export function isBlankRow(rowValues: any[]): boolean {
  if (!rowValues || !Array.isArray(rowValues)) return true;
  return rowValues.every(
    (cell) => cell === null || cell === undefined || String(cell).trim() === ''
  );
}

/**
 * Checks if a row is a total / summary row (e.g. Total, Grand Total, Sub Total).
 */
export function isTotalRow(rowValues: any[]): boolean {
  if (!rowValues || !Array.isArray(rowValues)) return false;
  const nonBlank = rowValues
    .map((v) => (v !== null && v !== undefined ? String(v).trim() : ''))
    .filter((s) => s.length > 0);

  if (nonBlank.length === 0) return false;

  for (const cell of nonBlank) {
    const lower = cell.toLowerCase();
    const norm = normalizeHeader(cell);
    if (
      lower.startsWith('total') ||
      lower.startsWith('grand total') ||
      lower.startsWith('sub total') ||
      lower.startsWith('subtotal') ||
      lower.startsWith('summary') ||
      norm === 'total' ||
      norm === 'grandtotal' ||
      norm === 'subtotal' ||
      norm === 'sub_total' ||
      norm === 'totalqty' ||
      norm === 'totals'
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Checks if a row is a footer, print timestamp, or system generation row.
 */
export function isFooterOrSystemRow(rowValues: any[]): boolean {
  if (!rowValues || !Array.isArray(rowValues)) return false;
  const nonBlank = rowValues
    .map((v) => (v !== null && v !== undefined ? String(v).trim() : ''))
    .filter((s) => s.length > 0);

  if (nonBlank.length === 0) return false;

  for (const cell of nonBlank) {
    const lower = cell.toLowerCase();
    if (
      /^page\s*\d+(\s*of\s*\d+)?$/i.test(lower) ||
      /^printed\s*on/i.test(lower) ||
      /^generated\s*(by|at)/i.test(lower) ||
      /^report\s*id/i.test(lower) ||
      /^run\s*date/i.test(lower) ||
      /^user\s*:/i.test(lower) ||
      /^end\s*of\s*report/i.test(lower) ||
      /^\*{3,}$/.test(cell)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Checks if a row is a report title, date range info, or repeated metadata block.
 */
export function isReportTitleOrMetadataRow(rowValues: any[]): boolean {
  if (!rowValues || !Array.isArray(rowValues)) return false;
  const nonBlank = rowValues
    .map((v) => (v !== null && v !== undefined ? String(v).trim() : ''))
    .filter((s) => s.length > 0);

  if (nonBlank.length === 0) return false;

  for (const cell of nonBlank) {
    const lower = cell.toLowerCase();
    if (
      /^period\s*:/i.test(lower) ||
      /^date\s*range\s*:/i.test(lower) ||
      /^report\s*(title|name)?\s*:/i.test(lower) ||
      /^inward\s*(report|register|book|summary)/i.test(lower) ||
      /^daily\s*inward/i.test(lower) ||
      /^summary\s*report/i.test(lower) ||
      /^as\s*on\s*:/i.test(lower) ||
      /^company\s*:/i.test(lower) ||
      /^branch\s*:/i.test(lower) ||
      /\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\s+to\s+\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}/i.test(lower)
    ) {
      return true;
    }
  }

  // If a row has only 1 or 2 non-blank cells, check if it contains typical title keywords
  if (nonBlank.length <= 2) {
    const joined = nonBlank.join(' ').toLowerCase();
    if (
      joined.includes('report') ||
      joined.includes('register') ||
      joined.includes('period') ||
      joined.includes('pvt') ||
      joined.includes('ltd') ||
      joined.includes('limited') ||
      joined.includes('mills') ||
      joined.includes('textiles') ||
      joined.includes('statement')
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Dynamically detects whether a row represents a header row based on recognizable header names.
 */
export function detectHeaderRow(
  rowValues: any[],
  systemFields: ImportFieldDefinition[] = INWARD_IMPORT_FIELDS
): { isHeader: boolean; matchedCount: number; mapping: Record<string, string | null> } {
  if (!rowValues || !Array.isArray(rowValues)) {
    return { isHeader: false, matchedCount: 0, mapping: {} };
  }

  const rawStrings = rowValues.map((v) => (v !== null && v !== undefined ? String(v).trim() : ''));
  const nonBlankCells = rawStrings.filter((s) => s.length > 0);

  if (nonBlankCells.length < 2) {
    return { isHeader: false, matchedCount: 0, mapping: {} };
  }

  // Quick exclusion for total / summary / footer / date-range rows
  const joinedLower = nonBlankCells.join(' ').toLowerCase();
  if (
    /^(total|grand\s*total|sub\s*total|subtotal|summary)/i.test(nonBlankCells[0]) ||
    /^(page\s*\d+|printed\s*on|generated\s*(by|at)|end\s*of\s*report)/i.test(nonBlankCells[0]) ||
    /^(period|date\s*range|from\s*:?|as\s*on\s*:?)/i.test(nonBlankCells[0]) ||
    joinedLower.includes('date range') ||
    joinedLower.includes('end of report')
  ) {
    return { isHeader: false, matchedCount: 0, mapping: {} };
  }

  // Run autoMatchColumns on all non-blank cells
  const autoMatch = autoMatchColumns(nonBlankCells, systemFields);
  const matchedFieldKeys = new Set(
    Object.values(autoMatch.mapping).filter((k): k is string => Boolean(k))
  );

  const matchedCount = matchedFieldKeys.size;
  const hasKeyField =
    matchedFieldKeys.has('Customer') ||
    matchedFieldKeys.has('Quality') ||
    matchedFieldKeys.has('Received Meters') ||
    matchedFieldKeys.has('Lot Number') ||
    matchedFieldKeys.has('Challan Number');

  // A row is considered a header if at least 3 recognizable fields match,
  // or at least 2 match including a core key field.
  const isHeader = matchedCount >= 3 || (matchedCount >= 2 && hasKeyField);

  return {
    isHeader,
    matchedCount,
    mapping: autoMatch.mapping,
  };
}

export interface DynamicInwardParseResult {
  rows: Record<string, any>[];
  headers: string[];
  sampleValues: Record<string, any[]>;
  detectedHeaderRows: number[]; // 1-based row indices of detected header rows
}

/**
 * Timezone-safe extraction of calendar date from row cells or text.
 * Correctly extracts DD-MM-YYYY (e.g. 23-09-2026 -> 23/09/2026), DD/MM/YYYY, YYYY-MM-DD,
 * Excel serial date numbers, and Date objects.
 */
export function extractReportDate(rowValues: any[]): { formatted: string; display: string } | null {
  if (!rowValues || !Array.isArray(rowValues)) return null;

  for (const cell of rowValues) {
    if (cell === null || cell === undefined || cell === '') continue;

    // 1. Date object (preserve exact calendar date without timezone shift)
    if (cell instanceof Date && !isNaN(cell.getTime())) {
      const dObj = new Date(cell.getTime() + 12 * 3600 * 1000);
      const y = dObj.getUTCFullYear();
      const m = dObj.getUTCMonth() + 1;
      const d = dObj.getUTCDate();
      return {
        formatted: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        display: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`,
      };
    }

    // 2. Excel serial number (30000 - 60000 covers 1982 to 2064)
    if (typeof cell === 'number' && cell >= 30000 && cell <= 60000) {
      if (typeof XLSX !== 'undefined' && XLSX.SSF && typeof XLSX.SSF.parse_date_code === 'function') {
        const p = XLSX.SSF.parse_date_code(cell);
        if (p && p.y && p.m && p.d) {
          return {
            formatted: `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`,
            display: `${String(p.d).padStart(2, '0')}/${String(p.m).padStart(2, '0')}/${p.y}`,
          };
        }
      }
      const intVal = Math.floor(cell);
      const adjusted = intVal > 60 ? intVal - 1 : intVal;
      const dObj = new Date(Date.UTC(1900, 0, adjusted));
      if (!isNaN(dObj.getTime())) {
        const y = dObj.getUTCFullYear();
        const m = dObj.getUTCMonth() + 1;
        const d = dObj.getUTCDate();
        return {
          formatted: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
          display: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`,
        };
      }
    }

    // 3. String representation
    const str = String(cell).trim();
    if (!str) continue;

    // Check for explicit date label prefix e.g. "Date: 23-09-2026" or "Date : 23/09/2026"
    const prefixMatch = str.match(/(?:date|dated|dt\.?|period|as\s*on|report\s*date)\s*[:=-]?\s*(\d{1,2}[-\/.]\d{1,2}[-\/.]\d{4}|\d{4}[-\/.]\d{1,2}[-\/.]\d{1,2})/i);
    const candidateStr = prefixMatch ? prefixMatch[1] : str;

    // Match DD-MM-YYYY or DD/MM/YYYY
    const dmyMatch = candidateStr.match(/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})\b/);
    if (dmyMatch) {
      const d = parseInt(dmyMatch[1], 10);
      const m = parseInt(dmyMatch[2], 10);
      const y = parseInt(dmyMatch[3], 10);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 && y <= 2100) {
        return {
          formatted: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
          display: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`,
        };
      }
    }

    // Match YYYY-MM-DD or YYYY/MM/DD
    const ymdMatch = candidateStr.match(/\b(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/);
    if (ymdMatch) {
      const y = parseInt(ymdMatch[1], 10);
      const m = parseInt(ymdMatch[2], 10);
      const d = parseInt(ymdMatch[3], 10);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 && y <= 2100) {
        return {
          formatted: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
          display: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`,
        };
      }
    }
  }

  return null;
}

/**
 * Scans an entire Excel sheet dynamically to detect header rows (which may appear at row 5,
 * row 62, or any arbitrary rows, possibly repeated multiple times).
 * Establishes column mappings per header block, extracts valid data rows, and ignores
 * pre-header/title rows, blank rows, metadata, totals, and footers.
 */
export function parseDynamicInwardSheet(
  worksheet: XLSX.WorkSheet,
  userMapping?: Record<string, string | null>,
  systemFields: ImportFieldDefinition[] = INWARD_IMPORT_FIELDS
): DynamicInwardParseResult {
  const matrix: any[][] = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (!matrix || matrix.length === 0) {
    return { rows: [], headers: [], sampleValues: {}, detectedHeaderRows: [] };
  }

  const detectedHeaderRows: number[] = [];
  const primaryHeaders: string[] = [];
  const sampleValues: Record<string, any[]> = {};

  let currentHeaderNames: string[] = [];
  let currentColToField = new Map<number, ImportFieldDefinition>();
  let currentActiveMapping: Record<string, string | null> = {};
  let currentSectionDate: { formatted: string; display: string } | null = null;

  const parsedRows: Record<string, any>[] = [];

  const fieldLookup = new Map<string, ImportFieldDefinition>();
  for (const f of systemFields) {
    fieldLookup.set(f.key, f);
  }

  for (let r = 0; r < matrix.length; r++) {
    const row = matrix[r];
    if (!row || !Array.isArray(row)) continue;

    // 1. Skip completely blank rows
    if (isBlankRow(row)) continue;

    // Check if this row (title, metadata, or header) declares an actual report date
    const rowReportDate = extractReportDate(row);
    if (rowReportDate) {
      currentSectionDate = rowReportDate;
    }

    // 2. Check if this is a header row
    const headerDetection = detectHeaderRow(row, systemFields);
    if (headerDetection.isHeader) {
      detectedHeaderRows.push(r + 1); // 1-based index

      // Establish new column mapping for this block
      currentHeaderNames = row.map((c) => String(c ?? '').trim());
      currentActiveMapping = { ...headerDetection.mapping };

      // If userMapping was provided, apply it to matching column names
      if (userMapping) {
        for (const [colName, targetField] of Object.entries(userMapping)) {
          if (targetField !== undefined) {
            currentActiveMapping[colName] = targetField;
          }
        }
      }

      currentColToField = new Map();
      for (let c = 0; c < currentHeaderNames.length; c++) {
        const colName = currentHeaderNames[c];
        if (!colName) continue;
        const mappedKey = currentActiveMapping[colName] ?? headerDetection.mapping[colName];
        if (mappedKey && fieldLookup.has(mappedKey)) {
          currentColToField.set(c, fieldLookup.get(mappedKey)!);
        }
      }

      // If this is the first header row, store primaryHeaders & initialize sampleValues
      if (primaryHeaders.length === 0) {
        for (const h of currentHeaderNames) {
          if (h && !primaryHeaders.includes(h)) {
            primaryHeaders.push(h);
            sampleValues[h] = [];
          }
        }
      }
      continue; // Header row itself is not a data row
    }

    // 3. If no header row has been detected yet, this row is pre-header report/title info -> IGNORE
    if (detectedHeaderRows.length === 0) {
      continue;
    }

    // 4. Ignore total/summary rows
    if (isTotalRow(row)) {
      continue;
    }

    // 5. Ignore footer/system rows
    if (isFooterOrSystemRow(row)) {
      continue;
    }

    // 6. Ignore report title or repeated metadata rows
    if (isReportTitleOrMetadataRow(row)) {
      continue;
    }

    // 7. Extract data row according to current active block mapping
    const rowObj: Record<string, any> = {
      __sourceRowIndex: r + 1,
    };
    let hasMappedContent = false;
    let filledColCount = 0;

    for (let c = 0; c < row.length; c++) {
      const val = row[c];
      const strVal = val !== null && val !== undefined ? String(val).trim() : '';
      if (strVal.length > 0) filledColCount++;

      const headerName = currentHeaderNames[c];
      if (headerName) {
        rowObj[headerName] = val;
        if (sampleValues[headerName] && strVal.length > 0 && sampleValues[headerName].length < 5) {
          sampleValues[headerName].push(val);
        }
      }

      if (currentColToField.has(c)) {
        const field = currentColToField.get(c)!;
        if (strVal.length > 0) {
          hasMappedContent = true;
        }
        rowObj[field.label] = val;
        rowObj[field.key] = val;
        rowObj[field.key.toLowerCase()] = val;
        rowObj[field.key.toLowerCase().replace(/\s+/g, '_')] = val;
        rowObj[field.label.toLowerCase()] = val;
        rowObj[field.label.toLowerCase().replace(/\s+/g, '_')] = val;
      }
    }

    // If row had no content in any mapped columns, ignore as stray/empty row
    if (!hasMappedContent) {
      continue;
    }

    // If row has very few filled columns and lacks key fields, it's intermediate metadata
    if (filledColCount <= 2 && (!rowObj['Customer'] || !rowObj['Quality'])) {
      continue;
    }

    // Resolve date: prioritize row's own mapped date if present, else fallback to current section date
    const rawRowDateVal = rowObj['Lot Import Date'] || rowObj['Date'];
    if (rawRowDateVal !== undefined && rawRowDateVal !== null && String(rawRowDateVal).trim() !== '') {
      const parsedRowDate = extractReportDate([rawRowDateVal]);
      if (parsedRowDate) {
        rowObj['Lot Import Date'] = parsedRowDate.display;
        rowObj['Date'] = parsedRowDate.display;
        rowObj['date'] = parsedRowDate.display;
        rowObj['lot_import_date'] = parsedRowDate.display;
        rowObj['__sectionDateFormatted'] = parsedRowDate.formatted;
      }
    } else if (currentSectionDate) {
      rowObj['Lot Import Date'] = currentSectionDate.display;
      rowObj['Date'] = currentSectionDate.display;
      rowObj['date'] = currentSectionDate.display;
      rowObj['lot_import_date'] = currentSectionDate.display;
      rowObj['__sectionDateFormatted'] = currentSectionDate.formatted;
    }

    parsedRows.push(rowObj);
  }

  return {
    rows: parsedRows,
    headers: primaryHeaders,
    sampleValues,
    detectedHeaderRows,
  };
}

/**
 * Extracts headers and sample preview values from an Excel sheet.
 * Uses dynamic header detection to find the actual header row and sample values.
 */
export function readExcelSheetHeadersAndSamples(
  worksheet: XLSX.WorkSheet,
  maxSampleRows = 5,
  systemFields: ImportFieldDefinition[] = INWARD_IMPORT_FIELDS
): { headers: string[]; sampleValues: Record<string, any[]>; headerRowIndex: number } {
  const dynamicResult = parseDynamicInwardSheet(worksheet, undefined, systemFields);
  if (dynamicResult.headers.length > 0 && dynamicResult.detectedHeaderRows.length > 0) {
    return {
      headers: dynamicResult.headers,
      sampleValues: dynamicResult.sampleValues,
      headerRowIndex: dynamicResult.detectedHeaderRows[0] - 1, // 0-based
    };
  }

  // Fallback to legacy first-row detection if no recognizable headers found
  const matrix: any[][] = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (!matrix || matrix.length === 0) {
    return { headers: [], sampleValues: {}, headerRowIndex: 0 };
  }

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
      'Name',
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
      'G.Mts',
      'G. Mts',
      'GMts',
      'gMts',
      'G Mts',
      'Grey Meters',
      'Grey Mts',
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
      'LotNo.',
      'LotNo',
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
    aliases: ['Group', 'Grp Code', 'GroupCode', 'Grp', 'Customer Group', 'GrpCd', 'Grp Cd'],
    description: 'Short customer/group identifier from Inward Book (e.g. ARH, VJS).',
  },
  {
    key: 'Weaver',
    label: 'Weaver',
    required: false,
    aliases: ['Weaver Name', 'Weaver Code', 'Mill', 'Loom', 'Supplier', 'Vendor', 'Weaving Mill', 'Weaver'],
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
