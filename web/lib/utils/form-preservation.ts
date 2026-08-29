/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Utility for preserving form state across navigation to "Add New" entity create pages.
 */

const STORAGE_PREFIX = 'mes_form_preservation_';

export interface PreservedFormState<T = any> {
  formData: T;
  targetKey?: string;
  timestamp: number;
}

/**
 * Saves current form state into sessionStorage.
 */
export function savePreservedFormState<T = any>(formKey: string, formData: T, targetKey?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: PreservedFormState<T> = {
      formData,
      targetKey,
      timestamp: Date.now(),
    };
    sessionStorage.setItem(`${STORAGE_PREFIX}${formKey}`, JSON.stringify(payload));
  } catch (err) {
    console.error('Failed to save preserved form state to sessionStorage:', err);
  }
}

/**
 * Retrieves saved form state from sessionStorage.
 */
export function getPreservedFormState<T = any>(formKey: string): PreservedFormState<T> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${formKey}`);
    if (!raw) return null;
    return JSON.parse(raw) as PreservedFormState<T>;
  } catch (err) {
    console.error('Failed to parse preserved form state from sessionStorage:', err);
    return null;
  }
}

/**
 * Clears saved form state from sessionStorage.
 */
export function clearPreservedFormState(formKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(`${STORAGE_PREFIX}${formKey}`);
  } catch (err) {
    console.error('Failed to clear preserved form state from sessionStorage:', err);
  }
}

/**
 * Helper to set a value at a target key path (supports flat 'quality_id' or nested 'lotRows.0.quality_id').
 */
export function setNestedValue(obj: any, path: string, value: any): any {
  if (!obj || !path) return obj;
  
  // Normalize array indexing like 'lotRows[0].quality_id' to 'lotRows.0.quality_id'
  const normalizedPath = path.replace(/\[(\d+)\]/g, '.$1');
  const segments = normalizedPath.split('.');
  
  let current = obj;
  for (let i = 0; i < segments.length - 1; i++) {
    const segment = segments[i];
    if (current[segment] === undefined || current[segment] === null) {
      // Determine if next segment is numeric index or object key
      const nextSegment = segments[i + 1];
      current[segment] = /^\d+$/.test(nextSegment) ? [] : {};
    }
    current = current[segment];
  }
  
  const lastKey = segments[segments.length - 1];
  current[lastKey] = value;
  return obj;
}
