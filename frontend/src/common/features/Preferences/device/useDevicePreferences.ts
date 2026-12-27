import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { getUser } from '../../../../auth/storage';
import {
  normalizePreferences,
  type InferPreferenceRules,
  type PreferenceRules,
} from '../preferences';

interface UseDevicePreferencesOptions<F extends PreferenceRules> {
  namespace: string;
  key: string;
  fields: F;
}

/**
 * Restores browser-local preferences isolated by signed-in user, namespace, and key.
 * Malformed or unavailable storage falls back cleanly while keeping in-memory edits usable.
 * @param options - Storage namespace, record key, and field normalization rules.
 * @example useDevicePreferences({ namespace: 'table-preferences', key: 'task-preferences', fields })
 */
export default function useDevicePreferences<F extends PreferenceRules>({
  namespace,
  key,
  fields,
}: UseDevicePreferencesOptions<F>) {
  type Values = InferPreferenceRules<F>;
  const client = useQueryClient();
  const userId = readUserId();
  const storageKey = userId ? `${namespace}:v1:${userId}:${key}` : null;
  const queryKey = useMemo(() => ['device-preference', namespace, userId, key] as const, [key, namespace, userId]);

  const { data } = useQuery<unknown>({
    queryKey,
    queryFn: skipToken,
    initialData: () => {
      try {
        return getDevicePreferences(storageKey);
      } catch {
        return null;
      }
    },
  });
  const preferences = normalizePreferences(fields, data);

  useEffect(() => {
    const restore = () => {
      try {
        client.setQueryData(queryKey, getDevicePreferences(storageKey));
      } catch {
        // Blocked storage must leave this session's in-memory preferences usable.
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) restore();
    };

    restore();
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [client, queryKey, storageKey]);

  const applyPreferences = (update: Partial<Values> | ((current: Values) => Partial<Values>)) => {
    const current = normalizePreferences(fields, client.getQueryData(queryKey));
    const patch = typeof update === 'function' ? update(current) : update;
    const next = normalizePreferences(fields, { ...current, ...patch });
    client.setQueryData(queryKey, next);

    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Edits still work when persistence is unavailable or full.
    }
  };

  return { preferences, applyPreferences };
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
 * Reads untrusted device preference JSON, returning null for missing or malformed data.
 * Storage access failures propagate to the caller's in-memory fallback.
 * @param storageKey - Scoped localStorage key, or null when signed out.
 * @example getDevicePreferences(null) // null
 */
function getDevicePreferences(storageKey: string | null): unknown {
  if (!storageKey) return null;
  const stored = localStorage.getItem(storageKey);
  if (!stored) return null;

  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}
