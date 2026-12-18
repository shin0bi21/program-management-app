import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../../tests/factories/session';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import useSessionModal from './useSessionModal';

type SaveSession = Parameters<typeof useSessionModal>[0]['onSave'];

const artProgramId = '00000000-0000-4000-8000-000000000001';
const musicProgramId = '00000000-0000-4000-8000-000000000002';
const programs: Parameters<typeof useSessionModal>[0]['programs'] = [
  { id: artProgramId, title: 'Art', enrollmentRequired: false, minAge: null, maxAge: null,
    defaultDayOfWeek: 'tuesday', defaultStartTime: '17:30', defaultEndTime: '19:30', nextSessionDate: '2026-11-03', description: null, type: 'youth' },
  { id: musicProgramId, title: 'Music', enrollmentRequired: false, minAge: null, maxAge: null,
    defaultDayOfWeek: 'thursday', defaultStartTime: '16:00', defaultEndTime: '18:00', nextSessionDate: '2026-11-05', description: null, type: 'youth' },
];

describe('useSessionModal', () => {
  it.each([undefined, '2026-11-04'])('uses the served schedule with calendar date %s', date => {
    const { result } = renderHook(() => useSessionModal({
      target: { mode: 'add', context: { programId: artProgramId, date } },
      programs,
      onSave: vi.fn<SaveSession>(),
    }), { wrapper: createQueryClientWrapper(createTestQueryClient()) });
    expect(result.current.draft).toMatchObject({ programId: artProgramId, date: date ?? '2026-11-03', startTime: '17:30', endTime: '19:30' });

    act(() => result.current.selectProgramId(musicProgramId));

    expect(result.current.draft).toMatchObject({ programId: musicProgramId, date: date ?? '2026-11-05', startTime: '16:00', endTime: '18:00' });
  });

  it('keeps the saved program and sends edits without a program ID', async () => {
    const session = makeProgramSession({ programId: artProgramId, title: 'Music', description: 'Practice session' });
    const onSave = vi.fn<SaveSession>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useSessionModal({ target: { mode: 'edit', session }, programs, onSave }), {
      wrapper: createQueryClientWrapper(createTestQueryClient()),
    });

    act(() => result.current.selectProgramId(musicProgramId));
    await act(() => result.current.selectSessionType('Field Trip'));
    await act(() => result.current.submit());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      sessionType: 'Field Trip',
      title: 'Music',
      description: 'Practice session',
      date: session.date,
      startTime: session.startTime,
      endTime: session.endTime,
    }, session.id));
  });
});
