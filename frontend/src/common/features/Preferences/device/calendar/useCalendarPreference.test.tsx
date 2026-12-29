import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import useCalendarPreference from './useCalendarPreference';

vi.mock('../../../../../auth/session', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));

const storageKey = 'device-preferences:v1:user-1:calendar:task-preferences';

describe('useCalendarPreference', () => {
  beforeEach(() => localStorage.clear());

  it('saves a position and restores it on the next mount', () => {
    const { result, unmount } = renderHook(() => useCalendarPreference('task-preferences'));
    expect(result.current.position).toBeNull();

    act(() => result.current.setPosition({ date: '2026-02-28', offset: 24 }));
    unmount();

    const remounted = renderHook(() => useCalendarPreference('task-preferences'));
    expect(remounted.result.current.position).toEqual({ date: '2026-02-28', offset: 24 });
  });

  it.each([
    ['an invalid date', { date: '2026-02-30', offset: 12 }],
    ['a negative offset', { date: '2026-02-28', offset: -1 }],
    ['a missing offset', { date: '2026-02-28' }],
  ])('ignores a saved position with %s', (_case, position) => {
    localStorage.setItem(storageKey, JSON.stringify({ position }));

    const { result } = renderHook(() => useCalendarPreference('task-preferences'));

    expect(result.current.position).toBeNull();
  });
});
