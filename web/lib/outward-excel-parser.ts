/* eslint-disable @typescript-eslint/no-explicit-any */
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
    return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: true, rawDisplay: '' };
  }

  // Handle JavaScript Date object
  if (val instanceof Date && !isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: false, rawDisplay: val.toLocaleDateString() };
  }

  // Handle Excel serial date number
  if (typeof val === 'number') {
    // Excel base date offset
    const excelEpoch = new Date(Math.round((val - 25569) * 86400 * 1000));
    if (!isNaN(excelEpoch.getTime())) {
      const y = excelEpoch.getFullYear();
      const m = String(excelEpoch.getMonth() + 1).padStart(2, '0');
      const d = String(excelEpoch.getDate()).padStart(2, '0');
      return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: false, rawDisplay: String(val) };
    }
  }

  const str = String(val).trim();

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = str.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:T.*)?$/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const formatted = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      return { formatted, isValid: true, isDefaulted: false, rawDisplay: str };
    }
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const m = parseInt(dmyMatch[2], 10);
    const y = parseInt(dmyMatch[3], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const formatted = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      return { formatted, isValid: true, isDefaulted: false, rawDisplay: str };
    }
  }

  // Try standard Date parsing
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return { formatted: `${y}-${m}-${d}`, isValid: true, isDefaulted: false, rawDisplay: str };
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

  for (let rowIndex = 0; rowIndex < matrix.length; rowIndex++) {
    const row = matrix[rowIndex];
    const displayRowIndex = rowIndex + 1;

    if (isNonTransactionRow(row)) {
      ignoredRowCount++;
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
    const dateRes = parseExcelDate(rawDateVal);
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
