import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ProgramCycleAssignment } from '../../../../../../../../backend/src/features/programming/programs/contracts/programCycle.schemas';
import { makeProgramRosterYouth } from '../../../../../../tests/factories/programRoster';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import useManageRosterModal from './useManageRosterModal';

const assignment: ProgramCycleAssignment = {
  programId: 'program-1', program: 'Soft Skills', enrollmentRequired: true,
  cycleId: 'cycle-1', cycle: 'Summer 2026', startsOn: '2026-07-01',
  endsOn: '2026-08-31', status: 'active', minAge: 12, maxAge: 15, enrolledCount: 5,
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
  it('keeps checkbox changes local, preserves the draft on refresh, and hands the complete selected set to the owner once', async () => {
    const onSave = vi.fn<Parameters<typeof useManageRosterModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result, rerender } = renderHook(({ rows }) => useManageRosterModal({ assignment, roster: { youth: rows }, onSave }), {
      initialProps: { rows: youth }, wrapper: wrapper(),
    });
    expect(result.current.draft.youthIds).toEqual(['youth-1']);

    await act(() => result.current.selectYouthIds(['youth-2']));
    rerender({ rows: [...youth] });
    expect(result.current.draft.youthIds).toEqual(['youth-2']);
    expect(onSave).not.toHaveBeenCalled();

    await act(() => result.current.submit());
    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith(['youth-2']));
  });
});
