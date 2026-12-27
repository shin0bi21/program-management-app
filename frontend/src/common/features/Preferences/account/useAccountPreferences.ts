import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PreferenceKey, PreferenceValue } from '../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import { isPreferenceObject } from '../preferences.utils';
import { getPreference, setPreference } from './api/preferences.api';

const SAVE_DELAY_MS = 100;

type FieldUpdate<V> = V | ((current: V) => V);

interface UseAccountPreferencesOptions<K extends keyof PreferenceValue, V extends NonNullable<PreferenceValue[K]>> {
  key: PreferenceKey;
  /** Field owned by this consumer within the page's account preference record, such as 'search' or 'filters'. */
  field: K;
  /** Normalizes the untrusted stored field value into a clean value of type V. */
  rule: (value: unknown) => V;
  /** Delays restoration while the choices the rule depends on are still loading. */
  waiting?: boolean;
}

interface PendingSave {
  timer: ReturnType<typeof setTimeout>;
  flush: () => void;
}

// Shared per-key debounce timers collapse simultaneous field repairs or edits on the same page into one PUT.
const pendingSaves = new Map<PreferenceKey, PendingSave>();

/**
 * Restores and persists one field slice of a user's account preference record via the preferences API.
 * Sibling slices on the same key share one React Query cache entry (one GET) and one per-key mutation scope
 * and 100ms debounce timer (one serialized PUT) without overwriting each other's fields.
 * @param options - Preference key, owned field name, normalization rule, and dependency readiness flag.
 * @example useAccountPreferences({ key: 'youth-preferences', field: 'search', rule: normalizeSearch })
 */
export default function useAccountPreferences<
  K extends keyof PreferenceValue,
  V extends NonNullable<PreferenceValue[K]>,
>({
  key,
  field,
  rule,
  waiting = false,
}: UseAccountPreferencesOptions<K, V>) {
  // Identity
  const client = useQueryClient();
  const queryKey = useMemo(() => ['user-preference', key] as const, [key]);

  // State
  const stored = useQuery<unknown>({
    queryKey,
    queryFn: ({ signal }) => getPreference(key, { signal }),
    // This session's edits own the cache; a background read must not replace them.
    staleTime: Infinity,
  });
  const storedRecord = isPreferenceObject(stored.data) ? stored.data : null;
  const rawField = storedRecord?.[field];
  const value = rule(rawField);
  const loaded = !waiting && !stored.isLoading;

  const [restored, setRestored] = useState<{ key: PreferenceKey; loadError: string | null } | null>(null);
  const ready = restored?.key === key;
  const ruleRef = useRef(rule);

  const {
    mutate: persistPreference,
    reset: resetSaveError,
    error: mutationError,
    variables: savedVariables,
  } = useMutation({
    scope: { id: `user-preference:${key}` },
    mutationFn: ({ targetKey, payload }: { targetKey: PreferenceKey; payload: PreferenceValue }) => (
      setPreference(targetKey, payload)
    ),
  });

  // Actions
  const saveField = useCallback((updated: V) => {
    const cached = client.getQueryData(queryKey);
    const latestRecord = isPreferenceObject(cached) ? cached : {};
    const nextRecord = { ...latestRecord, [field]: updated } as PreferenceValue;
    void client.cancelQueries({ queryKey, exact: true });
    client.setQueryData(queryKey, nextRecord);
    resetSaveError();

    const flush = () => {
      const latest = client.getQueryData<PreferenceValue>(queryKey);
      if (latest) persistPreference({ targetKey: key, payload: latest });
    };
    schedulePendingSave(key, flush);
  }, [client, field, key, persistPreference, queryKey, resetSaveError]);

  const apply = useCallback((update: FieldUpdate<V>) => {
    const cached = client.getQueryData(queryKey);
    const latestRecord = isPreferenceObject(cached) ? cached : null;
    const current = ruleRef.current(latestRecord?.[field]);
    const updated = typeof update === 'function' ? (update as (current: V) => V)(current) : update;
    saveField(ruleRef.current(updated));
  }, [client, field, queryKey, saveField]);

  // Effects
  useEffect(() => {
    ruleRef.current = rule;
  });

  useEffect(() => {
    if (loaded && !ready) setRestored({ key, loadError: readErrorMessage(stored.error) });
  }, [key, loaded, ready, stored.error]);

  useEffect(() => {
    if (!loaded || rawField === undefined || value === rawField) return;
    saveField(value);
  }, [loaded, rawField, saveField, value]);

  useEffect(() => () => flushPendingSave(key), [key]);

  // Return
  const loadError = restored?.key === key ? restored.loadError : null;
  const saveError = savedVariables?.targetKey === key
    && savedVariables.payload === client.getQueryData(queryKey)
    && mutationError
    ? saveErrorMessage(mutationError)
    : null;
  return { value, apply, ready, error: saveError ?? loadError, loadError, saveError };
}

// Replaces any pending debounce timer for a key with a fresh 100ms timer.
function schedulePendingSave(key: PreferenceKey, flush: () => void) {
  const existing = pendingSaves.get(key);
  if (existing) clearTimeout(existing.timer);

  const timer = setTimeout(() => {
    pendingSaves.delete(key);
    flush();
  }, SAVE_DELAY_MS);
  pendingSaves.set(key, { timer, flush });
}

// Flushes any waiting debounced edit for a key immediately on switch or unmount.
function flushPendingSave(key: PreferenceKey) {
  const pending = pendingSaves.get(key);
  if (!pending) return;

  clearTimeout(pending.timer);
  pendingSaves.delete(key);
  pending.flush();
}

function readErrorMessage(error: unknown): string | null {
  if (error instanceof Error) return error.message;

  return error ? 'Could not load saved preferences' : null;
}

function saveErrorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : 'Could not save preferences';
}
