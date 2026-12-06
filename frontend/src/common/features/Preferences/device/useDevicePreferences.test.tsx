import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../tests/queryClientTestUtils';
import { clearAuthData, setAuthData } from '../../../../auth/storage';
import { getPreference, setPreference } from '../account/api/preferences.api';
import { preferenceIds, preferenceText } from '../preferences';
import useDevicePreferences from './useDevicePreferences';

vi.mock('../account/api/preferences.api', () => ({ getPreference: vi.fn(), setPreference: vi.fn() }));

const defaults = { label: '', selectedIds: [] };

describe('useDevicePreferences', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    login();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('restores browser-local preferences after remount without calling the preference API', async () => {
    const first = setup();
    expect(first.result.current.preferences).toEqual(defaults);
    expect(localStorage.getItem(storageKey())).toBeNull();

    act(() => first.result.current.applyPreferences({ label: 'Pinned', selectedIds: ['a'] }));
    await waitFor(() => expect(first.result.current.preferences).toEqual({ label: 'Pinned', selectedIds: ['a'] }));
    first.unmount();

    const restored = setup();
    expect(restored.result.current.preferences).toEqual({ label: 'Pinned', selectedIds: ['a'] });
    expect(getPreference).not.toHaveBeenCalled();
    expect(setPreference).not.toHaveBeenCalled();
  });

  it('keeps users, namespaces, and keys isolated when scope changes', async () => {
    const { result, rerender } = setup();
    act(() => result.current.applyPreferences({ label: 'First' }));
    await waitFor(() => expect(result.current.preferences.label).toBe('First'));

    rerender({ namespace: 'sidebar', key: 'secondary', allowedIds: ['a', 'b'] });
    expect(result.current.preferences).toEqual(defaults);
    act(() => result.current.applyPreferences({ selectedIds: ['b'] }));
    await waitFor(() => expect(result.current.preferences.selectedIds).toEqual(['b']));

    login('user-2');
    rerender({ namespace: 'sidebar', key: 'main', allowedIds: ['a', 'b'] });
    expect(result.current.preferences).toEqual(defaults);
    act(() => result.current.applyPreferences({ label: 'Other user' }));
    await waitFor(() => expect(result.current.preferences.label).toBe('Other user'));

    login();
    rerender({ namespace: 'sidebar', key: 'main', allowedIds: ['a', 'b'] });
    expect(result.current.preferences).toEqual({ label: 'First', selectedIds: [] });
    expect(JSON.parse(localStorage.getItem(storageKey('user-1', 'sidebar', 'secondary'))!)).toEqual({
      label: '', selectedIds: ['b'],
    });
    expect(JSON.parse(localStorage.getItem(storageKey('user-2'))!)).toEqual({
      label: 'Other user', selectedIds: [],
    });
  });

  it('preserves a user preference through logout and login', async () => {
    const first = setup();
    act(() => first.result.current.applyPreferences({ selectedIds: ['b'] }));
    await waitFor(() => expect(first.result.current.preferences.selectedIds).toEqual(['b']));
    first.unmount();
    clearAuthData();
    first.client.clear();

    login();
    const restored = setup();
    expect(restored.result.current.preferences.selectedIds).toEqual(['b']);
  });

  it.each(['not-json', 'null', '[]', '{"label":42,"selectedIds":"a"}'])(
    'uses defaults for malformed stored JSON %s', stored => {
      localStorage.setItem(storageKey(), stored);
      const { result } = setup();
      expect(result.current.preferences).toEqual(defaults);
    },
  );

  it('keeps edits usable in memory when storage reads or writes fail', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Quota exceeded'); });
    const { result } = setup();

    act(() => result.current.applyPreferences({ label: 'Memory only' }));
    await waitFor(() => expect(result.current.preferences.label).toBe('Memory only'));
    expect(localStorage.getItem(storageKey())).toBeNull();
    expect(setPreference).not.toHaveBeenCalled();

    vi.restoreAllMocks();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage blocked'); });
    const blocked = setup();
    expect(blocked.result.current.preferences).toEqual(defaults);
    act(() => blocked.result.current.applyPreferences({ selectedIds: ['a'] }));
    await waitFor(() => expect(blocked.result.current.preferences.selectedIds).toEqual(['a']));
  });

  it('updates from another tab and resets when that tab clears storage', async () => {
    const { result } = setup();
    const next = { label: 'Synced', selectedIds: ['b'] };
    act(() => {
      localStorage.setItem(storageKey(), JSON.stringify(next));
      window.dispatchEvent(new StorageEvent('storage', { key: storageKey() }));
    });
    await waitFor(() => expect(result.current.preferences).toEqual(next));

    act(() => {
      localStorage.removeItem(storageKey());
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });
    await waitFor(() => expect(result.current.preferences).toEqual(defaults));
  });
});

function login(id = 'user-1') {
  setAuthData('token', { id, firstName: 'Test', lastName: 'User', email: 'test@example.com' });
}

function setup(options: { namespace: string; key: string; allowedIds?: readonly string[] } = {
  namespace: 'sidebar', key: 'main', allowedIds: ['a', 'b'],
}) {
  const client = createTestQueryClient();
  const hook = renderHook(({ namespace, key, allowedIds }) => useDevicePreferences({
    namespace,
    key,
    fields: {
      label: preferenceText(),
      selectedIds: preferenceIds(allowedIds),
    },
  }), {
    initialProps: options,
    wrapper: createQueryClientWrapper(client),
  });
  return { ...hook, client };
}

function storageKey(user = 'user-1', namespace = 'sidebar', key = 'main') {
  return `${namespace}:v1:${user}:${key}`;
}
