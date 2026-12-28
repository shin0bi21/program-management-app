import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { getPreference, setPreference } from '../api/preferences.api';
import useSearchPreference from './useSearchPreference';

vi.mock('../api/preferences.api', () => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
const get = vi.mocked(getPreference);
const put = vi.mocked(setPreference);

describe('useSearchPreference', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    get.mockReset();
    put.mockReset().mockImplementation(async (_key, value) => value);
  });
  afterEach(() => vi.useRealTimers());

  it('trims saved search text and persists search-only updates cleanly', async () => {
    get.mockResolvedValue({ search: '  workshop  ' });
    const { result } = renderHook(() => useSearchPreference('task-preferences'), {
      wrapper: createQueryClientWrapper(createTestQueryClient()),
    });

    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(result.current.appliedValue).toBe('workshop');
    expect(put).toHaveBeenCalledWith('task-preferences', { search: 'workshop' });

    act(() => result.current.apply('  mentoring  '));
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(result.current.appliedValue).toBe('mentoring');
    expect(put).toHaveBeenLastCalledWith('task-preferences', { search: 'mentoring' });
  });
});
