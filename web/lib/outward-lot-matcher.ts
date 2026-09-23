/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Normalizes quality string for comparison:
 * - Trims whitespace
 * - Converts to lowercase
 * - Strips leading "DYED" prefix (e.g. "DYED TWILL BLOOMING" -> "twill blooming")
 * - Normalizes multiple spaces to single space
 */
export function normalizeQuality(q?: string | null): string {
  if (!q) return '';
  return q
    .trim()
    .toLowerCase()
    .replace(/^dyed\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Checks whether an inward lot is already fully outwarded:
 * Rule: FULLY_OUTWARDED OR remainingMeters <= 0.001 (does NOT require receivedMeters > 0).
 */
export function isLotFullyOutwarded(lot: any): boolean {
  if (!lot) return false;
  if (lot.is_fully_outwarded === true) return true;
  if (lot.outward_status === 'FULLY_OUTWARDED') return true;

  const remainingMeters =
    lot.remaining_outward_meters !== undefined
      ? parseFloat(lot.remaining_outward_meters)
      : (lot.remaining_unassigned_meters !== undefined ? parseFloat(lot.remaining_unassigned_meters) : 0);

  return !isNaN(remainingMeters) && remainingMeters <= 0.001;
}

/**
 * Matches an outward row against an inward lots tree:
 * Primary match: Lot No. + Customer/Party
 * Secondary check: Quality comparison (sets qualityDiffers: true if qualities do not match)
 */
export function matchInwardLot(
  row: { lotNumber: string; partyName: string; qualityName: string },
  inwardLotsTree: any[]
): {
  status: 'MATCHED' | 'NOT_FOUND' | 'AMBIGUOUS';
  lot?: any;
  detail?: string;
  qualityMatches: boolean;
  qualityDiffers: boolean;
  matchedQuality?: string;
} {
  const lotNumTrim = row.lotNumber.trim().toLowerCase();
  const partyTrim = (row.partyName || '').trim().toLowerCase();
  const rawQualityTrim = (row.qualityName || '').trim();
  const excelQualityNorm = normalizeQuality(rawQualityTrim);

  const candidates: any[] = [];

  for (const parent of inwardLotsTree) {
    const parentCustomer = (parent.customer_name || parent.customer?.company_name || parent.customer_code || '').trim().toLowerCase();
    const children = parent.children && parent.children.length > 0 ? parent.children : [parent];

    for (const child of children) {
      const childLotId = (child.lot_id || '').trim().toLowerCase();
      const childLotNum = (child.lot_number || '').trim().toLowerCase();
      const parentLotId = (parent.lot_id || '').trim().toLowerCase();
      const parentLotNum = (parent.lot_number || '').trim().toLowerCase();

      const lotMatches =
        childLotId === lotNumTrim ||
        childLotNum === lotNumTrim ||
        parentLotId === lotNumTrim ||
        parentLotNum === lotNumTrim;

      if (!lotMatches) continue;

      // Check Customer (Primary match: Lot No. + Customer)
      const childCustomer = (child.customer_name || child.customer?.company_name || child.customer_code || parentCustomer).trim().toLowerCase();
      let customerMatches = true;
      if (partyTrim && childCustomer) {
        customerMatches =
          childCustomer === partyTrim ||
          childCustomer.includes(partyTrim) ||
          partyTrim.includes(childCustomer);
      }

      if (!customerMatches) continue;

      // Secondary check: Quality comparison
      const childQualityRaw = (child.quality_name || child.quality?.quality_name || child.quality_code || '').trim();
      const childQualityNorm = normalizeQuality(childQualityRaw);

      let qualityMatches = true;
      let qualityDiffers = false;
      if (excelQualityNorm && childQualityNorm) {
        if (childQualityNorm === excelQualityNorm) {
          qualityMatches = true;
          qualityDiffers = false;
        } else {
          qualityMatches = false;
          qualityDiffers = true;
        }
      }

      candidates.push({
        child,
        parent,
        qualityMatches,
        qualityDiffers,
        matchedQuality: childQualityRaw,
        display: `${child.lot_number || child.lot_id} (${childQualityRaw || 'No quality'} - ${child.customer_name || parent.customer_name || 'No customer'})`,
      });
    }
  }

  if (candidates.length === 0) {
    return {
      status: 'NOT_FOUND',
      detail: `Inward child lot not found for Lot "${row.lotNumber}" and Customer "${row.partyName || 'N/A'}"`,
      qualityMatches: false,
      qualityDiffers: false,
    };
  }

  // If multiple candidates match Lot + Customer, try to disambiguate by quality
  let chosen = candidates[0];
  if (candidates.length > 1) {
    const qualityExactMatches = candidates.filter((c) => c.qualityMatches && !c.qualityDiffers);
    if (qualityExactMatches.length === 1) {
      chosen = qualityExactMatches[0];
    } else {
      const partialMatches = candidates.filter((c) => {
        const cqNorm = normalizeQuality(c.child.quality_name || c.child.quality?.quality_name || c.child.quality_code);
        return cqNorm && excelQualityNorm && (cqNorm.includes(excelQualityNorm) || excelQualityNorm.includes(cqNorm));
      });
      if (partialMatches.length === 1) {
        chosen = partialMatches[0];
      } else {
        return {
          status: 'AMBIGUOUS',
          detail: `Multiple matching child lots (${candidates.length}) found for Lot "${row.lotNumber}" and Customer "${row.partyName || 'N/A'}"`,
          qualityMatches: false,
          qualityDiffers: false,
        };
      }
    }
  }

  return {
    status: 'MATCHED',
    lot: chosen.child,
    detail: chosen.display,
    qualityMatches: chosen.qualityMatches,
    qualityDiffers: chosen.qualityDiffers,
    matchedQuality: chosen.matchedQuality,
  };
}
