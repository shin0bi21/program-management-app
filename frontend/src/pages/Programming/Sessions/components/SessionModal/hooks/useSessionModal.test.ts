import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../../tests/factories/session';
import type { Program } from '../../../../Programs/types';
import useSessionModal from './useSessionModal';

type SaveSession = Parameters<typeof useSessionModal>[0]['onSave'];

const programs: Program[] = [
  { id: 'p1', title: 'Art', enrollmentRequired: false, minAge: null, maxAge: null,
    defaultDayOfWeek: 'tuesday', defaultStartTime: '17:30', defaultEndTime: '19:30', type: 'youth' },
  { id: 'p2', title: 'Music', enrollmentRequired: false, minAge: null, maxAge: null,
    defaultDayOfWeek: 'thursday', defaultStartTime: '16:00', defaultEndTime: '18:00', type: 'youth' },
];

describe('useSessionModal', () => {
  it('applies program times and keeps the calendar date when a new session changes programs', () => {
    const { result } = renderHook(() => useSessionModal({
      target: { mode: 'add', context: { programId: 'p1', date: '2026-11-04' } },
      programs,
      onSave: vi.fn<SaveSession>(),
    }));
    expect(result.current.draft).toMatchObject({ programId: 'p1', date: '2026-11-04', startTime: '17:30', endTime: '19:30' });

    act(() => result.current.selectProgramId('p2'));

    expect(result.current.draft).toMatchObject({ programId: 'p2', date: '2026-11-04', startTime: '16:00', endTime: '18:00' });
  });

  it('keeps the saved program and sends trimmed edits without a program ID', async () => {
    const session = makeProgramSession({ programId: 'p1', title: ' Music ', description: ' Practice session ' });
    const onSave = vi.fn<SaveSession>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useSessionModal({ target: { mode: 'edit', session }, programs, onSave }));

    act(() => result.current.selectProgramId('p2'));
    await act(() => result.current.selectSessionType('Field Trip'));
    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({
      sessionType: 'Field Trip',
      title: 'Music',
      description: 'Practice session',
      date: session.date,
      startTime: session.startTime,
      endTime: session.endTime,
    }, session.id);
  });
});
