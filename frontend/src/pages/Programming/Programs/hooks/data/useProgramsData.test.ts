import { getProgramCycleAssignments } from '../../api/programCycleAssignments.api';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getCycleReferences, getProgramReferences } from '../../../../../common/features/referenceData/api/referenceData.api';
import useProgramsData from './useProgramsData';

vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({
  getCycleReferences: vi.fn(),
  getProgramReferences: vi.fn(),
}));

vi.mock('../../api/programCycleAssignments.api', () => ({ getProgramCycleAssignments: vi.fn() }));

const cycle = {
  id: 'cycle-1',
  title: 'Fall 2026',
  startsOn: '2026-09-01',
  endsOn: '2027-01-31',
  state: 'upcoming' as const,
};

describe('useProgramsData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProgramCycleAssignments).mockResolvedValue([]);
    vi.mocked(getProgramReferences).mockResolvedValue([]);
    vi.mocked(getCycleReferences).mockResolvedValue([cycle]);
  });

  it('loads cycles, assigned programs, and scoped assignments', async () => {
    const { result } = renderHook(() => useProgramsData(true), { wrapper: createQueryClientWrapper(createTestQueryClient()) });

    await waitFor(() => expect(result.current.cycleData.data).toEqual([cycle]));
    expect(result.current.cycleData.isLoading).toBe(false);
    expect(getProgramReferences).toHaveBeenCalledWith({ assignedOnly: true }, { signal: expect.any(AbortSignal) });
    expect(getProgramCycleAssignments).toHaveBeenCalledWith(undefined, { includeAllPrograms: true }, { signal: expect.any(AbortSignal) });
  });
});
