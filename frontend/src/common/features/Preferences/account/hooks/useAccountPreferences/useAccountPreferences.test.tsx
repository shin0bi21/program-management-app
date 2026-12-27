import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import { getPreference, setPreference } from '../../api/preferences.api';
import { preferenceList } from '../../../preferences.utils';
import useAccountPreferences from './useAccountPreferences';

vi.mock('../../api/preferences.api', () => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
const get = vi.mocked(getPreference);
const put = vi.mocked(setPreference);

describe('useAccountPreferences', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    put.mockReset().mockImplementation(async (_key, value) => value);
  });
  afterEach(() => vi.useRealTimers());

  it('repairs saved search and filters and saves the clean record back', async () => {
    get.mockResolvedValue({ search: ' workshop ', filters: { statuses: ['active', 'retired'], removed: ['x'] } });
    const { result } = setup();
    await tick();
    await tick(100);

    const clean = { search: 'workshop', filters: { statuses: ['active'], programIds: [] } };
    expect(result.current.preferences).toEqual(clean);
    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith('task-preferences', clean);
  });

  it('updates only the filter categories a patch names', async () => {
    get.mockResolvedValue({ search: 'kept', filters: { statuses: ['active'], programIds: ['program-1'] } });
    const { result } = setup();
    await tick();

    act(() => result.current.applyPreferences({ filters: { statuses: ['inactive'] } }));
    await tick(100);
    expect(put).toHaveBeenCalledWith('task-preferences', {
      search: 'kept',
      filters: { statuses: ['inactive'], programIds: ['program-1'] },
    });
  });
});

function setup() {
  return renderHook(() => useAccountPreferences({
    key: 'task-preferences',
    filters: {
      statuses: preferenceList({ allowed: ['active', 'inactive'] }),
      programIds: preferenceList(),
    },
  }), { wrapper: createQueryClientWrapper(createTestQueryClient()) });
}

async function tick(ms = 1) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}
