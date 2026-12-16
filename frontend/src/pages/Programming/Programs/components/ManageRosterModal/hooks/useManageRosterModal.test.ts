import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setProgramRoster } from '../../../api/programCycleAssignments.api';
import type { ProgramCycleAssignment } from '../../../types';
import { makeYouthProfile } from '../../../../../../tests/factories/youth';
import { makeProgramRosterYouth } from '../../../../../../tests/factories/programRoster';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import useManageRosterModal from './useManageRosterModal';

vi.mock('../../../api/programCycleAssignments.api', () => ({ setProgramRoster: vi.fn() }));

const assignment: ProgramCycleAssignment = {
  programId: 'program-1', program: 'Soft Skills', enrollmentRequired: true,
  cycleId: 'cycle-1', cycle: 'Summer 2026', startsOn: '2026-07-01',
  endsOn: '2026-08-31', state: 'active', minAge: 12, maxAge: 15, enrolledCount: 5,
  uniqueAttendeeCount: 0,
};
const youth = [
  makeProgramRosterYouth({ id: 'youth-1', programCycles: [{ programId: assignment.programId, cycleId: assignment.cycleId, withdrawnOn: null }] }),
  makeProgramRosterYouth({ id: 'youth-2' }),
];

/**
 * Supplies an isolated query cache for one roster workflow test.
 * @example renderHook(useWorkflow, { wrapper: wrapper() })
 */
const wrapper = () => createQueryClientWrapper(createTestQueryClient());

describe('useManageRosterModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(setProgramRoster).mockResolvedValue({ programCycle: assignment, updatedYouth: [] });
  });

  it('keeps checkbox changes local, preserves the draft on refresh, and submits the complete selected set once', async () => {
    const refresh = vi.fn<Parameters<typeof useManageRosterModal>[0]['roster']['refresh']>().mockResolvedValue(undefined);
    const onSuccess = vi.fn<Parameters<typeof useManageRosterModal>[0]['onSuccess']>().mockResolvedValue(undefined);
    const saved = { programCycle: assignment, updatedYouth: [makeYouthProfile({ id: 'youth-2' })] };
    vi.mocked(setProgramRoster).mockResolvedValue(saved);
    const { result, rerender } = renderHook(({ rows }) => useManageRosterModal({ assignment, roster: { youth: rows, refresh }, onSuccess }), {
      initialProps: { rows: youth }, wrapper: wrapper(),
    });
    expect(result.current.draft.youthIds).toEqual(['youth-1']);

    await act(() => result.current.selectYouthIds(['youth-2']));
    rerender({ rows: [...youth] });
    expect(result.current.draft.youthIds).toEqual(['youth-2']);
    expect(setProgramRoster).not.toHaveBeenCalled();

    await act(() => result.current.submit());
    expect(setProgramRoster).toHaveBeenCalledExactlyOnceWith(assignment, { youthIds: ['youth-2'] });
    expect(refresh).toHaveBeenCalledOnce();
    expect(onSuccess).toHaveBeenCalledExactlyOnceWith(saved);
  });

  it('distinguishes a committed save from failed reconciliation', async () => {
    const { result } = renderHook(() => useManageRosterModal({
      assignment, roster: { youth, refresh: vi.fn().mockRejectedValue(new Error('Refresh failed')) }, onSuccess: vi.fn(),
    }), { wrapper: wrapper() });

    await act(() => result.current.submit());
    expect(result.current.statusMessages.error).toBe('Roster saved, but it could not refresh. Reload to see the changes.');
    expect(result.current.submitStatus).toBe('error');
  });
});
