import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { ProgramCycleAssignment } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import useProgramCyclesModal from './useProgramCyclesModal';

type SaveCycles = (input: { cycleIds: string[] }) => void;

const assignment: ProgramCycleAssignment = {
  programId: 'program-1',
  program: 'Skills',
  cycleId: 'cycle-1',
  cycle: 'Fall',
  status: 'upcoming',
  startsOn: '2026-09-01',
  endsOn: '2026-12-01',
  enrollmentRequired: true,
  minAge: null,
  maxAge: null,
  enrolledCount: 0,
  uniqueAttendeeCount: 0,
};
const assignments = [assignment, { ...assignment, programId: 'program-2', cycleId: 'cycle-3' }];

describe('useProgramCyclesModal', () => {
  it('starts from the program assignments and saves the replacement cycle IDs', async () => {
    const onSave = vi.fn<SaveCycles>();
    const { result } = renderHook(() => useProgramCyclesModal({
      program: { id: 'program-1' }, assignments,
    }));
    expect(result.current.draft.cycleIds).toEqual(['cycle-1']);

    await act(() => result.current.selectCycleIds(['cycle-2']));
    await act(() => result.current.handleSubmit(onSave)());

    expect(onSave.mock.lastCall?.[0]).toEqual({ cycleIds: ['cycle-2'] });
  });
});
