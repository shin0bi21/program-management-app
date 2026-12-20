import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getYouthReferences } from '../../../../../../common/features/referenceData/api/referenceData.api';
import { makeProgramSession } from '../../../../../../tests/factories/session';
import {
  createQueryClientWrapper,
  createTestQueryClient,
} from '../../../../../../tests/queryClientTestUtils';
import useSessionAttendanceModal from './useSessionAttendanceModal';
import type { SessionRosterMember } from '../../../../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';

vi.mock('../../../../../../common/features/referenceData/api/referenceData.api', () => ({
  getYouthReferences: vi.fn(),
}));

type SaveAttendance = Parameters<ReturnType<typeof useSessionAttendanceModal>['handleSubmit']>[0];

const session = makeProgramSession({ enrollmentRequired: true, title: 'Communication' });
const roster = [{
  youthId: 'youth-1',
  firstName: 'Maya',
  lastName: 'Thompson',
  status: 'present' as const,
  notes: null,
}];

describe('useSessionAttendanceModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getYouthReferences).mockResolvedValue([{ id: 'youth-2', firstName: 'Jordan', lastName: 'Lee' }]);
  });

  it('initializes enrolled attendance and submits only marked youth', async () => {
    const { result, onSave } = renderWorkflow();

    act(() => result.current.selectStatus('youth-1', 'late'));
    await act(() => result.current.handleSubmit(onSave)());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith([{
      youthId: 'youth-1',
      status: 'late',
      notes: null,
    }]));
    expect(getYouthReferences).not.toHaveBeenCalled();
  });

  it('preserves saved notes and selection order when replacing open attendance', async () => {
    const savedRoster = [{ ...roster[0], notes: 'Existing attendance note' }];
    const openSession = makeProgramSession({ enrollmentRequired: false });
    const { result, onSave } = renderWorkflow({ session: openSession, roster: savedRoster });

    await waitFor(() => expect(result.current.youthLoading).toBe(false));
    expect(result.current.draft.youthIds).toEqual(['youth-1']);
    expect(result.current.youth.map(profile => profile.id)).toEqual(['youth-2', 'youth-1']);
    expect(getYouthReferences).toHaveBeenCalledWith(expect.objectContaining({ signal: expect.any(AbortSignal) }));

    await act(() => result.current.selectYouthIds(['youth-2', 'youth-1']));
    await act(() => result.current.handleSubmit(onSave)());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith([
      { youthId: 'youth-2', status: 'present', notes: null },
      { youthId: 'youth-1', status: 'present', notes: 'Existing attendance note' },
    ]));
  });
});

/**
 * Mounts an attendance draft with supplied session and roster values.
 * @param overrides - Session and saved attendance for this domain scenario.
 * @example renderWorkflow({ roster: [] }) // new open-session check-ins
 */
function renderWorkflow(overrides: {
  session?: typeof session;
  roster?: SessionRosterMember[];
} = {}) {
  const onSave = vi.fn<SaveAttendance>();
  const queryClient = createTestQueryClient();
  const hook = renderHook(() => useSessionAttendanceModal({
    session: overrides.session ?? session,
    roster: overrides.roster ?? roster,
  }), {
    wrapper: createQueryClientWrapper(queryClient),
  });

  return { ...hook, onSave };
}
