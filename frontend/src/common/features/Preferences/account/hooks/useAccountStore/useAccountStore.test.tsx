import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getPreference, setPreference } from '../../api/preferences.api';
import useAccountStore from './useAccountStore';

vi.mock('../../api/preferences.api', () => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
const get = vi.mocked(getPreference);
const put = vi.mocked(setPreference);

describe('useAccountStore', () => {
  beforeEach(() => {
    get.mockReset().mockResolvedValue(null);
    put.mockReset().mockImplementation(async (_key, value) => value);
  });

  it('reads and writes its own preference record through the API', async () => {
    const { result } = renderHook(() => useAccountStore('task-preferences'));
    const signal = new AbortController().signal;
    await result.current.read(signal);
    await result.current.write({ search: 'saved', filters: {} });

    expect(result.current.queryKey).toEqual(['user-preference', 'task-preferences']);
    expect(get).toHaveBeenCalledWith('task-preferences', { signal });
    expect(put).toHaveBeenCalledWith('task-preferences', { search: 'saved', filters: {} });
  });

  it('keeps one store per key', () => {
    const { result, rerender } = renderHook(({ key }) => useAccountStore(key), {
      initialProps: { key: 'task-preferences' as const },
    });
    const first = result.current;
    rerender({ key: 'task-preferences' });

    expect(result.current).toBe(first);
  });
});
