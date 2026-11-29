import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';

import type { ConfirmAction } from '../../../../../common/components/ConfirmModal/types';
import {
  deleteSession,
  setSession,
  setSessionAttendance,
  type SessionAttendanceRecord,
  type SessionAttendanceResult,
  type SetSessionInput,
} from '../../api/sessions.api';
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

const EMPTY_CALENDAR_CACHE: SessionCalendarCache = { upsert: () => undefined, remove: () => undefined };

interface SessionActionsOptions {
  sessionQueryKey: readonly unknown[];
  sessionTableQueryKey: readonly unknown[];
  onSessionRemoved: (sessionId: string) => void;
  onSessionSynced?: (session: Session) => void;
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
}: SessionActionsOptions): SessionActions {
  const queryClient = useQueryClient();
  const [sessionModalTarget, setSessionModalTarget] = useState<SessionModalState>(null);
  const [attendanceTarget, setAttendanceTarget] = useState<SessionAttendanceTarget | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [calendarRevision, setCalendarRevision] = useState(0);
  const calendarCacheRef = useRef<SessionCalendarCache>(EMPTY_CALENDAR_CACHE);
  const [moveError, setMoveError] = useState<string | null>(null);
  const pendingSessionsRef = useRef(new Set<string>());
  const [pendingSessionIds, setPendingSessionIds] = useState<ReadonlySet<string>>(() => new Set());

  // Pending state.
  const startSessionAction = useCallback((sessionId: Session['id']) => {
    if (pendingSessionsRef.current.has(sessionId)) return false;

    pendingSessionsRef.current.add(sessionId);
    setPendingSessionIds(new Set(pendingSessionsRef.current));
    return true;
  }, []);

  const finishSessionAction = useCallback((sessionId: Session['id']) => {
    pendingSessionsRef.current.delete(sessionId);
    setPendingSessionIds(new Set(pendingSessionsRef.current));
  }, []);

  const isSessionPending = useCallback(
    (sessionId: Session['id']) => pendingSessionIds.has(sessionId),
    [pendingSessionIds],
  );

  // Cache reconciliation helpers.
  const refreshProgramOverviews = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['programs', 'cycle-assignments'] });
    void queryClient.invalidateQueries({ queryKey: ['programs', 'cycle-attendance'] });
    void queryClient.invalidateQueries({ queryKey: ['youth', 'attendance'] });
  }, [queryClient]);

  const refreshHoursQueries = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['hours'] });
    void queryClient.invalidateQueries({ queryKey: ['hours-sessions'] });
  }, [queryClient]);

  const syncSession = useCallback((session: Session) => {
    replaceInfiniteListRow(queryClient, sessionTableQueryKey, session);
    calendarCacheRef.current.upsert(session);
    onSessionSynced?.(session);
    refreshProgramOverviews();
  }, [onSessionSynced, queryClient, refreshProgramOverviews, sessionTableQueryKey]);

  const syncAssignments = useCallback((assignments: readonly ProgramCycleAssignment[] = []) => {
    updateProgramCycleAssignments(queryClient, assignments);
  }, [queryClient]);

  const syncUpdatedSession = useCallback((session: Session) => {
    syncSession(session);
    void queryClient.invalidateQueries({ queryKey: [...sessionQueryKey, session.id, 'roster'] });
    refreshHoursQueries();
  }, [queryClient, refreshHoursQueries, sessionQueryKey, syncSession]);

  const refreshCreatedSessions = useCallback(async () => {
    // Creation cannot establish membership in every filtered collection or buffered range.
    await queryClient.invalidateQueries({ queryKey: sessionTableQueryKey });
    refreshProgramOverviews();
    refreshHoursQueries();
    setCalendarRevision(revision => revision + 1);
  }, [queryClient, refreshHoursQueries, refreshProgramOverviews, sessionTableQueryKey]);

  // Add and edit modal workflow.
  const add = useCallback((context: AddSessionFormContext = {}) => {
    setSessionModalTarget({ mode: 'add', context });
  }, []);

  const edit = useCallback((session: Session) => {
    if (!pendingSessionsRef.current.has(session.id)) {
      setSessionModalTarget({ mode: 'edit', session });
    }
  }, []);

  const closeSessionModal = useCallback(() => {
    setSessionModalTarget(null);
  }, []);

  const runSessionSave = useCallback(async (input: SetSessionInput): Promise<Session> => {
    if (!('id' in input)) return setSession(input);
    if (!startSessionAction(input.id)) throw new Error('Session is being updated. Try again.');

    try {
      return await setSession(input);
    } finally {
      finishSessionAction(input.id);
    }
  }, [finishSessionAction, startSessionAction]);

  const saveSession = useCallback(async (input: SetSessionInput): Promise<void> => {
    const saved = await runSessionSave(input);
    if ('id' in input) {
      syncUpdatedSession(saved);
      return;
    }

    await refreshCreatedSessions();
  }, [refreshCreatedSessions, runSessionSave, syncUpdatedSession]);

  // Attendance modal workflow.
  const openAttendanceModal = useCallback((session: Session, roster: SessionRosterMember[]) => {
    setAttendanceTarget({ session, roster });
  }, []);

  const closeAttendanceModal = useCallback(() => {
    setAttendanceTarget(null);
  }, []);

  const syncAttendance = useCallback((result: SessionAttendanceResult) => {
    syncSession(result.session);
    queryClient.setQueryData([...sessionQueryKey, result.session.id, 'roster'], result.roster);
    for (const youth of result.updatedYouth ?? []) {
      replaceInfiniteListRow(queryClient, ['youth', 'table'], youth);
    }
    if (result.updatedProgramCycle) {
      syncAssignments([result.updatedProgramCycle]);
    }
  }, [queryClient, sessionQueryKey, syncAssignments, syncSession]);

  const saveAttendance = useCallback(async (records: SessionAttendanceRecord[]): Promise<void> => {
    if (!attendanceTarget) return;

    const saved = await setSessionAttendance(attendanceTarget.session.id, records);
    syncAttendance(saved);
  }, [attendanceTarget, syncAttendance]);

  // Calendar move workflow.
  const move = useCallback(async (session: Session, date: string): Promise<Session | null> => {
    if (pendingSessionsRef.current.has(session.id)) return null;
    setMoveError(null);

    try {
      const saved = await runSessionSave({ id: session.id, date });
      const changedCycle = saved.cycleId !== session.cycleId;
      if (changedCycle) {
        await queryClient.cancelQueries({ queryKey: sessionTableQueryKey });
      }

      syncUpdatedSession(saved);
      if (changedCycle) {
        void queryClient.invalidateQueries({ queryKey: sessionTableQueryKey });
      }
      return saved;
    } catch (cause) {
      setMoveError(getErrorMessage(cause, 'Could not move session'));
      return null;
    }
  }, [queryClient, runSessionSave, sessionTableQueryKey, syncUpdatedSession]);

  // Delete confirmation workflow.
  const remove = useCallback((session: Session) => setConfirmAction({
    title: 'Delete Session',
    message: `Delete the ${session.title} session for the ${session.program} program on ${formatShortDate(session.date)}? This cannot be undone.`,
    confirmVariant: 'danger',
    successMessage: 'Session deleted',
    onConfirm: async () => {
      if (!startSessionAction(session.id)) throw new Error('Session is being updated. Try again.');

      try {
        const saved = await deleteSession(session.id);

        syncAssignments(saved.updatedProgramCycles);
        removeInfiniteListRow(queryClient, sessionTableQueryKey, session.id);
        calendarCacheRef.current.remove(session.id);
        setSessionModalTarget(current => (
          current?.mode === 'edit' && current.session.id === session.id ? null : current
        ));
        setAttendanceTarget(current => (
          current?.session.id === session.id ? null : current
        ));
        onSessionRemoved(session.id);
        refreshProgramOverviews();
        refreshHoursQueries();
      } finally {
        finishSessionAction(session.id);
      }
    },
  }), [finishSessionAction, onSessionRemoved, queryClient, refreshHoursQueries, refreshProgramOverviews, sessionTableQueryKey, startSessionAction, syncAssignments]);

  const closeConfirmation = useCallback(() => setConfirmAction(null), []);

  return {
    isSessionPending,
    add,
    edit,
    delete: remove,
    move,
    sessionModal: {
      target: sessionModalTarget,
      save: saveSession,
      close: closeSessionModal,
    },
    attendanceModal: {
      target: attendanceTarget,
      open: openAttendanceModal,
      save: saveAttendance,
      close: closeAttendanceModal,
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
