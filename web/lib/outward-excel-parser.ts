/* eslint-disable @typescript-eslint/no-explicit-any */
import * as XLSX from 'xlsx';
/**
 * Outward Excel Parser — Structure-Based Parsing with Fixed Column Positions.
 *
 * Confirmed Physical Excel Columns (0-based index):
 * A (0)  = SALES Date
 * B (1)  = SALES Lot no.
 * C (2)  = SALES Bill no.
 * D (3)  = SALES Item name (Quality)
 * E (4)  = SALES fPcs (Finished PCS)
 * F (5)  = SALES gMts (Outwarded Grey Meters - authoritative)
 * G (6)  = SALES fMts (Finished Meters)
 * H (7)  = SALES sMts (Sorted Meters)
 *
 * I (8)  = INWARD Date
 * J (9)  = INWARD Party name (Customer Name - compulsory)
 * K (10) = INWARD Item name (Quality - reference/matching)
 * L (11) = INWARD gPcs (Received Pieces - reference)
 * M (12) = IGNORE
 * N (13) = INWARD gMts (Received Meters - reference)
 * O (14) = IGNORE
 * P (15) = IGNORE
 * Q (16) = IGNORE
 * R (17) = IGNORE
 * S (18) = IGNORE
 *
 * T (19) = BALANCE Bal gMts (Balance Meters - status authority)
 */

export const OUTWARD_EXCEL_COL = {
  // SALES section
  SALES_DATE: 0,        // Column A: Date
  SALES_LOT_NO: 1,      // Column B: Lot no.
  SALES_BILL_NO: 2,     // Column C: Bill no.
  SALES_ITEM_NAME: 3,   // Column D: Item name
  SALES_FPCS: 4,        // Column E: fPcs
  SALES_GMTS: 5,        // Column F: gMts -> outward_meters
  SALES_FMTS: 6,        // Column G: fMts -> f_meters
  SALES_SMTS: 7,        // Column H: sMts -> s_meters

  // INWARD section
  INWARD_DATE: 8,       // Column I: Date
  INWARD_PARTY_NAME: 9, // Column J: Party name -> customer matching
  INWARD_ITEM_NAME: 10, // Column K: Item name -> quality matching
  INWARD_GPCS: 11,      // Column L: gPcs
  // Column M (12): IGNORED
  INWARD_GMTS: 13,      // Column N: gMts
  // Columns O(14), P(15), Q(16), R(17), S(18): IGNORED

  // BALANCE section
  BALANCE_BAL_GMTS: 19, // Column T: Bal gMts -> outward_status authority
} as const;

export interface OutwardExcelParsedRow {
  rowIndex: number; // 1-based row index in worksheet
  rawRow: any[];

  // SALES fields
  rawDate?: string;
  outwardDate: string;
  isDateDefaulted: boolean;
  lotNumber: string;
  billNumber?: string;
  qualityName: string;
  outwardTakas: number; // SALES.fPcs
  outwardMeters: string; // SALES.gMts (authoritative outward grey meters)
  fMeters?: string;      // SALES.fMts (finished meters)
  sMeters?: string;      // SALES.sMts (sorted meters)

  // INWARD reference fields
  partyName: string;     // INWARD Party name (customer)
  inwardDate?: string;
  inwardTakas?: number;  // INWARD gPcs
  inwardMeters?: string; // INWARD gMts

  // BALANCE fields
  balanceMeters?: string; // Bal gMts (authority for FULL/PARTIAL status)

  // Validation
  status: 'VALID' | 'ERROR' | 'WARNING';
  errors: string[];
  warnings: string[];
}

export interface OutwardExcelParseResult {
  rows: OutwardExcelParsedRow[];
  totalScannedRows: number;
  ignoredRowCount: number;
}

/**
 * Helper to extract trimmed string from row by column index
 */
export function getCellString(row: any[], colIdx: number): string {
  if (!row || colIdx >= row.length) return '';
  const val = row[colIdx];
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

/**
 * Parses dates from various formats (Excel serial number, Date object, ISO, DD/MM/YYYY, etc.)
 */
export function parseExcelDate(val: any): { formatted: string; isValid: boolean; isDefaulted: boolean; rawDisplay: string } {
  if (val === null || val === undefined || String(val).trim() === '') {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');
    return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: true, rawDisplay: `${d}/${m}/${y}` };
  }

  // Handle JavaScript Date object (preserve exact calendar date without timezone shift)
  if (val instanceof Date && !isNaN(val.getTime())) {
    const dObj = new Date(val.getTime() + 12 * 3600 * 1000);
    const y = dObj.getUTCFullYear();
    const m = String(dObj.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dObj.getUTCDate()).padStart(2, '0');
    return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: false, rawDisplay: `${d}/${m}/${y}` };
  }

  // Handle Excel serial date number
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
    const excelEpoch = new Date(Date.UTC(1900, 0, adjusted));
    if (!isNaN(excelEpoch.getTime())) {
      const y = excelEpoch.getUTCFullYear();
      const m = String(excelEpoch.getUTCMonth() + 1).padStart(2, '0');
      const d = String(excelEpoch.getUTCDate()).padStart(2, '0');
      return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: false, rawDisplay: `${d}/${m}/${y}` };
    }
  }

  const str = String(val).trim();

  // Extract from prefix if present (e.g. "Date: 23-09-2026")
  const prefixMatch = str.match(/(?:date|dated|dt\.?|period|as\s*on|report\s*date)\s*[:=-]?\s*(\d{1,2}[-\/.]\d{1,2}[-\/.]\d{4}|\d{4}[-\/.]\d{1,2}[-\/.]\d{1,2})/i);
  const candidateStr = prefixMatch ? prefixMatch[1] : str;

  // DD-MM-YYYY or DD/MM/YYYY (e.g. 23-09-2026 -> 23/09/2026)
  const dmyMatch = candidateStr.match(/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})\b/);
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

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = candidateStr.match(/\b(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:T.*)?\b/);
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

  // Try standard Date parsing
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const dObj = new Date(parsed.getTime() + 12 * 3600 * 1000);
    const y = dObj.getUTCFullYear();
    const m = String(dObj.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dObj.getUTCDate()).padStart(2, '0');
    return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: false, rawDisplay: `${d}/${m}/${y}` };
  }

  return { formatted: '', isValid: false, isDefaulted: false, rawDisplay: str };
}

/**
 * Checks if a row is clearly a non-transaction row to be ignored:
 * - Blank row
 * - Report title / metadata
 * - Repeated header row
 * - Customer-only visual row
 * - Total row
 */
export function isNonTransactionRow(row: any[]): boolean {
  if (!row || row.length === 0) return true;

  // 1. Check blank row
  const nonEmptyCount = row.filter((c) => c !== null && c !== undefined && String(c).trim() !== '').length;
  if (nonEmptyCount === 0) return true;

  // 2. Combine all cell strings for text-based checks
  const rowText = row.map((c) => String(c ?? '').trim()).filter(Boolean).join(' ').toLowerCase();

  // Report titles and system headers
  if (
    rowText.includes('vivansh processors') ||
    rowText.includes('inward book') ||
    rowText.includes('daily out with lot pending') ||
    rowText.includes('irltdsp2vivro') ||
    rowText.includes('daily out with') ||
    rowText.match(/^page\s*[:\d]/i)
  ) {
    return true;
  }

  // Total rows
  const hasTotalWord = row.some((cell) => {
    if (cell === null || cell === undefined) return false;
    const s = String(cell).trim().toLowerCase();
    return s === 'total' || s.startsWith('total ') || s.endsWith(' total') || s.includes('grand total');
  });
  if (hasTotalWord) {
    const lotCell = getCellString(row, OUTWARD_EXCEL_COL.SALES_LOT_NO).toLowerCase();
    if (!lotCell || lotCell.includes('total')) {
      return true;
    }
  }

  // Repeated header row (e.g. cells containing column names at known positions)
  const lotCellLower = getCellString(row, OUTWARD_EXCEL_COL.SALES_LOT_NO).toLowerCase();
  const gMtsCellLower = getCellString(row, OUTWARD_EXCEL_COL.SALES_GMTS).toLowerCase();
  const fPcsCellLower = getCellString(row, OUTWARD_EXCEL_COL.SALES_FPCS).toLowerCase();
  const partyCellLower = getCellString(row, OUTWARD_EXCEL_COL.INWARD_PARTY_NAME).toLowerCase();
  const billCellLower = getCellString(row, OUTWARD_EXCEL_COL.SALES_BILL_NO).toLowerCase();
  const dateCellLower = getCellString(row, OUTWARD_EXCEL_COL.SALES_DATE).toLowerCase();

  if (
    lotCellLower === 'lot no.' ||
    lotCellLower === 'lot no' ||
    lotCellLower === 'lot number' ||
    lotCellLower === 'lot' ||
    gMtsCellLower === 'gmts' ||
    gMtsCellLower === 'g mts' ||
    fPcsCellLower === 'fpcs' ||
    partyCellLower === 'party name' ||
    partyCellLower === 'party' ||
    partyCellLower === 'customer' ||
    billCellLower === 'bill no.' ||
    billCellLower === 'bill no' ||
    dateCellLower === 'date'
  ) {
    return true;
  }

  // Customer-only visual row: at most 2 cells with content, and Lot No. is blank
  if (nonEmptyCount <= 2 && !getCellString(row, OUTWARD_EXCEL_COL.SALES_LOT_NO)) {
    return true;
  }

  // If both Lot No and Grey Meters and Customer are blank, it cannot be an outward transaction
  const lotRaw = getCellString(row, OUTWARD_EXCEL_COL.SALES_LOT_NO);
  const gMtsRaw = getCellString(row, OUTWARD_EXCEL_COL.SALES_GMTS);
  const fMtsRaw = getCellString(row, OUTWARD_EXCEL_COL.SALES_FMTS);
  const fPcsRaw = getCellString(row, OUTWARD_EXCEL_COL.SALES_FPCS);
  const partyRaw = getCellString(row, OUTWARD_EXCEL_COL.INWARD_PARTY_NAME);

  if (!lotRaw && !gMtsRaw && !fMtsRaw && !fPcsRaw && !partyRaw) {
    return true;
  }

  return false;
}

/**
 * Parses raw 2D array of rows from an Outward Excel Report sheet.
 * Uses exact confirmed physical column positions A–T.
 * Scans every row dynamically without row-number assumptions.
 */
export function parseOutwardExcelReport(matrix: any[][]): OutwardExcelParseResult {
  const resultRows: OutwardExcelParsedRow[] = [];
  let ignoredRowCount = 0;
  const lotOccurrences = new Map<string, number[]>();
  let currentSectionDate: { formatted: string; rawDisplay: string } | null = null;

  for (let rowIndex = 0; rowIndex < matrix.length; rowIndex++) {
    const row = matrix[rowIndex];
    const displayRowIndex = rowIndex + 1;

    if (isNonTransactionRow(row)) {
      ignoredRowCount++;
      // Check if non-transaction row has a date in any cell
      for (const c of row) {
        if (c !== null && c !== undefined && c !== '') {
          const res = parseExcelDate(c);
          if (res.isValid && !res.isDefaulted) {
            currentSectionDate = { formatted: res.formatted, rawDisplay: res.rawDisplay };
            break;
          }
        }
      }
      continue;
    }

    // Extract values according to fixed physical column mapping
    const rawDateVal = row[OUTWARD_EXCEL_COL.SALES_DATE];
    const lotNumber = getCellString(row, OUTWARD_EXCEL_COL.SALES_LOT_NO);
    const billNumber = getCellString(row, OUTWARD_EXCEL_COL.SALES_BILL_NO);
    const salesItemName = getCellString(row, OUTWARD_EXCEL_COL.SALES_ITEM_NAME);
    const inwardItemName = getCellString(row, OUTWARD_EXCEL_COL.INWARD_ITEM_NAME);
    const qualityName = salesItemName || inwardItemName;

    const rawFPcs = getCellString(row, OUTWARD_EXCEL_COL.SALES_FPCS);
    const rawGMts = getCellString(row, OUTWARD_EXCEL_COL.SALES_GMTS);
    const rawFMts = getCellString(row, OUTWARD_EXCEL_COL.SALES_FMTS);
    const rawSMts = getCellString(row, OUTWARD_EXCEL_COL.SALES_SMTS);

    const partyName = getCellString(row, OUTWARD_EXCEL_COL.INWARD_PARTY_NAME);
    const rawInwardDate = row[OUTWARD_EXCEL_COL.INWARD_DATE];
    const rawInwardGPcs = getCellString(row, OUTWARD_EXCEL_COL.INWARD_GPCS);
    const rawInwardGMts = getCellString(row, OUTWARD_EXCEL_COL.INWARD_GMTS);

    const rawBalGMts = getCellString(row, OUTWARD_EXCEL_COL.BALANCE_BAL_GMTS);

    const errors: string[] = [];
    const warnings: string[] = [];

    // 1. Date Validation
    let dateRes = parseExcelDate(rawDateVal);
    if (!dateRes.isValid || dateRes.isDefaulted) {
      if (currentSectionDate) {
        dateRes = {
          formatted: currentSectionDate.formatted,
          isValid: true,
          isDefaulted: false,
          rawDisplay: currentSectionDate.rawDisplay,
        };
      }
    } else {
      currentSectionDate = { formatted: dateRes.formatted, rawDisplay: dateRes.rawDisplay };
    }

    if (!dateRes.isValid) {
      errors.push(`Invalid Outward Date "${dateRes.rawDisplay}". Please use DD/MM/YYYY or YYYY-MM-DD.`);
    }

    // 2. Lot Number Validation (Numeric, alphanumeric, or text allowed!)
    if (!lotNumber) {
      errors.push('Lot No. is required in Column B.');
    }

    // 3. Customer / Party Name Validation (Compulsory, never inherited)
    if (!partyName) {
      errors.push('Customer / Party Name is required in Column J.');
    }

    // 4. Quality / Item Name Validation (Compulsory)
    if (!qualityName) {
      errors.push('Quality / Item Name is required in Column D or K.');
    }

    // 5. Outward Takas / Finished PCS (SALES.fPcs, Column E)
    let outwardTakas = 0;
    if (rawFPcs !== '') {
      const parsedTakas = Number(rawFPcs);
      if (isNaN(parsedTakas) || parsedTakas < 0 || !Number.isInteger(parsedTakas)) {
        errors.push(`Finished PCS (fPcs) must be a non-negative integer (got "${rawFPcs}").`);
      } else {
        outwardTakas = parsedTakas;
      }
    }

    // 6. Outward Grey Meters (SALES.gMts, Column F - Authoritative)
    let outwardMeters = '';
    if (rawGMts === '') {
      errors.push('Outward Grey Meters (SALES gMts) is required in Column F.');
    } else {
      const parsedGMts = parseFloat(rawGMts);
      if (isNaN(parsedGMts) || parsedGMts <= 0) {
        errors.push(`Outward Grey Meters (gMts) must be a positive number (got "${rawGMts}").`);
      } else {
        outwardMeters = parsedGMts.toFixed(3);
      }
    }

    // 7. Finished Meters (SALES.fMts, Column G - Independent)
    let fMeters: string | undefined = undefined;
    if (rawFMts !== '') {
      const parsedFMts = parseFloat(rawFMts);
      if (!isNaN(parsedFMts)) {
        fMeters = parsedFMts.toFixed(3);
      }
    }

    // 8. Sorted Meters (SALES.sMts, Column H - Independent)
    let sMeters: string | undefined = undefined;
    if (rawSMts !== '') {
      const parsedSMts = parseFloat(rawSMts);
      if (!isNaN(parsedSMts)) {
        sMeters = parsedSMts.toFixed(3);
      }
    }

    // 9. Inward Reference Fields (Columns I, L, N)
    const inwardDateRes = rawInwardDate ? parseExcelDate(rawInwardDate) : undefined;
    const inwardTakas = rawInwardGPcs !== '' && !isNaN(Number(rawInwardGPcs)) ? Number(rawInwardGPcs) : undefined;
    const inwardMeters = rawInwardGMts !== '' && !isNaN(parseFloat(rawInwardGMts)) ? parseFloat(rawInwardGMts).toFixed(3) : undefined;

    // 10. Balance Meters (Column T - Bal gMts)
    let balanceMeters: string | undefined = undefined;
    if (rawBalGMts !== '') {
      const parsedBal = parseFloat(rawBalGMts);
      if (!isNaN(parsedBal)) {
        balanceMeters = parsedBal.toFixed(3);
      } else {
        balanceMeters = rawBalGMts;
      }
    }

    // Track multiple occurrences of the same lot number within the file
    if (lotNumber) {
      const key = lotNumber.toLowerCase();
      const existing = lotOccurrences.get(key) || [];
      existing.push(displayRowIndex);
      lotOccurrences.set(key, existing);
    }

    resultRows.push({
      rowIndex: displayRowIndex,
      rawRow: row,
      rawDate: dateRes.rawDisplay,
      outwardDate: dateRes.formatted,
      isDateDefaulted: dateRes.isDefaulted,
      lotNumber,
      billNumber: billNumber || undefined,
      qualityName,
      outwardTakas,
      outwardMeters,
      fMeters,
      sMeters,
      partyName,
      inwardDate: inwardDateRes?.isValid ? inwardDateRes.formatted : undefined,
      inwardTakas,
      inwardMeters,
      balanceMeters,
      status: errors.length > 0 ? 'ERROR' : 'VALID',
      errors,
      warnings,
    });
  }

  // Add informational warnings for lots appearing multiple times in the file
  resultRows.forEach((r) => {
    if (r.lotNumber) {
      const rowsForLot = lotOccurrences.get(r.lotNumber.toLowerCase()) || [];
      if (rowsForLot.length > 1) {
        r.warnings.push(
          `Lot "${r.lotNumber}" appears ${rowsForLot.length} times in this file (Rows: ${rowsForLot.join(', ')}). Multiple outward events for the same lot will be processed sequentially.`
        );
        if (r.status !== 'ERROR') {
          r.status = 'WARNING';
        }
      }
    }
  });

  return {
    rows: resultRows,
    totalScannedRows: matrix.length,
    ignoredRowCount,
  };
}
