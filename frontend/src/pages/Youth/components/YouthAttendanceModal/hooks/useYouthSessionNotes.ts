import type { SessionNote } from '../../../../../../../backend/src/features/programming/sessions/notes/contracts/sessionNotes.schemas';
import type { SessionAttendance } from '../../../../../../../backend/src/common/contracts/attendance.schemas';
import { useState } from 'react';
import {
  setSessionNote,
  unlinkSessionNoteYouth,
} from '../../../../Programming/Sessions/api/sessions.api';
import type { YouthProfile } from '../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import SessionNoteModal from '../../../../Programming/Sessions/components/SessionNotes/SessionNoteModal/SessionNoteModal';
import YouthSessionNoteDetailsModal from '../YouthSessionNoteDetailsModal/YouthSessionNoteDetailsModal';

/**
 * Coordinates note actions and expansion within one mounted attendance interaction.
 * @param options - Selected youth, loaded session notes and dashboard refresh action.
 * @example useYouthSessionNotes({ youth, enrollmentRequired, sessions, refresh }).openEditor(session)
 */
export default function useYouthSessionNotes({
  youth,
  enrollmentRequired,
  sessions,
  refresh,
}: {
  youth: Pick<YouthProfile, 'id' | 'firstName' | 'lastName'>;
  enrollmentRequired: boolean;
  sessions: SessionAttendance[];
  refresh: () => Promise<unknown>;
}) {
  const openModal = useOpenModal();
  const [collapsedSessionIds, setCollapsedSessionIds] = useState<Set<string>>(() => new Set());
  const sessionsWithNotes = sessions.filter(session => session.sessionNotes.length > 0);
  const allExpanded = sessionsWithNotes.length > 0
    && sessionsWithNotes.every(session => !collapsedSessionIds.has(session.id));

  /**
   * Expands all note-bearing sessions or collapses them when all are already expanded.
   * @example toggleAll()
   */
  const toggleAll = () => {
    setCollapsedSessionIds(allExpanded
      ? new Set(sessionsWithNotes.map(session => session.id))
      : new Set());
  };

  /**
   * Toggles note expansion for the supplied session ID.
   * @example toggleSession(sessionId)
   */
  const toggleSession = (sessionId: string) => {
    setCollapsedSessionIds(current => {
      const next = new Set(current);
      if (next.has(sessionId)) next.delete(sessionId);
      else next.add(sessionId);
      return next;
    });
  };

  /** Opens the note and refreshes attendance after saving it. */
  const openEditor = (session: SessionAttendance, note?: SessionNote) => {
    openModal(SessionNoteModal, {
      session: { id: session.id, enrollmentRequired },
      note,
      youthId: youth.id,
      hideYouthSelection: true,
      onSave: async data => {
        await setSessionNote(session.id, data, note?.id);
        await refresh();
        setCollapsedSessionIds(current => {
          const next = new Set(current);
          next.delete(session.id);
          return next;
        });
      },
    });
  };

  /** Confirms removal of the youth link and refreshes the attendance record. */
  const requestUnlink = (session: SessionAttendance, note: SessionNote) => {
    openModal(ConfirmModal, {
      title: 'Unlink Session Note',
      message: `Unlink this note from ${youth.firstName} ${youth.lastName}? The session note will remain available and any other youth links will be unchanged.`,
      confirmVariant: 'danger',
      successMessage: 'Session note unlinked.',
      onConfirm: async () => {
        await unlinkSessionNoteYouth(session.id, note.id, youth.id);
        await refresh();
      },
    });
  };

  return {
    sessionsWithNotes,
    allExpanded,
    isExpanded: (sessionId: string) => !collapsedSessionIds.has(sessionId),
    toggleAll,
    toggleSession,
    openEditor,
    viewNote: (note: SessionNote) => openModal(YouthSessionNoteDetailsModal, note),
    requestUnlink,
  };
}
