import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getCycleReferences } from '../../../../../common/features/referenceData/api/referenceData.api';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { getSessionReferenceData } from '../../api/sessions.api';
import useSessionReferenceData from './useSessionReferenceData';

vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({ getCycleReferences: vi.fn() }));
vi.mock('../../api/sessions.api', () => ({ getSessionReferenceData: vi.fn() }));

const cycles = [{
  id: 'cycle-1', title: 'Summer', startsOn: '2026-07-01', endsOn: '2026-09-01', status: 'active' as const,
}];

describe('useSessionReferenceData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCycleReferences).mockResolvedValue(cycles);
    vi.mocked(getSessionReferenceData).mockResolvedValue({
      programs: [],
      sessionTypes: [{ id: 'Regular', name: 'Regular' }],
      statuses: [{ id: 'upcoming', name: 'Upcoming' }],
    });
  });

  it('composes session-owned options with shared cycles', async () => {
    const { result } = renderHook(() => useSessionReferenceData(), {
      wrapper: createQueryClientWrapper(createTestQueryClient()),
    });

    await waitFor(() => expect(result.current.sessionData.data?.sessionTypes).toEqual([
      { id: 'Regular', name: 'Regular' },
    ]));
    expect(result.current.cycleData.data).toEqual(cycles);
    expect(result.current.sessionData.error).toBeNull();
    expect(getSessionReferenceData).toHaveBeenCalledWith({ signal: expect.any(AbortSignal) });
  });

  it('keeps cycle failures separate from successfully loaded session options', async () => {
    vi.mocked(getCycleReferences).mockRejectedValue(new Error('Cycles unavailable'));
    const { result } = renderHook(() => useSessionReferenceData(), {
      wrapper: createQueryClientWrapper(createTestQueryClient()),
    });

    await waitFor(() => expect(result.current.cycleData.error).toBeInstanceOf(Error));
    expect(result.current.sessionData.data?.sessionTypes).toEqual([{ id: 'Regular', name: 'Regular' }]);
    expect(result.current.sessionData.isLoading).toBe(false);
    expect(result.current.sessionData.error).toBeNull();
  });
});
