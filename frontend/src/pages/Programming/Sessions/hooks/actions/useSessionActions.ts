import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';

import type { ConfirmAction } from '../../../../../common/components/ConfirmModal/types';
import { deleteSession, setSession, type SetSessionInput } from '../../api/sessions.api';
import type { SessionAttendanceResult } from '../../components/SessionAttendanceModal/api/sessionAttendance.api';
import type { ProgramCycleAssignment } from '../../../Programs/types';
import { updateProgramCycleAssignments } from '../../../Programs/hooks/actions/programCycleAssignmentCache';
import type { Session } from '../../../../../common/features/programming/sessions/types';
import type {
  AddSessionFormContext,
  SessionActions,
  SessionAttendanceTarget,
  SessionCalendarCache,
  SessionModalState,
  SessionRosterMember,
} from '../../types';
import { formatShortDate } from '../../../../../common/utils/date';
import { getErrorMessage } from '../../../../../http/errors';

const SESSION_TABLE_QUERY_KEY = ['sessions', 'table'] as const;
const EMPTY_CALENDAR_CACHE: SessionCalendarCache = { upsert: () => undefined, remove: () => undefined };

interface SessionActionsOptions {
  onSessionRemoved: (sessionId: string) => void;
  onSessionSynced?: (session: Session) => void;
}

/**
 * Coordinates session mutations, modals, confirmations, and cache reconciliation.
 * @param options.onSessionRemoved - Clears selected/open context after a confirmed deletion.
 * @param options.onSessionSynced - Receives authoritative rows for selected-page context.
 * @example actions.move(session, date) // replaces the saved row in loaded views
 */
export default function useSessionActions({
  onSessionRemoved,
  onSessionSynced,
}: SessionActionsOptions): SessionActions {
  const queryClient = useQueryClient();
  const [sessionModalTarget, setSessionModalTarget] = useState<SessionModalState>(null);
  const [attendanceTarget, setAttendanceTarget] = useState<SessionAttendanceTarget | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [calendarRevision, setCalendarRevision] = useState(0);
  const calendarCacheRef = useRef<SessionCalendarCache>(EMPTY_CALENDAR_CACHE);
  const [moveError, setMoveError] = useState<string | null>(null);
  const pendingSessions = useRef(new Set<string>());
  const [pendingSessionIds, setPendingSessionIds] = useState<string[]>([]);

  // Pending state.
  const isSessionPending = useCallback(
    (sessionId: Session['id']) => pendingSessionIds.includes(sessionId),
    [pendingSessionIds],
  );

  // Cache reconciliation helpers.
  const refreshProgramOverviews = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['programs', 'cycle-assignments'] });
    void queryClient.invalidateQueries({ queryKey: ['programs', 'cycle-attendance'] });
    void queryClient.invalidateQueries({ queryKey: ['youth', 'attendance'] });
  }, [queryClient]);

  const syncSession = useCallback((session: Session) => {
    replaceInfiniteListRow(queryClient, SESSION_TABLE_QUERY_KEY, session);
    calendarCacheRef.current.upsert(session);
    onSessionSynced?.(session);
    refreshProgramOverviews();
  }, [onSessionSynced, queryClient, refreshProgramOverviews]);

  const syncAssignments = useCallback((assignments: readonly ProgramCycleAssignment[] = []) => {
    updateProgramCycleAssignments(queryClient, assignments);
  }, [queryClient]);

  const syncUpdatedSession = useCallback((session: Session) => {
    syncSession(session);
    void queryClient.invalidateQueries({ queryKey: ['sessions', session.id, 'roster'] });
    void queryClient.invalidateQueries({ queryKey: ['hours'] });
    void queryClient.invalidateQueries({ queryKey: ['hours-sessions'] });
  }, [queryClient, syncSession]);

  const refreshCreatedSessions = useCallback(async () => {
    // Creation cannot establish membership in every filtered collection or buffered range.
    await queryClient.invalidateQueries({ queryKey: SESSION_TABLE_QUERY_KEY });
    refreshProgramOverviews();
    setCalendarRevision(revision => revision + 1);
  }, [queryClient, refreshProgramOverviews]);

  // Add and edit modal workflow.
  const add = useCallback((context: AddSessionFormContext = {}) => {
    setSessionModalTarget({ mode: 'add', context });
  }, []);

  const edit = useCallback((session: Session) => {
    if (!pendingSessions.current.has(session.id)) {
      setSessionModalTarget({ mode: 'edit', session });
    }
  }, []);

  const closeSessionModal = useCallback(() => {
    setSessionModalTarget(null);
  }, []);

  const saveSession = useCallback(async (input: SetSessionInput): Promise<Session> => {
    if (!('id' in input)) return setSession(input);
    if (pendingSessions.current.has(input.id)) throw new Error('Session is being updated. Try again.');

    pendingSessions.current.add(input.id);
    setPendingSessionIds([...pendingSessions.current]);
    try {
      return await setSession(input);
    } finally {
      pendingSessions.current.delete(input.id);
      setPendingSessionIds([...pendingSessions.current]);
    }
  }, []);

  const onSessionSaved = useCallback((session: Session) => {
    if (sessionModalTarget?.mode === 'edit') {
      syncUpdatedSession(session);
      return;
    }

    return refreshCreatedSessions();
  }, [refreshCreatedSessions, sessionModalTarget?.mode, syncUpdatedSession]);

  // Attendance modal workflow.
  const openAttendanceModal = useCallback((session: Session, roster: SessionRosterMember[]) => {
    setAttendanceTarget({ session, roster });
  }, []);

  const closeAttendanceModal = useCallback(() => {
    setAttendanceTarget(null);
  }, []);

  const syncAttendance = useCallback((result: SessionAttendanceResult) => {
    syncSession(result.session);
    queryClient.setQueryData(['sessions', result.session.id, 'roster'], result.roster);
    for (const youth of result.updatedYouth ?? []) {
      replaceInfiniteListRow(queryClient, ['youth', 'table'], youth);
    }
    if (result.updatedProgramCycle) {
      syncAssignments([result.updatedProgramCycle]);
    }
  }, [queryClient, syncAssignments, syncSession]);

  // Calendar move workflow.
  const move = useCallback(async (session: Session, date: string): Promise<Session | null> => {
    if (pendingSessions.current.has(session.id)) return null;
    setMoveError(null);

    try {
      const saved = await saveSession({ id: session.id, date });
      const changedCycle = saved.cycleId !== session.cycleId;
      if (changedCycle) {
        await queryClient.cancelQueries({ queryKey: SESSION_TABLE_QUERY_KEY });
      }

      syncUpdatedSession(saved);
      if (changedCycle) {
        void queryClient.invalidateQueries({ queryKey: SESSION_TABLE_QUERY_KEY });
      }
      return saved;
    } catch (cause) {
      setMoveError(getErrorMessage(cause, 'Could not move session'));
      return null;
    }
  }, [queryClient, saveSession, syncUpdatedSession]);

  // Delete confirmation workflow.
  const remove = useCallback((session: Session) => setConfirmAction({
    title: 'Delete Session',
    message: `Delete the ${session.title} session for the ${session.program} program on ${formatShortDate(session.date)}? This cannot be undone.`,
    confirmVariant: 'danger',
    successMessage: 'Session deleted',
    onConfirm: async () => {
      if (pendingSessions.current.has(session.id)) throw new Error('Session is being updated. Try again.');

      pendingSessions.current.add(session.id);
      setPendingSessionIds([...pendingSessions.current]);
      try {
        const saved = await deleteSession(session.id);

        syncAssignments(saved.updatedProgramCycles);
        removeInfiniteListRow(queryClient, SESSION_TABLE_QUERY_KEY, session.id);
        calendarCacheRef.current.remove(session.id);
        onSessionRemoved(session.id);
        refreshProgramOverviews();
      } finally {
        pendingSessions.current.delete(session.id);
        setPendingSessionIds([...pendingSessions.current]);
      }
    },
  }), [onSessionRemoved, queryClient, refreshProgramOverviews, syncAssignments]);

  const closeConfirmation = useCallback(() => setConfirmAction(null), []);

  return {
    isSessionPending,
    add,
    edit,
    delete: remove,
    move,
    sessionModal: {
      target: sessionModalTarget,
      close: closeSessionModal,
      save: saveSession,
      onSaved: onSessionSaved,
    },
    attendanceModal: {
      target: attendanceTarget,
      open: openAttendanceModal,
      close: closeAttendanceModal,
      onSaved: syncAttendance,
    },
    confirmation: {
      action: confirmAction,
      close: closeConfirmation,
    },
    moveError,
    calendarRevision,
    calendarCacheRef,
  };
}
