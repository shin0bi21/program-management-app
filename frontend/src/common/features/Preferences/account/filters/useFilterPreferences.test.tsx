import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { preferenceList } from '../../preferences.utils';
import { getPreference, setPreference } from '../api/preferences.api';
import useFilterPreferences from './useFilterPreferences';

vi.mock('../api/preferences.api', () => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
const get = vi.mocked(getPreference);
const put = vi.mocked(setPreference);

describe('useFilterPreferences', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    get.mockReset();
    put.mockReset().mockImplementation(async (_key, value) => value);
  });
  afterEach(() => vi.useRealTimers());

  it('repairs saved filters, merges partial category patches, and cleans selections once choices arrive', async () => {
    get.mockResolvedValue({ filters: { statuses: ['active', 'retired'], programIds: ['p1', 'removed'], extra: ['x'] } });
    const { result, rerender } = renderHook(
      ({ availablePrograms }: { availablePrograms?: readonly string[] }) => useFilterPreferences({
        key: 'task-preferences',
        filters: {
          statuses: preferenceList({ allowed: ['active', 'inactive'] }),
          programIds: preferenceList({ available: availablePrograms }),
        },
      }),
      { initialProps: { availablePrograms: undefined as readonly string[] | undefined }, wrapper: createQueryClientWrapper(createTestQueryClient()) },
    );

    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(result.current.values).toEqual({ statuses: ['active'], programIds: ['p1', 'removed'] });
    expect(put).toHaveBeenCalledWith('task-preferences', { filters: { statuses: ['active'], programIds: ['p1', 'removed'] } });

    act(() => result.current.apply({ statuses: ['inactive'] }));
    rerender({ availablePrograms: ['p1'] });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(result.current.values).toEqual({ statuses: ['inactive'], programIds: ['p1'] });
    expect(put).toHaveBeenLastCalledWith('task-preferences', { filters: { statuses: ['inactive'], programIds: ['p1'] } });
  });
});
