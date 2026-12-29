import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ProgramCycleAssignment } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import { makeProgramEnrollmentYouth } from '../../../../../../tests/factories/programEnrollments';
import useManageEnrollmentsModal from './useManageEnrollmentsModal';

const assignment: ProgramCycleAssignment = {
  programId: 'program-1', program: 'Soft Skills', enrollmentRequired: true,
  cycleId: 'cycle-1', cycle: 'Summer 2026', startsOn: '2026-07-01',
  endsOn: '2026-08-31', status: 'active', minAge: 12, maxAge: 15, enrolledCount: 5,
  uniqueAttendeeCount: 0,
};
const youth = [
  makeProgramEnrollmentYouth({ id: 'youth-1', programCycles: [{ programId: assignment.programId, cycleId: assignment.cycleId, withdrawnOn: null }] }),
  makeProgramEnrollmentYouth({ id: 'youth-2' }),
];

describe('useManageEnrollmentsModal', () => {
  it('keeps checkbox changes local, preserves the draft on refresh, and hands the complete selected set to the owner once', async () => {
    const onSave = vi.fn<(input: { youthIds: string[] }) => void>();
    const { result, rerender } = renderHook(({ rows }) => useManageEnrollmentsModal({ assignment, enrollments: { youth: rows } }), {
      initialProps: { rows: youth },
    });
    expect(result.current.draft.youthIds).toEqual(['youth-1']);

    await act(() => result.current.selectYouthIds(['youth-2']));
    rerender({ rows: [...youth] });
    expect(result.current.draft.youthIds).toEqual(['youth-2']);
    expect(onSave).not.toHaveBeenCalled();

    await act(() => result.current.handleSubmit(onSave)());
    expect(onSave.mock.lastCall?.[0]).toEqual({ youthIds: ['youth-2'] });
  });
});
