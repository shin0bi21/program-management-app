import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getCycleReferences } from '../../../../../common/features/referenceData/api/referenceData.api';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { getSessionReferenceData } from '../../api/sessions.api';
import useSessionReferenceData from './useSessionReferenceData';

vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({ getCycleReferences: vi.fn() }));
vi.mock('../../api/sessions.api', () => ({ getSessionReferenceData: vi.fn() }));

const cycles = [{
  id: 'cycle-1', title: 'Summer', startsOn: '2026-07-01', endsOn: '2026-09-01', state: 'active' as const,
}];

describe('useSessionReferenceData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCycleReferences).mockResolvedValue(cycles);
    vi.mocked(getSessionReferenceData).mockResolvedValue({
      programs: [],
      sessionTypes: [{ id: 'Regular', name: 'Regular' }],
    });
  });

  it('composes session-owned options with shared cycles', async () => {
    const { result } = renderHook(() => useSessionReferenceData(), {
      wrapper: createQueryClientWrapper(createTestQueryClient()),
    });

    await waitFor(() => expect(result.current.sessionOptions.data?.sessionTypes).toEqual([
      { id: 'Regular', name: 'Regular' },
    ]));
    expect(result.current.cycles.data).toEqual(cycles);
    expect(result.current.sessionOptions.error).toBeNull();
    expect(getSessionReferenceData).toHaveBeenCalledWith({ signal: expect.any(AbortSignal) });
  });

  it('keeps cycle failures separate from successfully loaded session options', async () => {
    vi.mocked(getCycleReferences).mockRejectedValue(new Error('Cycles unavailable'));
    const { result } = renderHook(() => useSessionReferenceData(), {
      wrapper: createQueryClientWrapper(createTestQueryClient()),
    });

    await waitFor(() => expect(result.current.cycles.error).toBeInstanceOf(Error));
    expect(result.current.sessionOptions.data?.sessionTypes).toEqual([{ id: 'Regular', name: 'Regular' }]);
    expect(result.current.sessionOptions.isLoading).toBe(false);
    expect(result.current.sessionOptions.error).toBeNull();
  });
});
