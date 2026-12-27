import { hashKey, skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import {
  normalizePreferences,
  type InferPreferenceRules,
  type PreferenceRules,
} from './preferences.utils';
import useSaveQueue from './hooks/useSaveQueue/useSaveQueue';

/**
 * Where one preference record is read from and saved to; the account and device stores differ only here.
 * Every other step (caching, repair, merging edits, save timing, readiness, and saving back) belongs to usePreferences.
 */
export interface PreferenceStore<T = unknown> {
  /** Cache key for this record; a new key switches to a separate record. */
  queryKey: readonly unknown[];
  /**
   * Reads the raw stored record, or null when none is saved.
   * Synchronous stores return it directly and may throw when storage is blocked; others return a promise.
   */
  read: (signal?: AbortSignal) => unknown;
  /** Whether read returns the record directly, so it is available on the first render. */
  synchronous: boolean;
  /**
   * Persists a record. usePreferences decides when, so each call is one save of the newest value.
   * Reports failure by throwing or returning a rejected promise.
   */
  write(value: T): unknown;
  /** Calls reload when the record changes outside this page, such as in another tab. */
  subscribe?: (reload: () => void) => () => void;
}

type PreferenceUpdate<V> = Partial<V> | ((current: V) => Partial<V>);

interface UsePreferencesOptions<R extends PreferenceRules> {
  store: PreferenceStore<InferPreferenceRules<R>>;
  rules: R;
  /** Delays restoration while the choices the rules depend on are still loading. */
  waiting?: boolean;
}

/**
 * Restores one preference record from its store, repairs it with its rules, and saves edits back.
 * A stored record that needed repair is saved back once restoration settles, so invalid values are cleaned at
 * the source instead of on every visit. A missing or unreadable record uses defaults without writing until edited.
 * @param options - Store, one repair rule per field, and whether the rules' choices are still loading.
 * @example usePreferences({ store: useDeviceStore(key), rules: { view: preferenceOption({ allowed: views }, 'calendar') } })
 */
export default function usePreferences<R extends PreferenceRules>({
  store,
  rules,
  waiting = false,
}: UsePreferencesOptions<R>) {
  type Values = InferPreferenceRules<R>;
  const client = useQueryClient();
  const { queryKey, read, synchronous, write, subscribe } = store;

  // Read: the query cache holds the raw stored record; edits replace it directly.
  const stored = useQuery<unknown>({
    queryKey,
    queryFn: synchronous ? skipToken : ({ signal }) => read(signal),
    initialData: synchronous ? () => readOrNull(read) : undefined,
    // This session's edits own the cache; a background read must not replace them.
    staleTime: Infinity,
  });

  // Repair: unchanged records keep their identity, so preferences only change when a value does.
  const preferences = normalizePreferences(rules, stored.data);
  const loaded = !waiting && !stored.isLoading;

  // Readiness latches once per record, so a later dependency reload does not hide the page again.
  const record = hashKey(queryKey);
  const [restored, setRestored] = useState<{ record: string; loadError: string | null } | null>(null);
  const ready = restored?.record === record;
  useEffect(() => {
    if (loaded && !ready) setRestored({ record, loadError: readErrorMessage(stored.error) });
  }, [loaded, ready, record, stored.error]);

  // Cache: an edit cancels a pending read so the response cannot replace it.
  const cachePreferences = useCallback((value: Values) => {
    void client.cancelQueries({ queryKey, exact: true });
    client.setQueryData(queryKey, value);
  }, [client, queryKey]);

  // Save: cache now, then persist through the store after edits settle.
  const { save, saveError } = useSaveQueue(record, write);
  const savePreferences = useCallback((value: Values) => {
    cachePreferences(value);
    save(value);
  }, [cachePreferences, save]);

  // Edit: merge a patch into the latest cached record, repair the result, and save it.
  const applyPreferences = useCallback((update: PreferenceUpdate<Values>) => {
    const current = normalizePreferences(rules, client.getQueryData(queryKey));
    const patch = typeof update === 'function' ? update(current) : update;
    savePreferences(normalizePreferences(rules, { ...current, ...patch }));
  }, [client, queryKey, rules, savePreferences]);

  // Clean up: save a repaired record back to its store; a missing record only caches its defaults.
  useEffect(() => {
    if (!loaded || preferences === stored.data) return;

    const missing = stored.data === null || stored.data === undefined;
    if (missing) cachePreferences(preferences);
    else savePreferences(preferences);
  }, [cachePreferences, loaded, preferences, savePreferences, stored.data]);

  // Reload: take changes made outside this page; a blocked read keeps this session's values.
  useEffect(() => {
    if (!subscribe) return;

    const reload = () => {
      try {
        client.setQueryData(queryKey, read());
      } catch {
        // Blocked storage leaves this session's in-memory preferences usable.
      }
    };
    reload();
    return subscribe(reload);
  }, [client, queryKey, read, subscribe]);

  const loadError = ready ? restored.loadError : null;
  return { preferences, applyPreferences, ready, error: saveError ?? loadError, loadError, saveError };
}

/**
 * Reads a synchronous store for the first render, using no record when storage is blocked.
 * @example readOrNull(() => { throw new Error('blocked'); }) // null
 */
function readOrNull(read: () => unknown): unknown {
  try {
    return read();
  } catch {
    return null;
  }
}

/**
 * Describes a failed first read for the page, or null when it succeeded.
 * @example readErrorMessage(new Error('offline')) // 'offline'
 */
function readErrorMessage(error: unknown): string | null {
  if (error instanceof Error) return error.message;

  return error ? 'Could not load saved preferences' : null;
}
