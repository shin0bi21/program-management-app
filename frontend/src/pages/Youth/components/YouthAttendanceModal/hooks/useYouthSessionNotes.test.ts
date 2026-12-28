import type { ComponentProps } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setSessionNote, unlinkSessionNoteYouth } from '../../../../Programming/Sessions/api/sessions.api';
import type { SessionNote } from '../../../../../../../backend/src/features/programming/sessions/notes/contracts/sessionNotes.schemas';
import type { SessionAttendance } from '../../../../../../../backend/src/common/contracts/attendance.schemas';
import type ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import type { SessionNoteModalProps } from '../../../../Programming/Sessions/components/SessionNotes/SessionNoteModal/SessionNoteModal';
import useYouthSessionNotes from './useYouthSessionNotes';

vi.mock('../../../../Programming/Sessions/api/sessions.api', () => ({
  setSessionNote: vi.fn(),
  unlinkSessionNoteYouth: vi.fn(),
}));

const openModal = vi.hoisted(() => vi.fn());
vi.mock('../../../../../common/components/Modal/hooks/useOpenModal', () => ({ default: () => openModal }));
const youth = { id: 'youth-1', firstName: 'Maya', lastName: 'Thompson' };

const note: SessionNote = {
  id: 'note-1',
  sessionId: 'session-1',
  category: 'general',
  categoryLabel: 'General',
  details: 'Follow up',
  createdAt: '2026-08-19T12:00:00.000Z',
  createdBy: 'Admin User',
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
    vi.mocked(setSessionNote).mockResolvedValue(note);
    vi.mocked(unlinkSessionNoteYouth).mockResolvedValue(undefined);
  });

  it('saves created and edited notes through the sessions API, refreshes, and expands that session', async () => {
    const refresh = vi.fn<Parameters<typeof useYouthSessionNotes>[0]['refresh']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useYouthSessionNotes({
      youth,
      enrollmentRequired: false,
      sessions: [session],
      refresh,
    }));

    act(() => result.current.toggleSession('session-1'));
    expect(result.current.isExpanded('session-1')).toBe(false);

    act(() => result.current.openEditor(session));
    await act(async () => (openModal.mock.lastCall?.[1] as SessionNoteModalProps).onSave({ category: 'general', details: 'New note', youthIds: ['youth-1'] }));
    expect(setSessionNote).toHaveBeenCalledWith('session-1', { category: 'general', details: 'New note', youthIds: ['youth-1'] }, undefined);
    expect(result.current.isExpanded('session-1')).toBe(true);

    act(() => result.current.openEditor(session, note));
    await act(async () => (openModal.mock.lastCall?.[1] as SessionNoteModalProps).onSave({ category: 'general', details: 'Edited', youthIds: ['youth-1'] }));
    expect(setSessionNote).toHaveBeenCalledWith('session-1', { category: 'general', details: 'Edited', youthIds: ['youth-1'] }, 'note-1');
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('unlinks only the selected youth and refreshes attendance', async () => {
    const refresh = vi.fn<Parameters<typeof useYouthSessionNotes>[0]['refresh']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useYouthSessionNotes({
      youth,
      enrollmentRequired: false,
      sessions: [session],
      refresh,
    }));

    expect(result.current.allExpanded).toBe(true);
    act(() => result.current.toggleAll());
    expect(result.current.isExpanded('session-1')).toBe(false);
    act(() => result.current.toggleSession('session-1'));
    expect(result.current.allExpanded).toBe(true);

    act(() => result.current.requestUnlink(session, note));

    await act(async () => (openModal.mock.lastCall?.[1] as ComponentProps<typeof ConfirmModal>).onConfirm());

    expect(unlinkSessionNoteYouth).toHaveBeenCalledWith('session-1', 'note-1', 'youth-1');
    expect(refresh).toHaveBeenCalledOnce();
  });
});
