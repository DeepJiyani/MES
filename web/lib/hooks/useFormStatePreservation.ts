/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  savePreservedFormState,
  getPreservedFormState,
  clearPreservedFormState,
  setNestedValue,
} from '@/lib/utils/form-preservation';

export interface UseFormStatePreservationOptions<T> {
  formKey: string;
  onRestore: (restoredData: T, targetKey?: string, createdEntityId?: string) => void;
}

export function useFormStatePreservation<T = any>({
  formKey,
  onRestore,
}: UseFormStatePreservationOptions<T>) {
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    const createdEntityId = searchParams.get('created_entity_id');
    const targetKey = searchParams.get('target_key');
    const saved = getPreservedFormState<T>(formKey);

    if (saved) {
      const dataCopy = JSON.parse(JSON.stringify(saved.formData));
      const keyToUse = targetKey || saved.targetKey;

      if (createdEntityId && keyToUse) {
        setNestedValue(dataCopy, keyToUse, createdEntityId);
      }

      onRestore(dataCopy, keyToUse, createdEntityId || undefined);
      clearPreservedFormState(formKey);

      // Clean up query parameters in URL without full page reload
      if (createdEntityId || targetKey) {
        const url = new URL(window.location.href);
        url.searchParams.delete('created_entity_id');
        url.searchParams.delete('target_key');
        window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
      }
    }
  }, [formKey, searchParams, onRestore]);

  const navigateToCreate = useCallback(
    (createRoute: string, targetKey: string, currentFormData: T) => {
      savePreservedFormState(formKey, currentFormData, targetKey);
      const currentUrl = window.location.pathname + window.location.search;
      const delim = createRoute.includes('?') ? '&' : '?';
      router.push(
        `${createRoute}${delim}returnUrl=${encodeURIComponent(currentUrl)}&targetKey=${encodeURIComponent(targetKey)}`
      );
    },
    [formKey, router]
  );

  return {
    navigateToCreate,
  };
}
