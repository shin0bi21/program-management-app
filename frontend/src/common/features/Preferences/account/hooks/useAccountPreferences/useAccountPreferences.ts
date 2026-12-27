import { useCallback } from 'react';
import type { PreferenceKey } from '../../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import usePreferences from '../../../usePreferences';
import { normalizePreferences, type InferPreferenceRules } from '../../../preferences.utils';
import useAccountStore from '../useAccountStore/useAccountStore';

/** Account filters are saved as lists, which is the shape the preference contract stores. */
type AccountFilterRules = Record<string, (value: unknown) => string[]>;

interface UseAccountPreferencesOptions<F extends AccountFilterRules> {
  key: PreferenceKey;
  filters: F;
  waiting?: boolean;
}

interface AccountPreferencePatch<Filters> {
  search?: string;
  filters?: Partial<Filters>;
}

/**
 * Restores and persists account-scoped search and filter preferences for a page.
 * A filter patch updates only the categories it names; search and other categories keep their values.
 * @param options - Preference key, filter normalization rules, and dependency readiness flag.
 * @example useAccountPreferences({ key: 'youth-preferences', filters: { programIds: preferenceList({ available: ids }) } })
 */
export default function useAccountPreferences<F extends AccountFilterRules>({
  key,
  filters,
  waiting = false,
}: UseAccountPreferencesOptions<F>) {
  const { applyPreferences, ...state } = usePreferences({
    store: useAccountStore(key),
    waiting,
    rules: {
      search: normalizeSearch,
      filters: (value: unknown) => normalizePreferences(filters, value),
    },
  });

  const applyAccountPreferences = useCallback((patch: AccountPreferencePatch<InferPreferenceRules<F>>) => {
    applyPreferences(current => ({
      ...patch,
      filters: patch.filters ? { ...current.filters, ...patch.filters } : current.filters,
    }));
  }, [applyPreferences]);

  return { ...state, applyPreferences: applyAccountPreferences };
}

/**
 * Keeps trimmed saved search text, or no search when the stored value is not text.
 * @example normalizeSearch('  workshop  ') // 'workshop'
 */
function normalizeSearch(value: unknown): string {
  if (typeof value !== 'string') return '';

  return value.trim();
}
