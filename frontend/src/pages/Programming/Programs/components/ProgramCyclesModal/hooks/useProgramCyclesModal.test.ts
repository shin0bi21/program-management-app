import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import type { ProgramCycleAssignment } from '../../../../../../../../backend/src/features/programming/programs/contracts/programCycle.schemas';
import useProgramCyclesModal from './useProgramCyclesModal';

type SaveCycles = Parameters<typeof useProgramCyclesModal>[0]['onSave'];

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
    const onSave = vi.fn<SaveCycles>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useProgramCyclesModal({
      program: { id: 'program-1' }, assignments, onSave,
    }), { wrapper: createQueryClientWrapper(createTestQueryClient()) });
    expect(result.current.draft.cycleIds).toEqual(['cycle-1']);

    await act(() => result.current.selectCycleIds(['cycle-2']));
    await act(() => result.current.submit());

    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith(['cycle-2']));
  });
});
