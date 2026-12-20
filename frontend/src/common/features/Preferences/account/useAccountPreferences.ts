import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getPreference, setPreference } from './api/preferences.api';
import type { PreferenceKey } from '../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import {
  equalPreferenceValues,
  isPreferenceObject,
  normalizePreferences,
  preferenceText,
  type InferPreferenceRules,
} from '../preferences';

interface SaveQueue<T> {
  key: PreferenceKey;
  timer: number | null;
  latest: T | null;
  pending: T | null;
  saving: boolean;
}

/** Account filters are saved as lists, which is the shape the preference contract stores. */
type AccountFilterRules = Record<string, (value: unknown) => string[]>;

interface UseAccountPreferencesOptions<F extends AccountFilterRules> {
  key: PreferenceKey;
  filters: F;
  waiting?: boolean;
}

interface SavedAccountPreferences<Filters> {
  search: string;
  filters: Filters;
}

interface AccountPreferencePatch<Filters> {
  search?: string;
  filters?: Partial<Filters>;
}

const normalizeSearch = preferenceText();

function normalizeAccountPreferences<F extends AccountFilterRules>(
  filters: F,
  stored: unknown,
) {
  const source = isPreferenceObject(stored) ? stored : {};
  const record: SavedAccountPreferences<InferPreferenceRules<F>> = {
    search: normalizeSearch(source.search),
    filters: normalizePreferences(filters, source.filters),
  };

  return equalPreferenceValues(stored, record)
    ? stored as SavedAccountPreferences<InferPreferenceRules<F>>
    : record;
}

/**
 * Restores and persists account-scoped search and filter preferences for a page.
 * @param options - Preference key, filter normalization rules, and dependency readiness flag.
 * @example useAccountPreferences({ key: 'youth-profile-filters', filters: { programIds: preferenceIds(ids) } })
 */
export default function useAccountPreferences<F extends AccountFilterRules>({
  key,
  filters,
  waiting = false,
}: UseAccountPreferencesOptions<F>) {
  type Filters = InferPreferenceRules<F>;
  type Saved = SavedAccountPreferences<Filters>;
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => ['user-preference', key] as const, [key]);
  const queue = useMemo<SaveQueue<Saved>>(() => ({ key, timer: null, latest: null, pending: null, saving: false }), [key]);
  const [restoration, setRestoration] = useState<{ key: PreferenceKey; error: string | null } | null>(null);
  const [saveErrors, setSaveErrors] = useState<Partial<Record<PreferenceKey, string | null>>>({});
  const ready = restoration?.key === key;

  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => getPreference(key, { signal }),
    // The cache owns edits for this session; a background GET must not replace them.
    staleTime: Infinity,
  });
  const preferences = normalizeAccountPreferences(filters, query.data);

  const flush = useCallback(async () => {
    if (queue.saving) return;
    queue.saving = true;

    while (queue.pending !== null) {
      const value = queue.pending;
      queue.pending = null;

      try {
        await setPreference(queue.key, value);
        if (queue.latest === value) setSaveErrors(current => ({ ...current, [key]: null }));
      } catch (cause) {
        if (queue.latest === value) {
          const message = cause instanceof Error ? cause.message : 'Could not save preferences';
          setSaveErrors(current => ({ ...current, [key]: message }));
        }
      }
    }

    queue.saving = false;
  }, [key, queue]);

  const save = useCallback((value: Saved) => {
    void queryClient.cancelQueries({ queryKey, exact: true });
    queryClient.setQueryData(queryKey, value);
    setSaveErrors(current => ({ ...current, [key]: null }));
    queue.latest = value;

    if (queue.timer !== null) window.clearTimeout(queue.timer);
    queue.timer = window.setTimeout(() => {
      queue.timer = null;
      queue.pending = queue.latest;
      void flush();
    }, 250);
  }, [flush, key, queryClient, queryKey, queue]);

  const applyPreferences = useCallback((patch: AccountPreferencePatch<Filters>) => {
    const current = normalizeAccountPreferences(filters, queryClient.getQueryData(queryKey));
    const next = {
      ...current,
      ...patch,
      filters: patch.filters ? { ...current.filters, ...patch.filters } : current.filters,
    };
    save(normalizeAccountPreferences(filters, next));
  }, [filters, queryClient, queryKey, save]);

  useEffect(() => {
    if (waiting || query.isLoading) return;

    if (!ready) {
      const error = query.error instanceof Error ? query.error.message : query.error ? 'Could not load saved preferences' : null;
      setRestoration({ key, error });
    }

    if (preferences === query.data) return;
    if (query.data !== null && query.data !== undefined) {
      save(preferences);
    } else {
      // Missing or unreadable preferences establish defaults locally; loading alone does not create a record.
      void queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData(queryKey, preferences);
    }
  }, [key, preferences, query.data, query.error, query.isLoading, queryClient, queryKey, ready, save, waiting]);

  useEffect(() => () => {
    if (queue.timer === null) return;
    window.clearTimeout(queue.timer);
    queue.timer = null;
    queue.pending = queue.latest;
    void flush();
  }, [flush, queue]);

  const loadError = ready ? restoration.error : null;
  const saveError = saveErrors[key] ?? null;
  return { preferences, applyPreferences, ready, error: saveError ?? loadError, loadError, saveError };
}
