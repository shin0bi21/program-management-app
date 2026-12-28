import { useCallback } from 'react';
import type { PreferenceKey } from '../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import { normalizePreferences, type InferPreferenceRules } from '../../preferences.utils';
import useAccountPreferences from '../useAccountPreferences';

/** Account filters are saved as lists, which is the shape the preference contract stores. */
type AccountFilterRules = Record<string, (value: unknown) => string[]>;

interface UseFilterPreferencesOptions<F extends AccountFilterRules> {
  key: PreferenceKey;
  filters: F;
  /** Delays restoration while the choices the filter rules depend on are still loading. */
  waiting?: boolean;
}

/**
 * Owns a page's account-scoped filter selections, delegating API persistence to useAccountPreferences.
 * A patch updates only the filter categories it names while keeping sibling categories intact.
 * @param options - Preference key, per-category normalization rules, and dependency readiness flag.
 * @example useFilterPreferences({ key: 'youth-preferences', filters: { programIds: preferenceList({ available: ids }) } })
 */
export default function useFilterPreferences<F extends AccountFilterRules>({
  key,
  filters,
  waiting = false,
}: UseFilterPreferencesOptions<F>) {
  type Values = InferPreferenceRules<F>;
  const { value, apply, ready, error, loadError, saveError } = useAccountPreferences({
    key,
    field: 'filters',
    waiting,
    rule: (stored: unknown) => normalizePreferences(filters, stored),
  });

  const applyFilters = useCallback((patch: Partial<Values>) => {
    apply(current => ({ ...current, ...patch }));
  }, [apply]);

  return {
    values: value,
    apply: applyFilters,
    ready,
    error,
    loadError,
    saveError,
  };
}
