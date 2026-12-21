import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../../tests/factories/session';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import useSessionModal from './useSessionModal';

type SubmitSession = Parameters<ReturnType<typeof useSessionModal>['handleSubmit']>[0];

const artProgramId = '00000000-0000-4000-8000-000000000001';
const musicProgramId = '00000000-0000-4000-8000-000000000002';
const programs: Parameters<typeof useSessionModal>[0]['programs'] = [
  { id: artProgramId, title: 'Art', enrollmentRequired: false, minAge: null, maxAge: null,
    defaultDayOfWeek: 'tuesday', defaultStartTime: '17:30', defaultEndTime: '19:30', nextSessionDate: '2026-11-03', description: null, categoryIds: ['session', 'planning_prep'], type: 'youth' },
  { id: musicProgramId, title: 'Music', enrollmentRequired: false, minAge: null, maxAge: null,
    defaultDayOfWeek: 'thursday', defaultStartTime: '16:00', defaultEndTime: '18:00', nextSessionDate: '2026-11-05', description: null, categoryIds: ['session', 'planning_prep'], type: 'youth' },
];

describe('useSessionModal', () => {
  it.each([undefined, '2026-11-04'])('uses schedule defaults and keeps date edits when switching programs (calendar date %s)', async date => {
    const { result } = renderHook(() => useSessionModal({
      target: { mode: 'add', context: { programId: artProgramId, date } },
      programs,
    }), { wrapper: createQueryClientWrapper(createTestQueryClient()) });
    expect(result.current.draft).toMatchObject({ programId: artProgramId, date: date ?? '2026-11-03', startTime: '17:30', endTime: '19:30' });

    act(() => result.current.selectProgramId(musicProgramId));

    expect(result.current.draft).toMatchObject({ programId: musicProgramId, date: date ?? '2026-11-05', startTime: '16:00', endTime: '18:00' });

    const editedDate = '2026-11-06';
    await act(() => result.current.register('date').onChange({ target: { name: 'date', value: editedDate }, type: 'change' }));
    act(() => result.current.selectProgramId(artProgramId));

    expect(result.current.draft.date).toBe(editedDate);
  });

  it('keeps the saved program when editing', async () => {
    const session = makeProgramSession({ programId: artProgramId, title: 'Music', description: 'Practice session' });
    const onSave = vi.fn<SubmitSession>();
    const { result } = renderHook(() => useSessionModal({ target: { mode: 'edit', session }, programs }), {
      wrapper: createQueryClientWrapper(createTestQueryClient()),
    });

    act(() => result.current.selectProgramId(musicProgramId));
    await act(() => result.current.selectSessionType('Field Trip'));
    await act(() => result.current.handleSubmit(onSave)());

    await waitFor(() => expect(onSave.mock.lastCall?.[0]).toEqual({
      programId: artProgramId,
      sessionType: 'Field Trip',
      title: 'Music',
      description: 'Practice session',
      date: session.date,
      startTime: session.startTime,
      endTime: session.endTime,
    }));
  });
});
