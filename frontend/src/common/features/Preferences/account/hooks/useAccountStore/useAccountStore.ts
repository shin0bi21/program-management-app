import { useMemo } from 'react';
import type { PreferenceKey, PreferenceValue } from '../../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import type { PreferenceStore } from '../../../usePreferences';
import { getPreference, setPreference } from '../../api/preferences.api';

/**
 * Stores one account preference record through the preferences API, shared across the user's devices.
 * @param key - Preference record to read and save.
 * @example usePreferences({ store: useAccountStore('task-preferences'), rules })
 */
export default function useAccountStore(key: PreferenceKey): PreferenceStore<PreferenceValue> {
  return useMemo(() => ({
    queryKey: ['user-preference', key] as const,
    read: (signal?: AbortSignal) => getPreference(key, { signal }),
    synchronous: false,
    write: (value: PreferenceValue) => setPreference(key, value),
  }), [key]);
}
