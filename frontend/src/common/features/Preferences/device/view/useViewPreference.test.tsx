import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearAuthData, setAuthData } from '../../../../../auth/storage';
import useViewPreference from './useViewPreference';

const storageKey = 'device-preferences:v1:user-1:view:task-preferences';

describe('useViewPreference', () => {
  beforeEach(() => {
    localStorage.clear();
    setAuthData('token', { id: 'user-1', firstName: 'Test', lastName: 'User', email: 'test@example.com' });
  });
  afterEach(() => {
    localStorage.clear();
    clearAuthData();
  });

  it('persists view changes under the view scope and repairs invalid saved values', () => {
    localStorage.setItem(storageKey, JSON.stringify({ view: 'list' }));
    const { result } = renderHook(() => useViewPreference('task-preferences', 'calendar'));
    expect(result.current.view).toBe('calendar');
    expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual({ view: 'calendar' });

    act(() => result.current.setView('table'));
    expect(result.current.view).toBe('table');
    expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual({ view: 'table' });
  });
});
