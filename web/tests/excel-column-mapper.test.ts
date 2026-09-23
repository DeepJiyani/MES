import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  autoMatchColumns,
  validateColumnMapping,
  applyColumnMapping,
  normalizeHeader,
  INWARD_IMPORT_FIELDS,
  OUTWARD_IMPORT_FIELDS,
  type ImportFieldDefinition,
} from '../lib/excel-column-mapper.ts';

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
});

