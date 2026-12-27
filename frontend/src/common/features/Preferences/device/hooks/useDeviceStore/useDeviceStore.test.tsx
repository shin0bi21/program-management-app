import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAuthData, setAuthData } from '../../../../../../auth/storage';
import type { PreferenceKey } from '../../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import useDeviceStore from './useDeviceStore';

describe('useDeviceStore', () => {
  beforeEach(() => {
    localStorage.clear();
    login();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    clearAuthData();
  });

  it('writes and reads one record per user and page', () => {
    const { result, rerender } = setup();
    result.current.write({ view: 'table' });
    expect(JSON.parse(localStorage.getItem(storageKey())!)).toEqual({ view: 'table' });

    rerender({ key: 'hours-preferences' });
    expect(result.current.read()).toBeNull();

    login('user-2');
    rerender({ key: 'task-preferences' });
    expect(result.current.queryKey).toEqual(['device-preference', 'user-2', 'task-preferences']);
    expect(result.current.read()).toBeNull();

    login();
    rerender({ key: 'task-preferences' });
    expect(result.current.read()).toEqual({ view: 'table' });
  });

  it('keeps a record through logout and login', () => {
    setup().result.current.write({ view: 'table' });
    clearAuthData();
    login();

    expect(setup().result.current.read()).toEqual({ view: 'table' });
  });

  it('neither reads nor writes while signed out', () => {
    clearAuthData();
    const { result } = setup();
    result.current.write({ view: 'table' });

    expect(result.current.read()).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('reads malformed JSON as no record', () => {
    localStorage.setItem(storageKey(), 'not-json');

    expect(setup().result.current.read()).toBeNull();
  });

  it('ignores a failed write and reports a failed read', () => {
    const { result } = setup();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Quota exceeded'); });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage blocked'); });

    expect(() => result.current.write({ view: 'table' })).not.toThrow();
    expect(() => result.current.read()).toThrow('Storage blocked');
  });

  it('reloads when another tab changes this record or clears storage', () => {
    const reload = vi.fn();
    const unsubscribe = setup().result.current.subscribe!(reload);

    window.dispatchEvent(new StorageEvent('storage', { key: storageKey('hours-preferences') }));
    expect(reload).not.toHaveBeenCalled();
    window.dispatchEvent(new StorageEvent('storage', { key: storageKey() }));
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(reload).toHaveBeenCalledTimes(2);

    unsubscribe();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(reload).toHaveBeenCalledTimes(2);
  });
});

function login(id = 'user-1') {
  setAuthData('token', { id, firstName: 'Test', lastName: 'User', email: 'test@example.com' });
}

function setup() {
  return renderHook(({ key }: { key: PreferenceKey }) => useDeviceStore(key), {
    initialProps: { key: 'task-preferences' as PreferenceKey },
  });
}

function storageKey(key: PreferenceKey = 'task-preferences', user = 'user-1') {
  return `device-preferences:v1:${user}:${key}`;
}
