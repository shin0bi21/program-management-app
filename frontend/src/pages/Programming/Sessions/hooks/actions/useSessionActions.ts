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
import type { SetSessionAttendanceResult, SessionRosterMember } from '../../../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';
import type { CreateSessionInput, Session, SetSessionInput } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import { updateProgramCycleAssignments } from '../../../Programs/hooks/actions/programCycleAssignmentCache';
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

  const syncSession = useCallback((
    session: Session,
    { refreshCycleAssignments }: { refreshCycleAssignments: boolean },
  ) => {
    replaceInfiniteListRow(queryClient, sessionTableQueryKey, session);
    calendarCacheRef.current?.upsert(session);
    onSessionSynced(session);
    if (refreshCycleAssignments) {
      void queryClient.invalidateQueries({ queryKey: ['programs', 'cycle-assignments'] });
    }
    void queryClient.invalidateQueries({ queryKey: ['programs', 'cycle-attendance'] });
    void queryClient.invalidateQueries({ queryKey: ['youth', 'attendance'] });
  }, [onSessionSynced, queryClient, sessionTableQueryKey]);

  const syncAssignments = useCallback((assignments: readonly ProgramCycleAssignment[] = []) => {
    updateProgramCycleAssignments(queryClient, assignments);
  }, [queryClient]);

  const syncUpdatedSession = useCallback((session: Session, previousDate: string) => {
    const dateChanged = session.date !== previousDate;
    syncSession(session, { refreshCycleAssignments: dateChanged });
    if (dateChanged) {
      void queryClient.invalidateQueries({ queryKey: sessionTableQueryKey });
      void queryClient.invalidateQueries({ queryKey: [...sessionQueryKey, session.id, 'roster'] });
    }
  }, [queryClient, sessionQueryKey, sessionTableQueryKey, syncSession]);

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
  const syncAttendance = useCallback((result: SetSessionAttendanceResult) => {
    syncSession(result.session, { refreshCycleAssignments: false });
    queryClient.setQueryData([...sessionQueryKey, result.session.id, 'roster'], result.roster);
    for (const youth of result.updatedYouth ?? []) {
      replaceInfiniteListRow(queryClient, ['youth', 'table'], youth);
    }
    if (result.updatedProgramCycle) {
      syncAssignments([result.updatedProgramCycle]);
    }
  }, [queryClient, sessionQueryKey, syncAssignments, syncSession]);

  const openAttendance = useCallback((session: Session, roster: SessionRosterMember[]) => {
    openModal(SessionAttendanceModal, {
      session, roster,
      onSave: async records => syncAttendance(await setSessionAttendance(session.id, records)),
    });
  }, [openModal, syncAttendance]);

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
