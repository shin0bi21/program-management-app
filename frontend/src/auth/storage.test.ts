import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getLastAuthPath, rememberAuthPath } from './storage';

describe('auth storage', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('stores the last authenticated path independently for each user', () => {
    rememberAuthPath('user-1', '/programming/sessions?session=session-1');
    rememberAuthPath('user-2', '/settings/account');

    expect(getLastAuthPath('user-1')).toBe('/programming/sessions?session=session-1');
    expect(getLastAuthPath('user-2')).toBe('/settings/account');
  });

  it('falls back when a saved destination is missing or unsafe', () => {
    expect(getLastAuthPath('user-1')).toBe('/settings/account');

    localStorage.setItem('lastAuthPath:user-1', 'https://example.com/steal');
    expect(getLastAuthPath('user-1')).toBe('/settings/account');

    localStorage.setItem('lastAuthPath:user-1', '/login');
    expect(getLastAuthPath('user-1')).toBe('/settings/account');
  });

  it('falls back without throwing when browser storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });

    expect(() => rememberAuthPath('user-1', '/staff/tasks')).not.toThrow();
    expect(getLastAuthPath('user-1')).toBe('/settings/account');
  });
});
