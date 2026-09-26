export interface CalculatedRecipeQuantity {
  isCalculated: boolean;
  calculatedQuantity?: string;
  calculatedUnit?: string;
  originalDosage: string;
  originalUnit: string;
  displayQuantity: string;
}

export function formatQtyNumber(val: number): string {
  // Format up to 3 decimal places without trailing zeroes
  const rounded = parseFloat(val.toFixed(3));
  return rounded.toString();
}

/**
 * Calculates process/recipe quantity based on:
 * - Total Water (L) for water-based rates such as g/L (or ml/L): Total Water × recipe rate
 * - Total Fabric Weight (Kg) for percentage-based color quantities (%): Total Fabric Weight × percentage / 100
 * - Fixed quantities (gm, kg, etc.) remain fixed and are NOT scaled.
 */
export function calculateRecipeQuantity(params: {
  dosage: number | string | undefined | null;
  unit: string | undefined | null;
  instructionType?: string; // 'ADD_CHEMICAL', 'ADD_COLOR_DYE', 'CHEMICAL', 'COLOR', etc.
  totalWater?: number | string | null;
  totalFabricWeight?: number | string | null;
}): CalculatedRecipeQuantity {
  const origDosageStr = params.dosage !== undefined && params.dosage !== null ? String(params.dosage).trim() : '';
  const origUnitStr = params.unit ? String(params.unit).trim() : '';
  const dosageNum = parseFloat(origDosageStr);

  const fallback: CalculatedRecipeQuantity = {
    isCalculated: false,
    originalDosage: origDosageStr,
    originalUnit: origUnitStr,
    displayQuantity: origDosageStr ? `${origDosageStr} ${origUnitStr}`.trim() : '—',
  };

  if (isNaN(dosageNum) || dosageNum <= 0) {
    return fallback;
  }

  const normUnit = origUnitStr.toLowerCase();
  const type = (params.instructionType || '').toUpperCase();
  const isColor = type === 'ADD_COLOR_DYE' || type === 'COLOR';
  const isChemical =
    type === 'ADD_CHEMICAL' ||
    type === 'CHEMICAL' ||
    (!isColor &&
      (normUnit === 'g/l' ||
        normUnit === 'gm/l' ||
        normUnit === 'g/lit' ||
        normUnit === 'g/liter' ||
        normUnit === 'ml/l' ||
        normUnit === 'ml/liter'));

  // 1. Water-based rate: g/L (or ml/L)
  if (
    isChemical &&
    (normUnit === 'g/l' ||
      normUnit === 'gm/l' ||
      normUnit === 'g/lit' ||
      normUnit === 'g/liter' ||
      normUnit === 'ml/l' ||
      normUnit === 'ml/liter')
  ) {
    const totalWaterNum =
      params.totalWater !== undefined && params.totalWater !== null && String(params.totalWater).trim() !== ''
        ? parseFloat(String(params.totalWater))
        : null;

    if (totalWaterNum !== null && !isNaN(totalWaterNum) && totalWaterNum > 0) {
      const calcVal = totalWaterNum * dosageNum;
      const calcUnit = normUnit === 'ml/l' || normUnit === 'ml/liter' ? 'ml' : 'gm';
      const formattedQty = formatQtyNumber(calcVal);
      return {
        isCalculated: true,
        calculatedQuantity: formattedQty,
        calculatedUnit: calcUnit,
        originalDosage: origDosageStr,
        originalUnit: origUnitStr,
        displayQuantity: `${formattedQty} ${calcUnit} — ${origDosageStr} ${origUnitStr}`,
      };
    }
    return fallback;
  }

  // 2. Percentage-based color: % of Total Fabric Weight
  if (isColor && (origUnitStr === '%' || normUnit === '%')) {
    const totalWeightNum =
      params.totalFabricWeight !== undefined &&
      params.totalFabricWeight !== null &&
      String(params.totalFabricWeight).trim() !== ''
        ? parseFloat(String(params.totalFabricWeight))
        : null;

    if (totalWeightNum !== null && !isNaN(totalWeightNum) && totalWeightNum > 0) {
      const calcVal = (totalWeightNum * dosageNum) / 100;
      const calcUnit = 'Kg';
      const formattedQty = formatQtyNumber(calcVal);
      return {
        isCalculated: true,
        calculatedQuantity: formattedQty,
        calculatedUnit: calcUnit,
        originalDosage: origDosageStr,
        originalUnit: origUnitStr,
        displayQuantity: `${formattedQty} ${calcUnit} — ${origDosageStr}%`,
      };
    }
    return fallback;
  }

  // 3. Fixed quantity: remains unchanged
  return fallback;
}
