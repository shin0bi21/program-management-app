import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';

import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import SessionModal from '../../components/SessionModal/SessionModal';
import SessionAttendanceModal from '../../components/SessionAttendanceModal/SessionAttendanceModal';
import {
  deleteSession,
  setSession,
  setSessionAttendance,
} from '../../api/sessions.api';
import type { SessionRosterMember } from '../../../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';
import type { CreateSessionInput, Session, SetSessionInput } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { formatShortDate } from '../../../../../common/utils/date';
import { getErrorMessage } from '../../../../../http/errors';

interface UseSessionActionsOptions {
  sessionQueryKey: readonly unknown[];
  sessionTableQueryKey: readonly unknown[];
  onSessionRemoved: (sessionId: string) => void;
  onSessionSynced: (session: Session) => void;
}

/**
 * Coordinates session mutations, modals, confirmations, and cache reconciliation.
 * @param options.sessionQueryKey - Session query root prefix for roster invalidation.
 * @param options.sessionTableQueryKey - List-only session table query prefix.
 * @param options.onSessionRemoved - Clears selected/open context after a confirmed deletion.
 * @param options.onSessionSynced - Receives authoritative rows for selected-page context.
 * @example actions.move(session, date) // replaces the saved row in loaded views
 */
export default function useSessionActions({
  sessionQueryKey,
  sessionTableQueryKey,
  onSessionRemoved,
  onSessionSynced,
}: UseSessionActionsOptions) {
  const queryClient = useQueryClient();
  const openModal = useOpenModal();
  const [calendarRevision, setCalendarRevision] = useState(0);
  const calendarCacheRef = useRef<{ upsert: (session: Session) => void; remove: (session: Session) => void } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const syncUpdatedSession = useCallback((session: Session, previousDate: string) => {
    replaceInfiniteListRow(queryClient, sessionTableQueryKey, session);
    calendarCacheRef.current?.upsert(session);
    onSessionSynced(session);
    if (session.date !== previousDate) {
      void queryClient.invalidateQueries({ queryKey: sessionTableQueryKey });
      void queryClient.invalidateQueries({ queryKey: [...sessionQueryKey, session.id, 'roster'] });
    }
  }, [onSessionSynced, queryClient, sessionQueryKey, sessionTableQueryKey]);

  const refreshCreatedSessions = useCallback(async () => {
    // Creation cannot establish membership in every filtered collection or buffered range.
    await queryClient.invalidateQueries({ queryKey: sessionTableQueryKey });
    setCalendarRevision(revision => revision + 1);
  }, [queryClient, sessionTableQueryKey]);

  // Add and edit modal workflow.
  const add = useCallback((context: Partial<Pick<Session, 'programId' | 'date'>> = {}) => {
    openModal(SessionModal, {
      target: { mode: 'add', context },
      onSave: async (input: CreateSessionInput) => {
        await setSession(input);
        await refreshCreatedSessions();
      },
    });
  }, [openModal, refreshCreatedSessions]);

  const edit = useCallback((session: Session) => {
    openModal(SessionModal, {
      target: { mode: 'edit', session },
      onSave: async (input: SetSessionInput, id: Session['id']) => {
        const saved = await setSession(input, id);
        syncUpdatedSession(saved, session.date);
      },
    });
  }, [openModal, syncUpdatedSession]);

  // Attendance modal workflow.
  const openAttendance = useCallback((session: Session, roster: SessionRosterMember[]) => {
    openModal(SessionAttendanceModal, {
      session, roster,
      onSave: async records => {
        await setSessionAttendance(session.id, records);
        // Wait for the saved marks, so reopening the editor cannot start from the old ones.
        await queryClient.invalidateQueries({ queryKey: [...sessionQueryKey, session.id, 'roster'] });
      },
    });
  }, [openModal, queryClient, sessionQueryKey]);

  // Calendar move workflow.
  const move = useCallback(async (session: Session, date: string) => {
    setActionError(null);

    try {
      const saved = await setSession({
        sessionType: session.sessionType,
        title: session.title,
        date,
        startTime: session.startTime,
        endTime: session.endTime,
        description: session.description,
      }, session.id);
      syncUpdatedSession(saved, session.date);
      return saved;
    } catch (cause) {
      setActionError(getErrorMessage(cause, 'Could not move session'));
      return null;
    }
  }, [syncUpdatedSession]);

  // Delete confirmation workflow.
  const remove = useCallback((session: Session) => openModal(ConfirmModal, {
    title: 'Delete Session',
    message: `Delete the ${session.title} session for the ${session.program} program on ${formatShortDate(session.date)}? This cannot be undone.`,
    action: 'delete',
    onConfirm: async () => {
      await deleteSession(session.id);

      removeInfiniteListRow(queryClient, sessionTableQueryKey, session.id);
      calendarCacheRef.current?.remove(session);
      onSessionRemoved(session.id);
    },
  }), [onSessionRemoved, openModal, queryClient, sessionTableQueryKey]);

  return {
    add,
    edit,
    delete: remove,
    move,
    openAttendance,
    actionError,
    calendarRevision,
    calendarCacheRef,
  };
}
