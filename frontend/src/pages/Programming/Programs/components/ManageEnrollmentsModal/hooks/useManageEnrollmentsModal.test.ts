import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeProgramCycle } from '../../../../../../tests/factories/programCycle';
import { makeProgramEnrollmentYouth } from '../../../../../../tests/factories/programEnrollments';
import useManageEnrollmentsModal from './useManageEnrollmentsModal';

const assignment = makeProgramCycle();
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
