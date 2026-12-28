import type { PreferenceKey } from '../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import useAccountPreferences from '../useAccountPreferences';

/**
 * Owns a page's account-scoped search text, trimming saved values and persisting edits through useAccountPreferences.
 * @param key - Page preference key.
 * @example useSearchPreference('youth-preferences')
 */
export default function useSearchPreference(key: PreferenceKey) {
  const { value, apply, ready, error, loadError, saveError } = useAccountPreferences({
    key,
    field: 'search',
    rule: normalizeSearch,
  });

  return {
    appliedValue: value,
    apply,
    ready,
    error,
    loadError,
    saveError,
  };
}

/**
 * Keeps trimmed saved search text, or no search when the stored value is not text.
 * @example normalizeSearch('  workshop  ') // 'workshop'
 */
function normalizeSearch(value: unknown): string {
  if (typeof value !== 'string') return '';

  return value.trim();
}
