import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeQuality, matchInwardLot, isLotFullyOutwarded } from '../lib/outward-lot-matcher.ts';

describe('Outward Excel: Skip Fully Outwarded Lots & Lot/Customer Matching with Quality Warning', () => {
  describe('1. normalizeQuality', () => {
    it('should strip leading DYED prefix and normalize whitespace and lowercase', () => {
      assert.equal(normalizeQuality('DYED TWILL BLOOMING'), 'twill blooming');
      assert.equal(normalizeQuality('  dyed   60X60  CHIFFON '), '60x60 chiffon');
      assert.equal(normalizeQuality('TWILL'), 'twill');
    });

    it('should preserve DYED when in the middle or end of the string', () => {
      assert.equal(normalizeQuality('60X60 DYED CHIFFON'), '60x60 dyed chiffon');
    });

    it('should handle null / empty / undefined', () => {
      assert.equal(normalizeQuality(''), '');
      assert.equal(normalizeQuality(null), '');
      assert.equal(normalizeQuality(undefined), '');
    });
  });

  describe('2. matchInwardLot: Primary Match by Lot No. + Customer', () => {
    const mockInwardLotsTree = [
      {
        id: 'parent-1',
        lot_id: '8991',
        lot_number: '8991',
        customer_name: 'A TEX',
        children: [
          {
            id: 'child-1',
            lot_id: '8991-A',
            lot_number: '8991',
            customer_name: 'A TEX',
            quality_name: 'TWILL',
            total_received_meters: '1000.000',
            remaining_outward_meters: '1000.000',
            outward_status: 'AVAILABLE',
          },
        ],
      },
      {
        id: 'parent-2',
        lot_id: '10030',
        lot_number: '10030',
        customer_name: 'BHARAT TEXTILES',
        children: [
          {
            id: 'child-2',
            lot_id: '10030-1',
            lot_number: '10030',
            customer_name: 'BHARAT TEXTILES',
            quality_name: 'SATIN',
            total_received_meters: '1535.000',
            remaining_outward_meters: '0.000',
            outward_status: 'FULLY_OUTWARDED',
            is_fully_outwarded: true,
          },
        ],
      },
      {
        id: 'parent-3',
        lot_id: '5555',
        lot_number: '5555',
        customer_name: 'MULTI SILK',
        children: [
          {
            id: 'child-3a',
            lot_id: '5555-1',
            lot_number: '5555',
            customer_name: 'MULTI SILK',
            quality_name: 'COTTON VOIL',
          },
          {
            id: 'child-3b',
            lot_id: '5555-2',
            lot_number: '5555',
            customer_name: 'MULTI SILK',
            quality_name: 'PURE SILK',
          },
        ],
      },
    ];

    it('matches Lot No + Customer when Quality is identical (status: MATCHED, qualityDiffers: false)', () => {
      const match = matchInwardLot(
        { lotNumber: '8991', partyName: 'A TEX', qualityName: 'TWILL' },
        mockInwardLotsTree
      );

      assert.equal(match.status, 'MATCHED');
      assert.equal(match.qualityMatches, true);
      assert.equal(match.qualityDiffers, false);
      assert.equal(match.lot.id, 'child-1');
    });

    it('matches Lot No + Customer when Quality differs (e.g. DYED TWILL BLOOMING vs TWILL) and flags qualityDiffers: true', () => {
      const match = matchInwardLot(
        { lotNumber: '8991', partyName: 'A TEX', qualityName: 'DYED TWILL BLOOMING' },
        mockInwardLotsTree
      );

      assert.equal(match.status, 'MATCHED');
      assert.equal(match.qualityMatches, false);
      assert.equal(match.qualityDiffers, true);
      assert.equal(match.matchedQuality, 'TWILL');
      assert.equal(match.lot.id, 'child-1');
    });

    it('returns NOT_FOUND when Lot No + Customer do not match any lot', () => {
      const match = matchInwardLot(
        { lotNumber: '99999', partyName: 'UNKNOWN CUSTOMER', qualityName: 'TWILL' },
        mockInwardLotsTree
      );

      assert.equal(match.status, 'NOT_FOUND');
    });

    it('disambiguates between multiple child lots using Quality when possible', () => {
      const match = matchInwardLot(
        { lotNumber: '5555', partyName: 'MULTI SILK', qualityName: 'DYED COTTON VOIL' },
        mockInwardLotsTree
      );

      assert.equal(match.status, 'MATCHED');
      assert.equal(match.lot.id, 'child-3a');
      assert.equal(match.qualityDiffers, false);
    });
  });

  describe('3. Fully Outwarded Rule: FULLY_OUTWARDED OR remainingMeters <= 0.001 (no receivedMeters > 0 requirement)', () => {
    it('marks lot as fully outwarded when outward_status is FULLY_OUTWARDED', () => {
      const lot = { outward_status: 'FULLY_OUTWARDED', remaining_outward_meters: '10.000' };
      assert.equal(isLotFullyOutwarded(lot), true);
    });

    it('marks lot as fully outwarded when remaining_outward_meters is 0.000 even if outward_status is AVAILABLE', () => {
      const lot = { outward_status: 'AVAILABLE', remaining_outward_meters: '0.000' };
      assert.equal(isLotFullyOutwarded(lot), true);
    });

    it('marks lot as fully outwarded when remaining_outward_meters <= 0.001 (floating point rounding)', () => {
      const lot = { outward_status: 'PARTIALLY_OUTWARDED', remaining_outward_meters: '0.0008' };
      assert.equal(isLotFullyOutwarded(lot), true);
    });

    it('marks lot as fully outwarded when receivedMeters is 0 and remaining is 0 (does NOT require receivedMeters > 0)', () => {
      const lot = { outward_status: 'AVAILABLE', remaining_outward_meters: '0.000', total_received_meters: '0' };
      assert.equal(isLotFullyOutwarded(lot), true);
    });

    it('does NOT mark lot as fully outwarded when remaining meters are positive (> 0.001)', () => {
      const lot = { outward_status: 'AVAILABLE', remaining_outward_meters: '500.000' };
      assert.equal(isLotFullyOutwarded(lot), false);
    });
  });

  describe('4. Quality Mismatch User-Confirmed Warning Rule', () => {
    it('unconfirmed WARNING rows are not importable; confirmed WARNING rows are importable', () => {
      const rows = [
        { rowIndex: 1, lotNumber: '1001', status: 'VALID' as const },
        { rowIndex: 2, lotNumber: '1002', status: 'WARNING' as const, qualityDiffers: true },
        { rowIndex: 3, lotNumber: '1003', status: 'SKIPPED' as const },
        { rowIndex: 4, lotNumber: '1004', status: 'ERROR' as const },
      ];

      const confirmedWarningIndices = new Set<number>();

      // Filter importable rows before confirmation
      const getImportable = (confirmedSet: Set<number>) =>
        rows.filter((r) => r.status === 'VALID' || (r.status === 'WARNING' && confirmedSet.has(r.rowIndex)));

      // Initially only VALID row (rowIndex 1) is importable
      let importable = getImportable(confirmedWarningIndices);
      assert.equal(importable.length, 1);
      assert.equal(importable[0].rowIndex, 1);

      // User confirms row 2
      confirmedWarningIndices.add(2);
      importable = getImportable(confirmedWarningIndices);
      assert.equal(importable.length, 2);
      assert.deepEqual(importable.map((r) => r.rowIndex), [1, 2]);

      // SKIPPED and ERROR rows are never importable
      assert.equal(importable.some((r) => r.status === 'SKIPPED' || r.status === 'ERROR'), false);
    });
  });
});
