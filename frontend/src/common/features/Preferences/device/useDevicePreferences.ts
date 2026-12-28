import { useCallback, useEffect, useRef, useState } from 'react';
import type { PreferenceKey } from '../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import { getUser } from '../../../../auth/storage';
import { normalizePreferences, type InferPreferenceRules, type PreferenceRules } from '../preferences.utils';

type PreferenceUpdate<Preferences> = Partial<Preferences> | ((current: Preferences) => Partial<Preferences>);

interface UseDevicePreferencesOptions<R extends PreferenceRules> {
  /** Sub-record namespace (such as 'table' or 'view') so device consumers do not overwrite each other. */
  scope: string;
  key: PreferenceKey;
  rules: R;
}

interface DevicePreferenceRecord {
  recordId: string;
  value: unknown;
  shouldPersist: boolean;
}

/**
 * Stores one browser-local preference record per signed-in user, scope, and page key.
 * Cleans records through normalizePreferences, persists repairs and edits to localStorage,
 * and reloads on cross-tab changes; signed-out sessions and blocked storage keep edits in memory only.
 * @param options - Storage scope, page preference key, and per-field repair rules.
 * @example useDevicePreferences({ scope: 'view', key: 'session-preferences', rules: { view } })
 */
export default function useDevicePreferences<R extends PreferenceRules>({
  scope,
  key,
  rules,
}: UseDevicePreferencesOptions<R>) {
  // Identity
  const userId = readUserId();
  const recordId = `${userId ?? ''}:${scope}:${key}`;
  const storageKey = userId ? `device-preferences:v1:${recordId}` : null;

  // State
  const [storedRecord, setStoredRecord] = useState<DevicePreferenceRecord>(() => ({
    recordId,
    value: readPreferences(storageKey) ?? null,
    shouldPersist: false,
  }));
  const rawPreferences = storedRecord.recordId === recordId
    ? storedRecord.value
    : readPreferences(storageKey) ?? null;
  const preferences = normalizePreferences(rules, rawPreferences);
  const rulesRef = useRef(rules);

  // Actions
  const applyPreferences = useCallback((update: PreferenceUpdate<InferPreferenceRules<R>>) => {
    setStoredRecord(previous => {
      const base = previous.recordId === recordId ? previous.value : readPreferences(storageKey) ?? null;
      const current = normalizePreferences(rulesRef.current, base);
      const patch = typeof update === 'function' ? update(current) : update;
      const updated = normalizePreferences(rulesRef.current, { ...current, ...patch });
      return { recordId, value: updated, shouldPersist: true };
    });
  }, [recordId, storageKey]);

  // Effects
  useEffect(() => {
    rulesRef.current = rules;
  });

  useEffect(() => {
    if (storedRecord.recordId !== recordId) {
      setStoredRecord({ recordId, value: rawPreferences, shouldPersist: false });
      return;
    }

    const needsRepair = rawPreferences !== null && rawPreferences !== undefined && preferences !== rawPreferences;
    if (storedRecord.shouldPersist || needsRepair) {
      writePreferences(storageKey, preferences);
    }
  }, [preferences, rawPreferences, recordId, storageKey, storedRecord.recordId, storedRecord.shouldPersist]);

  useEffect(() => {
    if (!storageKey) return;

    const onStorage = (event: StorageEvent) => {
      if (event.key !== storageKey && event.key !== null) return;
      const updated = readPreferences(storageKey);
      if (updated !== undefined) {
        setStoredRecord({ recordId, value: updated, shouldPersist: false });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [recordId, storageKey]);

  return { preferences, applyPreferences };
}

// Reads the signed-in user ID for storage isolation, returning null when signed out or blocked.
function readUserId() {
  try {
    const id = getUser()?.id;
    return typeof id === 'string' && id ? id : null;
  } catch {
    return null;
  }
}

// Returns parsed JSON, null when missing/malformed, or undefined when storage access is blocked.
function readPreferences(storageKey: string | null): unknown {
  if (!storageKey) return null;

  let raw: string | null;
  try {
    raw = localStorage.getItem(storageKey);
  } catch {
    return undefined;
  }
  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// Persists JSON when signed in; full or blocked storage keeps edits in memory only.
function writePreferences(storageKey: string | null, value: unknown) {
  if (!storageKey) return;

  try {
    localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    // Edits still work when persistence is unavailable or full.
  }
}
