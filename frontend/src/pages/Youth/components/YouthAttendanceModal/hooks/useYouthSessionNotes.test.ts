// Scope: verifies youth-session note expansion and unlink coordination.
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createSessionNote,
  unlinkSessionNoteYouth,
  updateSessionNote,
} from '../../../../Programming/Sessions/api/sessions.api';
import type { SessionNote } from '../../../../Programming/Sessions/types';
import type { SessionAttendance } from '../../../../../common/features/Attendance/api/attendance.api';
import useYouthSessionNotes from './useYouthSessionNotes';

vi.mock('../../../../Programming/Sessions/api/sessions.api', () => ({
  createSessionNote: vi.fn(),
  unlinkSessionNoteYouth: vi.fn(),
  updateSessionNote: vi.fn(),
}));

const note: SessionNote = {
  id: 'note-1',
  sessionId: 'session-1',
  category: 'general',
  details: 'Follow up',
  createdAt: '2026-08-19T12:00:00.000Z',
  updatedAt: '2026-08-19T12:00:00.000Z',
  createdByName: 'Admin User',
  youth: [],
};
const session: SessionAttendance = {
  id: 'session-1',
  sessionType: 'Regular',
  title: 'Communication',
  date: '2026-08-19', startTime: '13:00', completed: true,
  cancelledAt: null,
  status: null,
  notes: null,
  sessionNotes: [note],
};

describe('useYouthSessionNotes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createSessionNote).mockResolvedValue(note);
    vi.mocked(updateSessionNote).mockResolvedValue(note);
    vi.mocked(unlinkSessionNoteYouth).mockResolvedValue(undefined);
  });

  it('saves created and edited notes through the sessions API, refreshes, and expands that session', async () => {
    const refresh = vi.fn<Parameters<typeof useYouthSessionNotes>[0]['refresh']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useYouthSessionNotes({
      youthId: 'youth-1',
      sessions: [session],
      refresh,
    }));

    act(() => result.current.toggleSession('session-1'));
    expect(result.current.isExpanded('session-1')).toBe(false);

    act(() => result.current.addNote(session));
    await act(async () => result.current.saveNote({ category: 'general', details: 'New note', youthIds: ['youth-1'] }));
    expect(createSessionNote).toHaveBeenCalledWith('session-1', { category: 'general', details: 'New note', youthIds: ['youth-1'] });
    expect(result.current.isExpanded('session-1')).toBe(true);

    act(() => result.current.editNote(session, note));
    await act(async () => result.current.saveNote({ category: 'general', details: 'Edited', youthIds: ['youth-1'] }));
    expect(updateSessionNote).toHaveBeenCalledWith('session-1', 'note-1', { category: 'general', details: 'Edited', youthIds: ['youth-1'] });
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('coordinates expansion and the unlink lifecycle', async () => {
    const refresh = vi.fn<Parameters<typeof useYouthSessionNotes>[0]['refresh']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useYouthSessionNotes({
      youthId: 'youth-1',
      sessions: [session],
      refresh,
    }));

    expect(result.current.allExpanded).toBe(true);
    act(() => result.current.toggleAll());
    expect(result.current.isExpanded('session-1')).toBe(false);
    act(() => result.current.toggleSession('session-1'));
    expect(result.current.allExpanded).toBe(true);

    act(() => result.current.requestUnlink(session, note));
    expect(result.current.isChildOpen).toBe(true);

    await act(async () => result.current.confirmUnlink());

    expect(unlinkSessionNoteYouth).toHaveBeenCalledWith('session-1', 'note-1', 'youth-1');
    expect(refresh).toHaveBeenCalledOnce();
    expect(result.current.unlinkTarget).not.toBeNull();
    act(() => result.current.closeUnlink());
    expect(result.current.unlinkTarget).toBeNull();
  });
});
