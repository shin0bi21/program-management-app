import { useMemo } from 'react';
import type { PreferenceKey } from '../../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import { getUser } from '../../../../../../auth/storage';
import type { PreferenceStore } from '../../../usePreferences';

/**
 * Stores one browser-local preference record per page, isolated by signed-in user.
 * Records survive reloads and logout; signed-out sessions and blocked storage keep edits in memory only.
 * Another tab's change or clear reloads the record.
 * @param key - Page the record belongs to.
 * @example usePreferences({ store: useDeviceStore('hours-preferences'), rules })
 */
export default function useDeviceStore(key: PreferenceKey): PreferenceStore {
  const userId = readUserId();

  return useMemo(() => {
    const storageKey = userId ? `device-preferences:v1:${userId}:${key}` : null;

    return {
      queryKey: ['device-preference', userId, key] as const,
      read: () => readStoredRecord(storageKey),
      synchronous: true,
      write: (value: unknown) => writeStoredRecord(storageKey, value),
      subscribe: (reload: () => void) => subscribeToRecord(storageKey, reload),
    };
  }, [key, userId]);
}

/**
 * Reads the signed-in user's storage scope, returning null for missing or invalid identity.
 * @example readUserId() // 'user-1' when that user is signed in.
 */
function readUserId() {
  try {
    const id = getUser()?.id;
    return typeof id === 'string' && id ? id : null;
  } catch {
    return null;
  }
}

/**
 * Reads untrusted stored JSON, returning null when signed out or when the record is missing or malformed.
 * Storage access failures propagate so the caller keeps its in-memory preferences.
 * @param storageKey - Scoped localStorage key, or null when signed out.
 * @example readStoredRecord(null) // null
 */
function readStoredRecord(storageKey: string | null): unknown {
  if (!storageKey) return null;
  const stored = localStorage.getItem(storageKey);
  if (!stored) return null;

  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

/**
 * Saves a record as JSON; signed-out sessions and full or blocked storage keep the edit in memory only.
 * @param storageKey - Scoped localStorage key, or null when signed out.
 * @example writeStoredRecord('device-preferences:v1:user-1:hours-preferences', { view: 'table' })
 */
function writeStoredRecord(storageKey: string | null, value: unknown) {
  if (!storageKey) return;

  try {
    localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    // Edits still work when persistence is unavailable or full.
  }
}

/**
 * Calls reload when another tab changes this record or clears storage.
 * @param storageKey - Scoped localStorage key, or null when signed out.
 * @param reload - Rereads the record.
 * @example const stop = subscribeToRecord(storageKey, reload)
 */
function subscribeToRecord(storageKey: string | null, reload: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) reload();
  };
  window.addEventListener('storage', onStorage);

  return () => window.removeEventListener('storage', onStorage);
}
