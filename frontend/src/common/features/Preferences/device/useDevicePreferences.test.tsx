import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PreferenceKey } from '../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import { preferenceOption } from '../preferences.utils';
import useDevicePreferences from './useDevicePreferences';

const auth = vi.hoisted(() => ({ user: null as { id: string } | null }));
vi.mock('../../../../auth/session', () => ({ useAuth: () => auth }));

describe('useDevicePreferences', () => {
  beforeEach(() => {
    localStorage.clear();
    login();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('restores synchronously, repairs invalid values back to localStorage, and leaves missing records unwritten', () => {
    const empty = setup();
    expect(empty.result.current.preferences).toEqual({ view: 'calendar' });
    expect(localStorage.getItem(storageKey())).toBeNull();

    localStorage.setItem(storageKey(), JSON.stringify({ view: 'invalid', extra: true }));
    const repaired = setup();
    expect(repaired.result.current.preferences).toEqual({ view: 'calendar' });
    expect(JSON.parse(localStorage.getItem(storageKey())!)).toEqual({ view: 'calendar' });
  });

  it('persists edits immediately, merges rapid patches, and keeps applyPreferences stable', () => {
    const { result, rerender } = setup();
    const initialApply = result.current.applyPreferences;

    act(() => {
      result.current.applyPreferences({ view: 'table' });
      result.current.applyPreferences(current => ({ view: current.view === 'table' ? 'calendar' : 'table' }));
    });
    expect(result.current.preferences).toEqual({ view: 'calendar' });
    expect(JSON.parse(localStorage.getItem(storageKey())!)).toEqual({ view: 'calendar' });

    rerender({ key: 'task-preferences', scope: 'view' });
    expect(result.current.applyPreferences).toBe(initialApply);
  });

  it('isolates records by user, scope, and key and keeps them through logout and login', () => {
    const { result, rerender } = setup();
    act(() => result.current.applyPreferences({ view: 'table' }));
    expect(result.current.preferences.view).toBe('table');

    rerender({ key: 'hours-preferences', scope: 'view' });
    expect(result.current.preferences.view).toBe('calendar');

    rerender({ key: 'task-preferences', scope: 'other' });
    expect(result.current.preferences.view).toBe('calendar');

    login('user-2');
    rerender({ key: 'task-preferences', scope: 'view' });
    expect(result.current.preferences.view).toBe('calendar');

    auth.user = null;
    rerender({ key: 'task-preferences', scope: 'view' });
    login('user-1');
    rerender({ key: 'task-preferences', scope: 'view' });
    expect(result.current.preferences.view).toBe('table');
  });

  it('keeps edits in memory while signed out or when storage is malformed or blocked', () => {
    localStorage.setItem(storageKey(), 'not-json');
    expect(setup().result.current.preferences.view).toBe('calendar');

    auth.user = null;
    localStorage.clear();
    const signedOut = setup();
    act(() => signedOut.result.current.applyPreferences({ view: 'table' }));
    expect(signedOut.result.current.preferences.view).toBe('table');
    expect(localStorage.length).toBe(0);

    login();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Quota exceeded'); });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage blocked'); });
    const blocked = setup();
    expect(() => act(() => blocked.result.current.applyPreferences({ view: 'table' }))).not.toThrow();
    expect(blocked.result.current.preferences.view).toBe('table');

    // A blocked storage reload leaves in-memory edits intact.
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: storageKey() })); });
    expect(blocked.result.current.preferences.view).toBe('table');
  });

  it('reloads when another tab changes this record or clears storage', () => {
    const { result } = setup();
    expect(result.current.preferences.view).toBe('calendar');

    localStorage.setItem(storageKey(), JSON.stringify({ view: 'table' }));
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: storageKey('hours-preferences') })); });
    expect(result.current.preferences.view).toBe('calendar');

    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: storageKey() })); });
    expect(result.current.preferences.view).toBe('table');

    localStorage.removeItem(storageKey());
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: null })); });
    expect(result.current.preferences.view).toBe('calendar');
  });
});

function login(id = 'user-1') {
  auth.user = { id };
}

function setup() {
  return renderHook(
    ({ key, scope }: { key: PreferenceKey; scope: string }) => useDevicePreferences({
      scope,
      key,
      rules: { view: preferenceOption({ allowed: ['calendar', 'table'] as const }, 'calendar') },
    }),
    { initialProps: { key: 'task-preferences' as PreferenceKey, scope: 'view' } },
  );
}

function storageKey(key: PreferenceKey = 'task-preferences', scope = 'view', user = 'user-1') {
  return `device-preferences:v1:${user}:${scope}:${key}`;
}
