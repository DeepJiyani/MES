import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// Reproduce the exact matching logic from OutwardExcelImportContent
function matchInwardQuality(salesItemName: string, inwardQualityName: string): boolean {
  const rawQualityTrim = (salesItemName || '').trim();
  const rawQualityLower = rawQualityTrim.toLowerCase();
  // Strip only leading "DYED" prefix for matching against Inward Quality
  const qualityTrim = rawQualityTrim.replace(/^DYED\s+/i, '').trim().toLowerCase();
  const childQuality = (inwardQualityName || '').trim().toLowerCase();

  if (qualityTrim && childQuality) {
    return (
      childQuality === qualityTrim ||
      childQuality === rawQualityLower ||
      childQuality.includes(qualityTrim) ||
      qualityTrim.includes(childQuality)
    );
  }
  return false;
}

// Helper to test prefix removal rule in isolation
function normalizeForMatching(qualityName: string): string {
  return qualityName.trim().replace(/^DYED\s+/i, '').trim();
}

describe('Outward Quality Matching — Leading DYED Prefix Rule', () => {
  const inwardQuality = '60X60 CHIFFON';

  it('1. SALES Item "DYED 60X60 CHIFFON" matches Inward Quality "60X60 CHIFFON"', () => {
    const isMatched = matchInwardQuality('DYED 60X60 CHIFFON', inwardQuality);
    assert.equal(isMatched, true);
    assert.equal(normalizeForMatching('DYED 60X60 CHIFFON'), '60X60 CHIFFON');
  });

  it('2. SALES Item "60X60 CHIFFON" still matches normally', () => {
    const isMatched = matchInwardQuality('60X60 CHIFFON', inwardQuality);
    assert.equal(isMatched, true);
    assert.equal(normalizeForMatching('60X60 CHIFFON'), '60X60 CHIFFON');
  });

  it('3. SALES Item "60X60 DYED CHIFFON" does NOT have DYED removed and does NOT match "60X60 CHIFFON"', () => {
    assert.equal(normalizeForMatching('60X60 DYED CHIFFON'), '60X60 DYED CHIFFON');
    const isMatched = matchInwardQuality('60X60 DYED CHIFFON', inwardQuality);
    assert.equal(isMatched, false);
  });

  it('4. SALES Item "DYED   60X60 CHIFFON" (multiple spaces) matches "60X60 CHIFFON"', () => {
    const isMatched = matchInwardQuality('DYED   60X60 CHIFFON', inwardQuality);
    assert.equal(isMatched, true);
    assert.equal(normalizeForMatching('DYED   60X60 CHIFFON'), '60X60 CHIFFON');
  });

  it('5. Case insensitivity: "dyed 60x60 chiffon" matches "60X60 CHIFFON"', () => {
    const isMatched = matchInwardQuality('dyed 60x60 chiffon', inwardQuality);
    assert.equal(isMatched, true);
    assert.equal(normalizeForMatching('dyed 60x60 chiffon'), '60x60 chiffon');
  });

  it('6. Does not match unrelated qualities with DYED prefix', () => {
    const isMatched = matchInwardQuality('DYED 80X80 VOILE', inwardQuality);
    assert.equal(isMatched, false);
  });
});
