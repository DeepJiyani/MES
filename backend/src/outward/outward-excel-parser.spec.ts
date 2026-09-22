import {
  parseOutwardExcelReport,
  isNonTransactionRow,
  OUTWARD_EXCEL_COL,
} from './outward-excel-parser';

describe('OutwardExcelParser', () => {
  const createEmptyRow = (): any[] => new Array(25).fill('');

  const createTransactionRow = (options: {
    outwardDate?: string;
    lotNumber?: string | number;
    billNumber?: string;
    qualityName?: string;
    fPcs?: number | string;
    gMts?: number | string;
    fMts?: number | string;
    sMts?: number | string;
    partyName?: string;
    balGMts?: number | string;
  }): any[] => {
    const row = createEmptyRow();
    row[OUTWARD_EXCEL_COL.SALES_DATE] = options.outwardDate ?? '2026-08-20';
    row[OUTWARD_EXCEL_COL.SALES_LOT_NO] = options.lotNumber ?? 'LOT-101';
    row[OUTWARD_EXCEL_COL.SALES_BILL_NO] = options.billNumber ?? 'BILL-555';
    row[OUTWARD_EXCEL_COL.SALES_ITEM_NAME] = options.qualityName ?? 'Cotton Cambric';
    row[OUTWARD_EXCEL_COL.SALES_FPCS] = options.fPcs ?? 10;
    row[OUTWARD_EXCEL_COL.SALES_GMTS] = options.gMts ?? '500.000';
    row[OUTWARD_EXCEL_COL.SALES_FMTS] = options.fMts ?? '430.000';
    row[OUTWARD_EXCEL_COL.SALES_SMTS] = options.sMts ?? '20.000';
    row[OUTWARD_EXCEL_COL.INWARD_PARTY_NAME] = options.partyName ?? 'ABC Textiles';
    row[OUTWARD_EXCEL_COL.BALANCE_BAL_GMTS] = options.balGMts ?? '150.000';

    // Inward dummy references
    row[OUTWARD_EXCEL_COL.INWARD_DATE] = '2026-08-01';
    row[OUTWARD_EXCEL_COL.INWARD_GPCS] = 10;
    row[OUTWARD_EXCEL_COL.INWARD_GMTS] = '650.000';

    // Ignored columns populated with dummy noise to verify they are ignored
    row[12] = 'IGNORED_COL_M';
    row[14] = 'IGNORED_COL_O';
    row[15] = 'IGNORED_COL_P';
    row[16] = 'IGNORED_COL_Q';
    row[17] = 'IGNORED_COL_R';
    row[18] = 'IGNORED_COL_S';

    return row;
  };

  describe('Fixed Column Mapping A–T', () => {
    it('should map physical columns A to T accurately', () => {
      expect(OUTWARD_EXCEL_COL.SALES_DATE).toBe(0);       // Column A
      expect(OUTWARD_EXCEL_COL.SALES_LOT_NO).toBe(1);     // Column B
      expect(OUTWARD_EXCEL_COL.SALES_BILL_NO).toBe(2);    // Column C
      expect(OUTWARD_EXCEL_COL.SALES_ITEM_NAME).toBe(3);  // Column D
      expect(OUTWARD_EXCEL_COL.SALES_FPCS).toBe(4);       // Column E
      expect(OUTWARD_EXCEL_COL.SALES_GMTS).toBe(5);       // Column F
      expect(OUTWARD_EXCEL_COL.SALES_FMTS).toBe(6);       // Column G
      expect(OUTWARD_EXCEL_COL.SALES_SMTS).toBe(7);       // Column H
      expect(OUTWARD_EXCEL_COL.INWARD_DATE).toBe(8);      // Column I
      expect(OUTWARD_EXCEL_COL.INWARD_PARTY_NAME).toBe(9);// Column J
      expect(OUTWARD_EXCEL_COL.INWARD_ITEM_NAME).toBe(10);// Column K
      expect(OUTWARD_EXCEL_COL.INWARD_GPCS).toBe(11);     // Column L
      expect(OUTWARD_EXCEL_COL.INWARD_GMTS).toBe(13);     // Column N
      expect(OUTWARD_EXCEL_COL.BALANCE_BAL_GMTS).toBe(19);// Column T
    });

    it('should correctly extract transaction values according to fixed physical columns', () => {
      const row = createTransactionRow({
        outwardDate: '2026-09-01',
        lotNumber: 'LOT-XYZ',
        billNumber: 'BILL-999',
        qualityName: 'Rayon 14kg',
        fPcs: 12,
        gMts: '750.500',
        fMts: '700.000',
        sMts: '30.250',
        partyName: 'XYZ Garments',
        balGMts: '120.000',
      });

      const res = parseOutwardExcelReport([row]);

      expect(res.rows.length).toBe(1);
      const extracted = res.rows[0];
      expect(extracted.status).toBe('VALID');
      expect(extracted.lotNumber).toBe('LOT-XYZ');
      expect(extracted.billNumber).toBe('BILL-999');
      expect(extracted.qualityName).toBe('Rayon 14kg');
      expect(extracted.outwardTakas).toBe(12);
      expect(extracted.outwardMeters).toBe('750.500'); // SALES.gMts
      expect(extracted.fMeters).toBe('700.000');       // SALES.fMts
      expect(extracted.sMeters).toBe('30.250');        // SALES.sMts
      expect(extracted.partyName).toBe('XYZ Garments');
      expect(extracted.balanceMeters).toBe('120.000');
    });
  });

  describe('Non-transaction Rows (Ignoring Noise, Headers, Totals)', () => {
    it('should ignore blank rows', () => {
      const blankRow1 = createEmptyRow();
      const blankRow2 = ['', '   ', null, undefined];
      const validRow = createTransactionRow({ lotNumber: 'LOT-01' });

      const res = parseOutwardExcelReport([blankRow1, validRow, blankRow2]);
      expect(res.rows.length).toBe(1);
      expect(res.ignoredRowCount).toBe(2);
      expect(res.rows[0].lotNumber).toBe('LOT-01');
    });

    it('should ignore report titles and system metadata', () => {
      const titleRow1 = createEmptyRow();
      titleRow1[0] = 'VIVANSH PROCESSORS';

      const titleRow2 = createEmptyRow();
      titleRow2[0] = 'DAILY OUT WITH LOT PENDING REPORT BHAVESHBHAI';

      const systemRow = createEmptyRow();
      systemRow[0] = 'IRLTDSP2VIVRO';

      const pageRow = createEmptyRow();
      pageRow[0] = 'PAGE : 1 OF 5';

      const validRow = createTransactionRow({ lotNumber: 'LOT-REAL' });

      const res = parseOutwardExcelReport([titleRow1, titleRow2, systemRow, pageRow, validRow]);
      expect(res.rows.length).toBe(1);
      expect(res.ignoredRowCount).toBe(4);
      expect(res.rows[0].lotNumber).toBe('LOT-REAL');
    });

    it('should ignore repeated column headers anywhere in the sheet without remapping columns', () => {
      const headerRow = createEmptyRow();
      headerRow[OUTWARD_EXCEL_COL.SALES_DATE] = 'Date';
      headerRow[OUTWARD_EXCEL_COL.SALES_LOT_NO] = 'Lot no.';
      headerRow[OUTWARD_EXCEL_COL.SALES_BILL_NO] = 'Bill no.';
      headerRow[OUTWARD_EXCEL_COL.SALES_ITEM_NAME] = 'Item name';
      headerRow[OUTWARD_EXCEL_COL.SALES_FPCS] = 'fPcs';
      headerRow[OUTWARD_EXCEL_COL.SALES_GMTS] = 'gMts';
      headerRow[OUTWARD_EXCEL_COL.INWARD_PARTY_NAME] = 'Party name';

      const validRow1 = createTransactionRow({ lotNumber: 'LOT-PAGE1' });
      const validRow2 = createTransactionRow({ lotNumber: 'LOT-PAGE2' });

      // Headers appear at row 0 and repeated at row 2 in the middle
      const res = parseOutwardExcelReport([headerRow, validRow1, headerRow, validRow2]);
      expect(res.rows.length).toBe(2);
      expect(res.ignoredRowCount).toBe(2);
      expect(res.rows[0].lotNumber).toBe('LOT-PAGE1');
      expect(res.rows[1].lotNumber).toBe('LOT-PAGE2');
    });

    it('should ignore customer-only visual header rows and never carry customer state', () => {
      const customerVisualRow = createEmptyRow();
      customerVisualRow[0] = 'ABC TEXTILES PVT LTD'; // Customer only in 1 cell, no lot number

      const validRowWithCustomer = createTransactionRow({
        lotNumber: 'LOT-CUST',
        partyName: 'Real Customer Inc',
      });

      const res = parseOutwardExcelReport([customerVisualRow, validRowWithCustomer]);
      expect(res.rows.length).toBe(1);
      expect(res.ignoredRowCount).toBe(1);
      expect(res.rows[0].lotNumber).toBe('LOT-CUST');
      expect(res.rows[0].partyName).toBe('Real Customer Inc'); // Customer came from Column J, NOT from visual header!
    });

    it('should ignore Total rows', () => {
      const totalRow = createEmptyRow();
      totalRow[0] = 'Total';
      totalRow[OUTWARD_EXCEL_COL.SALES_GMTS] = '15000.000';

      const grandTotalRow = createEmptyRow();
      grandTotalRow[3] = 'Grand Total';
      grandTotalRow[OUTWARD_EXCEL_COL.SALES_GMTS] = '50000.000';

      const validRow = createTransactionRow({ lotNumber: 'LOT-100' });

      const res = parseOutwardExcelReport([validRow, totalRow, grandTotalRow]);
      expect(res.rows.length).toBe(1);
      expect(res.ignoredRowCount).toBe(2);
      expect(res.rows[0].lotNumber).toBe('LOT-100');
    });
  });

  describe('Numeric Lot Numbers', () => {
    it('should accept numeric lot numbers (100, 200, 00100, LOT-123)', () => {
      const row1 = createTransactionRow({ lotNumber: 100 });
      const row2 = createTransactionRow({ lotNumber: 200 });
      const row3 = createTransactionRow({ lotNumber: '00100' });
      const row4 = createTransactionRow({ lotNumber: 'LOT-123' });

      const res = parseOutwardExcelReport([row1, row2, row3, row4]);
      expect(res.rows.length).toBe(4);
      expect(res.rows[0].lotNumber).toBe('100');
      expect(res.rows[1].lotNumber).toBe('200');
      expect(res.rows[2].lotNumber).toBe('00100');
      expect(res.rows[3].lotNumber).toBe('LOT-123');
      expect(res.rows.every((r) => r.status === 'VALID')).toBe(true);
    });
  });

  describe('Transaction Validation and Required Identifiers', () => {
    it('should mark row as ERROR when Customer (Column J) is missing', () => {
      const row = createTransactionRow({ lotNumber: 'LOT-NOCUST', partyName: '' });
      const res = parseOutwardExcelReport([row]);

      expect(res.rows.length).toBe(1);
      expect(res.rows[0].status).toBe('ERROR');
      expect(res.rows[0].errors).toContain('Customer / Party Name is required in Column J.');
    });

    it('should mark row as ERROR when Quality (Column D/K) is missing', () => {
      const row = createTransactionRow({ lotNumber: 'LOT-NOQUAL', qualityName: '' });
      row[OUTWARD_EXCEL_COL.SALES_ITEM_NAME] = '';
      row[OUTWARD_EXCEL_COL.INWARD_ITEM_NAME] = '';

      const res = parseOutwardExcelReport([row]);
      expect(res.rows.length).toBe(1);
      expect(res.rows[0].status).toBe('ERROR');
      expect(res.rows[0].errors).toContain('Quality / Item Name is required in Column D or K.');
    });

    it('should mark row as ERROR when Outward Grey Meters (Column F) is missing or non-positive', () => {
      const rowEmpty = createTransactionRow({ lotNumber: 'LOT-MTR1', gMts: '' });
      const rowNegative = createTransactionRow({ lotNumber: 'LOT-MTR2', gMts: '-50' });

      const res = parseOutwardExcelReport([rowEmpty, rowNegative]);
      expect(res.rows.length).toBe(2);
      expect(res.rows[0].status).toBe('ERROR');
      expect(res.rows[0].errors).toContain('Outward Grey Meters (SALES gMts) is required in Column F.');
      expect(res.rows[1].status).toBe('ERROR');
      expect(res.rows[1].errors[0]).toContain('must be a positive number');
    });
  });

  describe('Meter Independence (gMts, fMts, sMts)', () => {
    it('should preserve gMts, fMts, sMts independently without enforcing gMts = fMts + sMts', () => {
      // gMts = 500, fMts = 430, sMts = 20 (430 + 20 = 450 != 500)
      const row = createTransactionRow({
        gMts: '500.000',
        fMts: '430.000',
        sMts: '20.000',
      });

      const res = parseOutwardExcelReport([row]);
      expect(res.rows[0].status).toBe('VALID');
      expect(res.rows[0].outwardMeters).toBe('500.000');
      expect(res.rows[0].fMeters).toBe('430.000');
      expect(res.rows[0].sMeters).toBe('20.000');
    });
  });

  describe('Takas Splitting and Omitted Takas', () => {
    it('should allow outward takas exceeding inward takas (15 outward vs 10 inward)', () => {
      const row = createTransactionRow({
        fPcs: 15, // Outward takas
      });
      row[OUTWARD_EXCEL_COL.INWARD_GPCS] = 10; // Inward takas

      const res = parseOutwardExcelReport([row]);
      expect(res.rows[0].status).toBe('VALID');
      expect(res.rows[0].outwardTakas).toBe(15);
    });

    it('should default outward takas to 0 when omitted, without inferring inward takas', () => {
      const row = createTransactionRow({ fPcs: '' });
      row[OUTWARD_EXCEL_COL.INWARD_GPCS] = 20;

      const res = parseOutwardExcelReport([row]);
      expect(res.rows[0].status).toBe('VALID');
      expect(res.rows[0].outwardTakas).toBe(0); // Not inferred from inward takas (20)!
    });
  });

  describe('Balance Meters (Bal gMts)', () => {
    it('should extract Bal gMts from Column T for status authority', () => {
      const row1 = createTransactionRow({ balGMts: '500.000' });
      const row2 = createTransactionRow({ balGMts: '0.000' });
      const row3 = createTransactionRow({ balGMts: '' });

      const res = parseOutwardExcelReport([row1, row2, row3]);
      expect(res.rows[0].balanceMeters).toBe('500.000');
      expect(res.rows[1].balanceMeters).toBe('0.000');
      expect(res.rows[2].balanceMeters).toBeUndefined();
    });
  });

  describe('Bill Number Preservation', () => {
    it('should extract SALES Bill no. from Column C', () => {
      const row = createTransactionRow({ billNumber: 'SALES-INV-2026-008' });
      const res = parseOutwardExcelReport([row]);

      expect(res.rows[0].billNumber).toBe('SALES-INV-2026-008');
    });
  });
});
