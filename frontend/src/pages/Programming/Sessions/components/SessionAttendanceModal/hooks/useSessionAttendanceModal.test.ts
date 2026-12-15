import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getYouthReferences } from '../../../../../../common/features/referenceData/api/referenceData.api';
import { makeProgramSession } from '../../../../../../tests/factories/session';
import {
  createQueryClientWrapper,
  createTestQueryClient,
} from '../../../../../../tests/queryClientTestUtils';
import useSessionAttendanceModal from './useSessionAttendanceModal';
import type { SessionRosterMember } from '../../../types';

vi.mock('../../../../../../common/features/referenceData/api/referenceData.api', () => ({
  getYouthReferences: vi.fn(),
}));

type SaveAttendance = Parameters<typeof useSessionAttendanceModal>[0]['onSave'];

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

    act(() => result.current.updateAttendanceStatus('youth-1', 'late'));
    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith([{
      youthId: 'youth-1',
      status: 'late',
      notes: null,
    }]);
    expect(getYouthReferences).not.toHaveBeenCalled();
  });

  it('surfaces a failed attendance command and permits retry', async () => {
    const onSave = vi.fn<SaveAttendance>()
      .mockRejectedValueOnce(new Error('Attendance unavailable'))
      .mockResolvedValueOnce(undefined);
    const { result } = renderWorkflow({ onSave });

    await act(() => result.current.submit());

    expect(result.current.submitStatus).toBe('error');
    expect(result.current.statusMessages.error).toBe('Attendance unavailable');

    await act(() => result.current.submit());
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(result.current.submitStatus).toBe('success');
  });

  it('initializes checked attendance and preserves saved notes when unchecking and rechecking', async () => {
    const savedRoster = [{ ...roster[0], notes: 'Existing attendance note' }];
    const openSession = makeProgramSession({ enrollmentRequired: false });
    const { result, onSave } = renderWorkflow({ session: openSession, roster: savedRoster });

    await waitFor(() => expect(result.current.attendanceLoading).toBe(false));
    expect(result.current.roster).toEqual(savedRoster);
    expect(result.current.youth.map(profile => profile.id)).toContain('youth-1');
    expect(getYouthReferences).toHaveBeenCalledWith(expect.objectContaining({ signal: expect.any(AbortSignal) }));

    act(() => result.current.toggleOpenAttendee('youth-1'));
    expect(result.current.selectedYouthIds).toEqual([]);
    act(() => result.current.toggleOpenAttendee('youth-2'));
    act(() => result.current.toggleOpenAttendee('youth-1'));
    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith([
      { youthId: 'youth-2', status: 'present', notes: null },
      { youthId: 'youth-1', status: 'present', notes: 'Existing attendance note' },
    ]);
  });

  it('tracks open-roster draft changes and saves empty replacements', async () => {
    const openSession = makeProgramSession({ enrollmentRequired: false });
    const { result, onSave } = renderWorkflow({ session: openSession });
    await waitFor(() => expect(result.current.attendanceLoading).toBe(false));
    expect(result.current.hasAttendanceChanges).toBe(false);

    act(() => result.current.toggleOpenAttendee('youth-1'));
    expect(result.current.selectedYouthIds).toEqual([]);
    expect(result.current.hasAttendanceChanges).toBe(true);

    act(() => result.current.toggleOpenAttendee('youth-1'));
    expect(result.current.hasAttendanceChanges).toBe(false);
    await act(() => result.current.submit());
    expect(onSave).not.toHaveBeenCalled();

    act(() => result.current.toggleOpenAttendee('youth-1'));
    await act(() => result.current.submit());
    expect(onSave).toHaveBeenCalledWith([]);
  });

  it('blocks saving and draft changes when the youth lookup fails', async () => {
    vi.mocked(getYouthReferences).mockRejectedValue(new Error('Youth unavailable'));
    const openSession = makeProgramSession({ enrollmentRequired: false });
    const { result, onSave } = renderWorkflow({ session: openSession });
    await waitFor(() => expect(result.current.youthUnavailable).toBe(true));

    act(() => result.current.toggleOpenAttendee('youth-1'));
    await act(() => result.current.submit());

    expect(result.current.youthError).toBe('Youth unavailable');
    expect(result.current.roster).toEqual(roster);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('waits for the complete youth list before allowing attendance replacement', async () => {
    vi.mocked(getYouthReferences).mockReturnValue(new Promise(() => {}));
    const openSession = makeProgramSession({ enrollmentRequired: false });
    const { result, onSave } = renderWorkflow({ session: openSession });

    act(() => result.current.toggleOpenAttendee('youth-1'));
    await act(() => result.current.submit());

    expect(result.current.attendanceLoading).toBe(true);
    expect(result.current.roster).toEqual(roster);
    expect(onSave).not.toHaveBeenCalled();
  });
});

/**
 * Mounts an attendance draft with supplied session and roster values.
 * @param overrides - Saved attendance and callbacks for this domain scenario.
 * @example renderWorkflow({ roster: [] }) // new open-session check-ins
 */
function renderWorkflow(overrides: {
  session?: typeof session;
  roster?: SessionRosterMember[];
  onSave?: SaveAttendance;
} = {}) {
  const onSave = overrides.onSave ?? vi.fn<SaveAttendance>().mockResolvedValue(undefined);
  const queryClient = createTestQueryClient();
  const hook = renderHook(() => useSessionAttendanceModal({
    session: overrides.session ?? session,
    roster: overrides.roster ?? roster,
    onSave,
  }), {
    wrapper: createQueryClientWrapper(queryClient),
  });

  return { ...hook, onSave };
}
