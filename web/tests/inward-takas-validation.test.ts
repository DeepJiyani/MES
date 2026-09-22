import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('Web Inward Received Takas Validation Logic', () => {
  function validateInwardImportTakas(rawTakas: string): { validTakas?: number; error?: string } {
    let validTakas: number | undefined;
    let error: string | undefined;

    if (rawTakas) {
      const num = Number(rawTakas);
      if (isNaN(num) || !Number.isInteger(num)) {
        error = 'Received Takas must be an integer (e.g. 10)';
      } else {
        validTakas = num;
      }
    }
    return { validTakas, error };
  }

  function validateManualInwardTakas(value: string | number | null | undefined): { valid: boolean; error?: string } {
    if (value !== '' && value !== null && value !== undefined) {
      const takasNum = Number(value);
      if (isNaN(takasNum) || !Number.isInteger(takasNum)) {
        return { valid: false, error: 'Received Takas must be an integer' };
      }
    }
    return { valid: true };
  }

  describe('Import Inward Validation Matrix', () => {
    it('10 -> PASS', () => {
      const res = validateInwardImportTakas('10');
      assert.equal(res.error, undefined);
      assert.equal(res.validTakas, 10);
    });

    it('0 -> PASS', () => {
      const res = validateInwardImportTakas('0');
      assert.equal(res.error, undefined);
      assert.equal(res.validTakas, 0);
    });

    it('-10 -> PASS', () => {
      const res = validateInwardImportTakas('-10');
      assert.equal(res.error, undefined);
      assert.equal(res.validTakas, -10);
    });

    it('blank ("") -> PASS', () => {
      const res = validateInwardImportTakas('');
      assert.equal(res.error, undefined);
      assert.equal(res.validTakas, undefined);
    });

    it('10.5 -> FAIL', () => {
      const res = validateInwardImportTakas('10.5');
      assert.equal(res.error, 'Received Takas must be an integer (e.g. 10)');
      assert.equal(res.validTakas, undefined);
    });

    it('abc -> FAIL', () => {
      const res = validateInwardImportTakas('abc');
      assert.equal(res.error, 'Received Takas must be an integer (e.g. 10)');
      assert.equal(res.validTakas, undefined);
    });
  });

  describe('Manual Inward Validation Matrix', () => {
    it('10 -> PASS', () => {
      assert.equal(validateManualInwardTakas('10').valid, true);
      assert.equal(validateManualInwardTakas(10).valid, true);
    });

    it('0 -> PASS', () => {
      assert.equal(validateManualInwardTakas('0').valid, true);
      assert.equal(validateManualInwardTakas(0).valid, true);
    });

    it('-10 -> PASS', () => {
      assert.equal(validateManualInwardTakas('-10').valid, true);
      assert.equal(validateManualInwardTakas(-10).valid, true);
    });

    it('blank ("") -> PASS', () => {
      assert.equal(validateManualInwardTakas('').valid, true);
    });

    it('null -> PASS', () => {
      assert.equal(validateManualInwardTakas(null).valid, true);
    });

    it('undefined -> PASS', () => {
      assert.equal(validateManualInwardTakas(undefined).valid, true);
    });

    it('10.5 -> FAIL', () => {
      const res = validateManualInwardTakas('10.5');
      assert.equal(res.valid, false);
      assert.equal(res.error, 'Received Takas must be an integer');
    });

    it('abc -> FAIL', () => {
      const res = validateManualInwardTakas('abc');
      assert.equal(res.valid, false);
      assert.equal(res.error, 'Received Takas must be an integer');
    });
  });
});
