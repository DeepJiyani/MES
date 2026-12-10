import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { outwardTemplateMatrix } from '../lib/excel-template.ts';
import { parseOutwardExcelReport } from '../lib/outward-excel-parser.ts';

// The "Download Excel Template" file on the Outward import page must be importable by the same page.
describe('outward Excel template round-trip', () => {
  it('parses the template sample rows without errors', () => {
    const result = parseOutwardExcelReport(outwardTemplateMatrix('LOT-20261210-0001'));
    assert.equal(result.ignoredRowCount, 1, 'header row is skipped');
    assert.equal(result.rows.length, 2);
    for (const row of result.rows) {
      assert.deepEqual(row.errors, [], `row ${row.rowIndex} errors: ${row.errors.join('; ')}`);
      assert.equal(row.lotNumber, 'LOT-20261210-0001');
      assert.equal(row.partyName, 'Apex Textiles Pvt Ltd');
    }
    assert.equal(result.rows[0].outwardTakas, 6);
    assert.equal(Number(result.rows[0].outwardMeters), 600);
  });

  it('survives an xlsx write/read cycle (as uploaded by a user)', () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(outwardTemplateMatrix()), 'Outward_Transactions');
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const back = XLSX.read(bytes, { type: 'array', cellDates: false });
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(back.Sheets[back.SheetNames[0]], { header: 1, defval: '' });
    const result = parseOutwardExcelReport(matrix as never);
    assert.equal(result.rows.length, 2);
    assert.ok(result.rows.every((r) => r.errors.length === 0));
  });
});
