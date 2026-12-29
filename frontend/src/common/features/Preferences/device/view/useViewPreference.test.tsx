import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import useViewPreference from './useViewPreference';

vi.mock('../../../../../auth/session', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));

const storageKey = 'device-preferences:v1:user-1:view:task-preferences';

describe('useViewPreference', () => {
  beforeEach(() => localStorage.clear());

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
