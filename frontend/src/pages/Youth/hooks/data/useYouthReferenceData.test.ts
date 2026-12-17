import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../tests/queryClientTestUtils';
import { getCycleReferences, getProgramReferences, getSchoolReferences } from '../../../../common/features/referenceData/api/referenceData.api';
import useYouthReferenceData from './useYouthReferenceData';

vi.mock('../../../../common/features/referenceData/api/referenceData.api', () => ({ getCycleReferences: vi.fn(), getProgramReferences: vi.fn(), getSchoolReferences: vi.fn() }));

describe('useYouthReferenceData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProgramReferences).mockResolvedValue([]);
    vi.mocked(getSchoolReferences).mockResolvedValue([]);
  });

  it('loads policy-scoped programs alongside cycles and schools', async () => {
    const cycles = [{
      id: 'cycle-1', title: 'Summer 2026', startsOn: '2026-07-01', endsOn: '2026-09-01', status: 'active' as const,
    }];
    vi.mocked(getCycleReferences).mockResolvedValue(cycles);
    const { result } = renderHook(() => useYouthReferenceData(), {
      wrapper: createQueryClientWrapper(createTestQueryClient()),
    });

    await waitFor(() => expect(result.current.cycleData.data).toEqual(cycles));
    expect(getProgramReferences).toHaveBeenCalledWith({ assignedOnly: true }, { signal: expect.any(AbortSignal) });
    expect(getCycleReferences).toHaveBeenCalledWith({ signal: expect.any(AbortSignal) });
  });
});
