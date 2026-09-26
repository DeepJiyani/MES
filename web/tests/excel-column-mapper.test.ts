import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  autoMatchColumns,
  validateColumnMapping,
  applyColumnMapping,
  normalizeHeader,
  detectHeaderRow,
  parseDynamicInwardSheet,
  isTotalRow,
  isFooterOrSystemRow,
  isReportTitleOrMetadataRow,
  isBlankRow,
  extractReportDate,
  INWARD_IMPORT_FIELDS,
  OUTWARD_IMPORT_FIELDS,
  type ImportFieldDefinition,
} from '../lib/excel-column-mapper.ts';
import { parseExcelDate } from '../lib/outward-excel-parser.ts';

describe('Excel Column Mapper Engine', () => {
  const sampleFields: ImportFieldDefinition[] = [
    {
      key: 'Customer',
      label: 'Customer',
      required: true,
      aliases: ['Customer Name', 'Party Name', 'Party', 'Client', 'Buyer'],
    },
    {
      key: 'Quality',
      label: 'Quality',
      required: true,
      aliases: ['Fabric Quality', 'Quality Name', 'Sort'],
    },
    {
      key: 'Received Takas',
      label: 'Received Takas',
      required: true,
      aliases: ['Takas', 'Rolls', 'No of Rolls', 'Pcs'],
    },
    {
      key: 'Received Meters',
      label: 'Received Meters',
      required: true,
      aliases: ['Meters', 'Total Meters', 'Mtrs', 'Length', 'Qty'],
    },
    {
      key: 'Challan Number',
      label: 'Challan Number',
      required: false,
      aliases: ['Challan No', 'Challan', 'P.C.No.', 'P.C. No.', 'PC No', 'DC No'],
    },
    {
      key: 'Description',
      label: 'Description',
      required: false,
      aliases: ['Remarks', 'Notes', 'Comment'],
    },
  ];

  it('1. Exact match: matches exact system field names', () => {
    const headers = ['Customer', 'Quality', 'Description'];
    const result = autoMatchColumns(headers, sampleFields);

    assert.equal(result.mapping['Customer'], 'Customer');
    assert.equal(result.confidence['Customer'], 'EXACT');

    assert.equal(result.mapping['Quality'], 'Quality');
    assert.equal(result.confidence['Quality'], 'EXACT');

    assert.equal(result.mapping['Description'], 'Description');
    assert.equal(result.confidence['Description'], 'EXACT');
  });

  it('2. Normalized match: matches case variations and punctuation', () => {
    const headers = ['CUSTOMER', 'received_meters', 'received-takas', 'challan number'];
    const result = autoMatchColumns(headers, sampleFields);

    assert.equal(result.mapping['CUSTOMER'], 'Customer');
    assert.equal(result.mapping['received_meters'], 'Received Meters');
    assert.equal(result.mapping['received-takas'], 'Received Takas');
    assert.equal(result.mapping['challan number'], 'Challan Number');
  });

  it('3. Alias matching: P.C.No. -> Challan Number, Party Name -> Customer, Mtrs -> Received Meters', () => {
    const headers = ['P.C.No.', 'Party Name', 'Mtrs', 'Rolls', 'Notes'];
    const result = autoMatchColumns(headers, sampleFields);

    assert.equal(result.mapping['P.C.No.'], 'Challan Number');
    assert.equal(result.confidence['P.C.No.'], 'ALIAS');

    assert.equal(result.mapping['Party Name'], 'Customer');
    assert.equal(result.confidence['Party Name'], 'ALIAS');

    assert.equal(result.mapping['Mtrs'], 'Received Meters');
    assert.equal(result.confidence['Mtrs'], 'ALIAS');

    assert.equal(result.mapping['Rolls'], 'Received Takas');
    assert.equal(result.mapping['Notes'], 'Description');
  });

  it('4. Unmatched columns: unrecognized or ambiguous columns remain unmapped', () => {
    const headers = ['P.C.No.', 'Random_Column_123', 'XYZ Unknown', 'Extra Data'];
    const result = autoMatchColumns(headers, sampleFields);

    assert.equal(result.mapping['P.C.No.'], 'Challan Number');
    assert.equal(result.mapping['Random_Column_123'], null);
    assert.equal(result.confidence['Random_Column_123'], 'NONE');

    assert.equal(result.mapping['XYZ Unknown'], null);
    assert.equal(result.mapping['Extra Data'], null);
  });

  it('5. Conservative matching: does not blindly guess uncertain mappings', () => {
    // A column named "Custom" or "No" should not be blindly mapped to "Customer" or "Challan Number"
    const headers = ['Custom Setting', 'Serial No', 'Item Price'];
    const result = autoMatchColumns(headers, sampleFields);

    assert.equal(result.mapping['Custom Setting'], null);
    assert.equal(result.mapping['Serial No'], null);
    assert.equal(result.mapping['Item Price'], null);
  });

  it('6. One-to-one constraint: prevents same system field from auto-matching multiple Excel columns', () => {
    // Both "Customer" and "Party Name" refer to Customer field; best match wins, second remains unmapped
    const headers = ['Customer', 'Party Name'];
    const result = autoMatchColumns(headers, sampleFields);

    assert.equal(result.mapping['Customer'], 'Customer');
    assert.equal(result.mapping['Party Name'], null);
  });

  it('7. Validation: detects missing required fields', () => {
    // Only Challan Number and Customer mapped; Quality, Received Takas, Received Meters missing
    const mapping: Record<string, string | null> = {
      'P.C.No.': 'Challan Number',
      'Party Name': 'Customer',
      'Unknown': null,
    };

    const validation = validateColumnMapping(mapping, sampleFields);
    assert.equal(validation.isValid, false);
    assert.equal(validation.missingRequiredFields.length, 3);
    const missingKeys = validation.missingRequiredFields.map((f) => f.key);
    assert.ok(missingKeys.includes('Quality'));
    assert.ok(missingKeys.includes('Received Takas'));
    assert.ok(missingKeys.includes('Received Meters'));
  });

  it('8. Validation: detects duplicate system field mappings', () => {
    const mapping: Record<string, string | null> = {
      'Col 1': 'Customer',
      'Col 2': 'Customer', // Duplicate!
      'Quality Col': 'Quality',
      'Takas Col': 'Received Takas',
      'Meters Col': 'Received Meters',
    };

    const validation = validateColumnMapping(mapping, sampleFields);
    assert.equal(validation.isValid, false);
    assert.equal(validation.duplicateMappedFields.length, 1);
    assert.equal(validation.duplicateMappedFields[0].fieldKey, 'Customer');
    assert.deepEqual(validation.duplicateMappedFields[0].excelCols, ['Col 1', 'Col 2']);
  });

  it('9. Validation: passes when all required fields mapped and no duplicates', () => {
    const mapping: Record<string, string | null> = {
      'Party Name': 'Customer',
      'Sort Name': 'Quality',
      'Rolls': 'Received Takas',
      'Mtrs': 'Received Meters',
      'Ignored Col': null,
    };

    const validation = validateColumnMapping(mapping, sampleFields);
    assert.equal(validation.isValid, true);
    assert.equal(validation.missingRequiredFields.length, 0);
    assert.equal(validation.duplicateMappedFields.length, 0);
    assert.equal(validation.errors.length, 0);
  });

  it('10. User override: user changes suggested mapping and mapping is honored', () => {
    // System auto-matched Party Name -> Customer
    const headers = ['Party Name', 'Quality'];
    const autoResult = autoMatchColumns(headers, sampleFields);
    assert.equal(autoResult.mapping['Party Name'], 'Customer');

    // User overrides Party Name to null and manually maps "Account Name" to Customer
    const userMapping = {
      ...autoResult.mapping,
      'Party Name': null,
      'Account Name': 'Customer',
    };

    assert.equal(userMapping['Party Name'], null);
    assert.equal(userMapping['Account Name'], 'Customer');
  });

  it('11. Data normalization: converts raw rows using confirmed mapping', () => {
    const rawRows = [
      {
        'P.C.No.': 'CH-9021',
        'Party Name': 'Shree Textiles',
        'Sort': 'Poly Twill 60',
        'Rolls': 15,
        'Mtrs': 1450.5,
        'Extra Unrelated Col': 'XYZ',
      },
    ];

    const confirmedMapping: Record<string, string | null> = {
      'P.C.No.': 'Challan Number',
      'Party Name': 'Customer',
      'Sort': 'Quality',
      'Rolls': 'Received Takas',
      'Mtrs': 'Received Meters',
      'Extra Unrelated Col': null,
    };

    const normalized = applyColumnMapping(rawRows, confirmedMapping, sampleFields);

    assert.equal(normalized.length, 1);
    const row = normalized[0];

    // Canonical fields are populated
    assert.equal(row['Customer'], 'Shree Textiles');
    assert.equal(row['Quality'], 'Poly Twill 60');
    assert.equal(row['Received Takas'], 15);
    assert.equal(row['Received Meters'], 1450.5);
    assert.equal(row['Challan Number'], 'CH-9021');

    // Original properties also preserved
    assert.equal(row['Party Name'], 'Shree Textiles');
    assert.equal(row['Extra Unrelated Col'], 'XYZ');
  });

  it('12. Inward and Outward predefined schemas are valid and consistent', () => {
    assert.ok(INWARD_IMPORT_FIELDS.length >= 10);
    assert.ok(OUTWARD_IMPORT_FIELDS.length >= 5);

    // Inward Challan Number has P.C.No. alias
    const inwardChallan = INWARD_IMPORT_FIELDS.find((f) => f.key === 'Challan Number');
    assert.ok(inwardChallan);
    assert.ok(inwardChallan?.aliases?.includes('P.C.No.'));

    // Outward Lot Number is required
    const outwardLot = OUTWARD_IMPORT_FIELDS.find((f) => f.key === 'Lot Number');
    assert.ok(outwardLot?.required);
  });

  it('13. Challan No. DC/039 persists through transformation, preview model and API payload', () => {
    // 1. Raw Excel row with Challan No. containing DC/039
    const rawExcelRow = {
      'Challan No.': 'DC/039',
      'Customer': 'Test Customer',
      'Quality': 'Cotton 40s',
      'Received Takas': 10,
      'Received Meters': 1000,
    };

    // User / Auto-match mapping
    const confirmedMapping: Record<string, string | null> = {
      'Challan No.': 'Challan Number',
      'Customer': 'Customer',
      'Quality': 'Quality',
      'Received Takas': 'Received Takas',
      'Received Meters': 'Received Meters',
    };

    // 2. Row transformation
    const normalizedRows = applyColumnMapping([rawExcelRow], confirmedMapping, INWARD_IMPORT_FIELDS);
    assert.equal(normalizedRows.length, 1);
    const normalizedRow = normalizedRows[0];
    assert.equal(normalizedRow['Challan Number'], 'DC/039');
    assert.equal(normalizedRow['challan_number'], 'DC/039');

    // 3. Preview model extraction (exact logic used in validateAndMapRows)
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

    const rawChallan = String(findColumnValue(normalizedRow, ['Challan Number', 'challan_number', 'Challan No.', 'Challan No', 'Challan', 'Challan #', 'Delivery Challan', 'DC No', 'DC Number', 'P.C.No.', 'P.C. No.']) || '').trim();
    assert.equal(rawChallan, 'DC/039');

    const previewRow = {
      challanNumber: rawChallan || undefined,
      customerId: 'cust-uuid',
      qualityId: 'qual-uuid',
      totalReceivedMeters: 1000,
    };
    assert.equal(previewRow.challanNumber, 'DC/039');

    // 4. API payload generation (exact logic used in handleImport)
    const apiPayload = {
      lots: [
        {
          customer_id: previewRow.customerId,
          quality_id: previewRow.qualityId,
          challan_number: previewRow.challanNumber || undefined,
          total_received_meters: previewRow.totalReceivedMeters,
        },
      ],
    };
    assert.equal(apiPayload.lots[0].challan_number, 'DC/039');
  });

  it('14. Dynamic Header Detection: detects header on row 5 and ignores pre-header title/metadata rows', () => {
    // Rows 1-4: Report title, date range, blank row
    // Row 5: Column headers
    // Rows 6-7: Data
    const sheetData = [
      ['SHREE GANESH FABRICS PVT LTD'],
      ['DAILY INWARD REGISTER - GREY RECEIPT'],
      ['Date Range: 01-09-2026 to 15-09-2026'],
      ['', '', '', '', '', '', ''],
      ['Date', 'LotNo.', 'P.C.No.', 'Name', 'Item Name', 'Pcs', 'G.Mts'],
      ['01/09/2026', 'LOT-101', 'PC-001', 'Shree Ram Fabrics', 'Cotton Twill 40s', 10, 1050.25],
      ['02/09/2026', 'LOT-102', 'PC-002', 'Shree Ram Fabrics', 'Cotton Twill 40s', 12, 1260.5],
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
    const result = parseDynamicInwardSheet(worksheet);

    // 1. Verify header on row 5 (1-based) is detected
    assert.deepEqual(result.detectedHeaderRows, [5]);
    assert.deepEqual(result.headers, ['Date', 'LotNo.', 'P.C.No.', 'Name', 'Item Name', 'Pcs', 'G.Mts']);

    // 2. Pre-header title and date-range rows are ignored
    assert.equal(result.rows.length, 2);

    // 3. Data is correctly parsed
    const r1 = result.rows[0];
    assert.equal(r1['Lot Number'], 'LOT-101');
    assert.equal(r1['Challan Number'], 'PC-001');
    assert.equal(r1['Customer'], 'Shree Ram Fabrics');
    assert.equal(r1['Quality'], 'Cotton Twill 40s');
    assert.equal(r1['Received Takas'], 10);
    assert.equal(r1['Received Meters'], 1050.25);
    assert.equal(r1['Lot Import Date'], '01/09/2026');
  });

  it('15. Dynamic Header Detection: detects repeated header on a later arbitrary row and imports data before/after correctly', () => {
    // Rows 1-4: Report title / metadata
    // Row 5: Header row
    // Rows 6-7: Data before repeated header (block 1)
    // Rows 8-11: Repeated report title, metadata, blank rows
    // Row 12: Repeated header row
    // Rows 13-14: Data after repeated header (block 2)
    // Row 15: Total row
    // Row 16: System footer row
    const sheetData = [
      ['SHREE GANESH FABRICS PVT LTD'],
      ['DAILY INWARD REGISTER'],
      ['Period: 01/09/2026 to 15/09/2026'],
      [''],
      ['Date', 'LotNo.', 'P.C.No.', 'Name', 'Item Name', 'Pcs', 'G.Mts'],
      ['01/09/2026', 'LOT-101', 'PC-001', 'Shree Ram Fabrics', 'Poly Twill 60', 10, 1000.5],
      ['02/09/2026', 'LOT-102', 'PC-002', 'Shree Ram Fabrics', 'Poly Twill 60', 12, 1200.0],
      ['SHREE GANESH FABRICS PVT LTD'],
      ['Page 2 of 5'],
      ['Period: 01/09/2026 to 15/09/2026'],
      [''],
      ['Date', 'LotNo.', 'P.C.No.', 'Name', 'Item Name', 'Pcs', 'G.Mts'],
      ['03/09/2026', 'LOT-103', 'PC-003', 'Shree Ram Fabrics', 'Poly Twill 60', 15, 1500.0],
      ['04/09/2026', 'LOT-104', 'PC-004', 'Shree Ram Fabrics', 'Poly Twill 60', 20, 2000.0],
      ['Total:', '', '', '', '', 57, 5700.5],
      ['Printed on: 24/09/2026 12:00:00 by Admin'],
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
    const result = parseDynamicInwardSheet(worksheet);

    // 1. Both header rows are detected (row 5 and arbitrary row 12)
    assert.deepEqual(result.detectedHeaderRows, [5, 12]);

    // 2. Data before (2 rows) and after (2 rows) repeated headers are all imported: total 4 rows
    assert.equal(result.rows.length, 4);

    // Verify data before repeated header
    assert.equal(result.rows[0]['Lot Number'], 'LOT-101');
    assert.equal(result.rows[0]['Challan Number'], 'PC-001');
    assert.equal(result.rows[0]['Received Meters'], 1000.5);

    assert.equal(result.rows[1]['Lot Number'], 'LOT-102');
    assert.equal(result.rows[1]['Challan Number'], 'PC-002');
    assert.equal(result.rows[1]['Received Meters'], 1200.0);

    // Verify data after repeated header
    assert.equal(result.rows[2]['Lot Number'], 'LOT-103');
    assert.equal(result.rows[2]['Challan Number'], 'PC-003');
    assert.equal(result.rows[2]['Received Meters'], 1500.0);

    assert.equal(result.rows[3]['Lot Number'], 'LOT-104');
    assert.equal(result.rows[3]['Challan Number'], 'PC-004');
    assert.equal(result.rows[3]['Received Meters'], 2000.0);

    // Verify metadata, total row, and footer row were all ignored
    const allLots = result.rows.map((r) => r['Lot Number']);
    assert.ok(!allLots.includes('Total:'));
    assert.ok(!allLots.includes('SHREE GANESH FABRICS PVT LTD'));
  });

  it('16. Auto-mapping: "Name" automatically maps to Customer, and textile headers map to inward fields', () => {
    const rawHeaders = ['Date', 'LotNo.', 'P.C.No.', 'Name', 'Item Name', 'Pcs', 'G.Mts'];
    const autoMatch = autoMatchColumns(rawHeaders, INWARD_IMPORT_FIELDS);

    // Requirement:
    // Date -> Inward Date (Lot Import Date)
    // LotNo. -> Lot Number
    // P.C.No. -> Challan Number
    // Name -> CUSTOMER
    // Item Name -> Fabric Quality (Quality)
    // Pcs -> Received Takas
    // G.Mts -> Received Meters
    assert.equal(autoMatch.mapping['Name'], 'Customer');
    assert.equal(autoMatch.mapping['Date'], 'Lot Import Date');
    assert.equal(autoMatch.mapping['LotNo.'], 'Lot Number');
    assert.equal(autoMatch.mapping['P.C.No.'], 'Challan Number');
    assert.equal(autoMatch.mapping['Item Name'], 'Quality');
    assert.equal(autoMatch.mapping['Pcs'], 'Received Takas');
    assert.equal(autoMatch.mapping['G.Mts'], 'Received Meters');

    // Also verify when sheet is parsed with these headers
    const sheetData = [
      ['Date', 'LotNo.', 'P.C.No.', 'Name', 'Item Name', 'Pcs', 'G.Mts'],
      ['10/09/2026', 'LT-555', 'CH-888', 'Alpha Corp', 'Rayon Twill', 8, 850.5],
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
    const parsed = parseDynamicInwardSheet(worksheet);

    assert.equal(parsed.rows.length, 1);
    const row = parsed.rows[0];
    assert.equal(row['Customer'], 'Alpha Corp');
    assert.equal(row['customer'], 'Alpha Corp');
    assert.equal(row['Name'], 'Alpha Corp');
    assert.equal(row['Quality'], 'Rayon Twill');
    assert.equal(row['Received Meters'], 850.5);
    assert.equal(row['Received Takas'], 8);
    assert.equal(row['Lot Number'], 'LT-555');
    assert.equal(row['Challan Number'], 'CH-888');
  });

  it('17. No fixed row number required: arbitrary row positions (e.g. row 8 and row 25) with dynamic re-mapping', () => {
    // In this test:
    // Header 1 is at Row 8 (not row 5, not row 62)
    // Header 2 is at Row 15
    // Header 2 also includes an optional 'Weaver' column
    const sheetData = [
      ['COMPANY ABC'],
      ['Report subtitle'],
      ['From 01-08-2026 to 31-08-2026'],
      [''],
      ['Some system notes'],
      ['Branch: Surat'],
      [''],
      // Row 8: Header block 1
      ['P.C.No.', 'Name', 'LotNo.', 'Item Name', 'G.Mts', 'Pcs', 'Date'],
      ['PC-01', 'Customer 1', 'LOT-01', 'Cotton', 500.0, 5, '01/08/2026'],
      ['PC-02', 'Customer 1', 'LOT-02', 'Cotton', 600.0, 6, '02/08/2026'],
      // Rows 11-14: Mid-report page break / metadata
      ['COMPANY ABC'],
      ['Page 2'],
      ['From 01-08-2026 to 31-08-2026'],
      [''],
      // Row 15: Header block 2 (includes Weaver column, columns in different order)
      ['Name', 'Weaver', 'Item Name', 'G.Mts', 'Pcs', 'LotNo.', 'P.C.No.', 'Date'],
      ['Customer 2', 'Weaver A', 'Satin', 700.0, 7, 'LOT-03', 'PC-03', '03/08/2026'],
      ['Customer 2', 'Weaver B', 'Satin', 800.0, 8, 'LOT-04', 'PC-04', '04/08/2026'],
      // Total & Footer
      ['Grand Total:', '', '', 2600.0, 26],
      ['*** END OF REPORT ***'],
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
    const parsed = parseDynamicInwardSheet(worksheet);

    // 1. Verifies no fixed row number: detected rows are [8, 15]
    assert.deepEqual(parsed.detectedHeaderRows, [8, 15]);

    // 2. Verifies 4 data rows extracted
    assert.equal(parsed.rows.length, 4);

    // 3. Block 1 data parsed correctly with block 1 column order
    assert.equal(parsed.rows[0]['Customer'], 'Customer 1');
    assert.equal(parsed.rows[0]['Challan Number'], 'PC-01');
    assert.equal(parsed.rows[0]['Lot Number'], 'LOT-01');
    assert.equal(parsed.rows[0]['Received Meters'], 500.0);

    // 4. Block 2 data parsed correctly with block 2 column order AND Weaver mapping
    assert.equal(parsed.rows[2]['Customer'], 'Customer 2');
    assert.equal(parsed.rows[2]['Weaver'], 'Weaver A');
    assert.equal(parsed.rows[2]['Quality'], 'Satin');
    assert.equal(parsed.rows[2]['Lot Number'], 'LOT-03');
    assert.equal(parsed.rows[2]['Challan Number'], 'PC-03');
    assert.equal(parsed.rows[2]['Received Meters'], 700.0);

    assert.equal(parsed.rows[3]['Customer'], 'Customer 2');
    assert.equal(parsed.rows[3]['Weaver'], 'Weaver B');
    assert.equal(parsed.rows[3]['Received Meters'], 800.0);
  });

  it('18. Inward Report Date: repeated sections extract actual dates 23-09-2026 -> 23/09/2026 and 21-09-2026 -> 21/09/2026', () => {
    const sheetData = [
      ['COMPANY ABC'],
      ['DAILY INWARD REPORT - DATE: 23-09-2026'],
      [''],
      ['LotNo.', 'P.C.No.', 'Party Name', 'Item Name', 'Pcs', 'G.Mts'],
      ['LOT-101', 'PC-001', 'Customer 1', 'Cotton Twill', 10, 1000.0],
      ['LOT-102', 'PC-002', 'Customer 1', 'Cotton Twill', 12, 1200.0],
      ['COMPANY ABC'],
      ['DAILY INWARD REPORT - DATE: 21-09-2026'],
      [''],
      ['LotNo.', 'P.C.No.', 'Party Name', 'Item Name', 'Pcs', 'G.Mts'],
      ['LOT-103', 'PC-003', 'Customer 2', 'Poly Twill', 15, 1500.0],
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
    const parsed = parseDynamicInwardSheet(worksheet);

    assert.equal(parsed.rows.length, 3);

    // Block 1 rows use 23-09-2026 -> 23/09/2026
    assert.equal(parsed.rows[0]['Lot Number'], 'LOT-101');
    assert.equal(parsed.rows[0]['Lot Import Date'], '23/09/2026');
    assert.equal(parsed.rows[0]['__sectionDateFormatted'], '2026-09-23');

    assert.equal(parsed.rows[1]['Lot Number'], 'LOT-102');
    assert.equal(parsed.rows[1]['Lot Import Date'], '23/09/2026');
    assert.equal(parsed.rows[1]['__sectionDateFormatted'], '2026-09-23');

    // Block 2 rows use repeated section date 21-09-2026 -> 21/09/2026
    assert.equal(parsed.rows[2]['Lot Number'], 'LOT-103');
    assert.equal(parsed.rows[2]['Lot Import Date'], '21/09/2026');
    assert.equal(parsed.rows[2]['__sectionDateFormatted'], '2026-09-21');
  });

  it('19. Timezone-safe date extraction: DD-MM-YYYY format strings do not shift calendar date', () => {
    const sheetData = [
      ['Date', 'LotNo.', 'P.C.No.', 'Party Name', 'Item Name', 'Pcs', 'G.Mts'],
      ['23-09-2026', 'LT-23', 'PC-23', 'Customer 1', 'Cotton', 5, 500.0],
      ['21-09-2026', 'LT-21', 'PC-21', 'Customer 2', 'Cotton', 6, 600.0],
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
    const parsed = parseDynamicInwardSheet(worksheet);

    assert.equal(parsed.rows.length, 2);
    assert.equal(parsed.rows[0]['Lot Import Date'], '23/09/2026');
    assert.equal(parsed.rows[0]['__sectionDateFormatted'], '2026-09-23');
    assert.equal(parsed.rows[1]['Lot Import Date'], '21/09/2026');
    assert.equal(parsed.rows[1]['__sectionDateFormatted'], '2026-09-21');
  });

  it('20. Focused Verification: Inward and Outward exact calendar date preservation (23-09-2026 and 21-09-2026)', () => {
    // A. Inward extractReportDate with Excel serial numbers (46288 = 23-09-2026, 46286 = 21-09-2026)
    const inwardSerial23 = extractReportDate([46288]);
    assert.ok(inwardSerial23);
    assert.equal(inwardSerial23.formatted, '2026-09-23');
    assert.equal(inwardSerial23.display, '23/09/2026');

    const inwardSerial21 = extractReportDate([46286]);
    assert.ok(inwardSerial21);
    assert.equal(inwardSerial21.formatted, '2026-09-21');
    assert.equal(inwardSerial21.display, '21/09/2026');

    // B. Inward extractReportDate with strings
    const inwardStr23 = extractReportDate(['23-09-2026']);
    assert.ok(inwardStr23);
    assert.equal(inwardStr23.formatted, '2026-09-23');
    assert.equal(inwardStr23.display, '23/09/2026');

    const inwardStr21 = extractReportDate(['21-09-2026']);
    assert.ok(inwardStr21);
    assert.equal(inwardStr21.formatted, '2026-09-21');
    assert.equal(inwardStr21.display, '21/09/2026');

    // C. Outward parseExcelDate with serial numbers
    const outwardSerial23 = parseExcelDate(46288);
    assert.equal(outwardSerial23.formatted, '2026-09-23');
    assert.equal(outwardSerial23.rawDisplay, '23/09/2026');
    assert.equal(outwardSerial23.isValid, true);

    const outwardSerial21 = parseExcelDate(46286);
    assert.equal(outwardSerial21.formatted, '2026-09-21');
    assert.equal(outwardSerial21.rawDisplay, '21/09/2026');
    assert.equal(outwardSerial21.isValid, true);

    // D. Outward parseExcelDate with strings
    const outwardStr23 = parseExcelDate('23-09-2026');
    assert.equal(outwardStr23.formatted, '2026-09-23');
    assert.equal(outwardStr23.rawDisplay, '23/09/2026');
    assert.equal(outwardStr23.isValid, true);

    const outwardStr21 = parseExcelDate('21-09-2026');
    assert.equal(outwardStr21.formatted, '2026-09-21');
    assert.equal(outwardStr21.rawDisplay, '21/09/2026');
    assert.equal(outwardStr21.isValid, true);

    // E. parseDynamicInwardSheet with Excel serial dates in cells
    const sheetWithSerials = [
      ['Date', 'LotNo.', 'P.C.No.', 'Party Name', 'Item Name', 'Pcs', 'G.Mts'],
      [46288, 'LT-23', 'PC-23', 'Customer 1', 'Cotton', 5, 500.0],
      [46286, 'LT-21', 'PC-21', 'Customer 2', 'Cotton', 6, 600.0],
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetWithSerials);
    const parsedWs = parseDynamicInwardSheet(ws);
    assert.equal(parsedWs.rows.length, 2);
    assert.equal(parsedWs.rows[0]['Lot Import Date'], '23/09/2026');
    assert.equal(parsedWs.rows[0]['__sectionDateFormatted'], '2026-09-23');
    assert.equal(parsedWs.rows[1]['Lot Import Date'], '21/09/2026');
    assert.equal(parsedWs.rows[1]['__sectionDateFormatted'], '2026-09-21');
  });

  it('21. Focused Verification: GrpCd automatically maps to Group Code', () => {
    const headers = ['GrpCd', 'Party Name', 'Item Name', 'Pcs', 'G.Mts'];
    const result = autoMatchColumns(headers, INWARD_IMPORT_FIELDS);

    assert.equal(result.mapping['GrpCd'], 'Group Code');
    assert.equal(result.confidence['GrpCd'], 'ALIAS');
    assert.equal(result.matchedLabels['GrpCd'], 'Group Code');
  });

  it('22. Focused Verification: User can still change or unmap GrpCd mapping', () => {
    const headers = ['GrpCd', 'Customer', 'Quality', 'Received Takas', 'Received Meters'];
    const autoResult = autoMatchColumns(headers, INWARD_IMPORT_FIELDS);
    assert.equal(autoResult.mapping['GrpCd'], 'Group Code');

    // User re-maps GrpCd to Description
    const userModifiedMapping = { ...autoResult.mapping, 'GrpCd': 'Description' };
    assert.equal(userModifiedMapping['GrpCd'], 'Description');
    const validModified = validateColumnMapping(userModifiedMapping, INWARD_IMPORT_FIELDS);
    assert.equal(validModified.isValid, true);

    // User unmaps GrpCd (null)
    const userUnmapped = { ...autoResult.mapping, 'GrpCd': null };
    assert.equal(userUnmapped['GrpCd'], null);
    const validUnmapped = validateColumnMapping(userUnmapped, INWARD_IMPORT_FIELDS);
    assert.equal(validUnmapped.isValid, true);
  });
});



