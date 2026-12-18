import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';

import type { ConfirmAction } from '../../../../../common/components/ConfirmModal/types';
import {
  deleteSession,
  setSession,
  setSessionAttendance,
} from '../../api/sessions.api';
import type { SetSessionAttendanceInput, SetSessionAttendanceResult, SetSessionInput, Session, SessionRosterMember } from '../../../../../../../backend/src/features/programming/sessions/contracts/session.schemas';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/features/programming/programs/contracts/programCycle.schemas';
import { updateProgramCycleAssignments } from '../../../Programs/hooks/actions/programCycleAssignmentCache';
import type { AddSessionFormContext, SessionCalendarCache, SessionModalTarget } from '../../types';
import { formatShortDate } from '../../../../../common/utils/date';
import { getErrorMessage } from '../../../../../http/errors';

interface SessionAttendanceTarget {
  session: Session;
  roster: SessionRosterMember[];
}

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
  const [sessionModalTarget, setSessionModalTarget] = useState<SessionModalTarget | null>(null);
  const [attendanceTarget, setAttendanceTarget] = useState<SessionAttendanceTarget | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [calendarRevision, setCalendarRevision] = useState(0);
  const calendarCacheRef = useRef<SessionCalendarCache | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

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
    calendarCacheRef.current?.upsert(session);
    onSessionSynced(session);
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
    setSessionModalTarget({ mode: 'edit', session });
  }, []);

  const closeSessionModal = useCallback(() => {
    setSessionModalTarget(null);
  }, []);

  const saveSession = useCallback(async (input: SetSessionInput, id?: Session['id']) => {
    const saved = await setSession(input, id);
    if (id) {
      syncUpdatedSession(saved);
      return;
    }

    await refreshCreatedSessions();
  }, [refreshCreatedSessions, syncUpdatedSession]);

  // Attendance modal workflow.
  const openAttendanceModal = useCallback((session: Session, roster: SessionRosterMember[]) => {
    setAttendanceTarget({ session, roster });
  }, []);

  const closeAttendanceModal = useCallback(() => {
    setAttendanceTarget(null);
  }, []);

  const syncAttendance = useCallback((result: SetSessionAttendanceResult) => {
    syncSession(result.session);
    queryClient.setQueryData([...sessionQueryKey, result.session.id, 'roster'], result.roster);
    for (const youth of result.updatedYouth ?? []) {
      replaceInfiniteListRow(queryClient, ['youth', 'table'], youth);
    }
    if (result.updatedProgramCycle) {
      syncAssignments([result.updatedProgramCycle]);
    }
  }, [queryClient, sessionQueryKey, syncAssignments, syncSession]);

  const saveAttendance = useCallback(async (records: SetSessionAttendanceInput['records']) => {
    if (!attendanceTarget) return;

    const saved = await setSessionAttendance(attendanceTarget.session.id, records);
    syncAttendance(saved);
  }, [attendanceTarget, syncAttendance]);

  // Calendar move workflow.
  const move = useCallback(async (session: Session, date: string) => {
    setActionError(null);

    try {
      const saved = await setSession({ date }, session.id);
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
      setActionError(getErrorMessage(cause, 'Could not move session'));
      return null;
    }
  }, [queryClient, sessionTableQueryKey, syncUpdatedSession]);

  // Delete confirmation workflow.
  const remove = useCallback((session: Session) => setConfirmAction({
    title: 'Delete Session',
    message: `Delete the ${session.title} session for the ${session.program} program on ${formatShortDate(session.date)}? This cannot be undone.`,
    action: 'delete',
    onConfirm: async () => {
      const saved = await deleteSession(session.id);

      syncAssignments(saved.updatedProgramCycles);
      removeInfiniteListRow(queryClient, sessionTableQueryKey, session.id);
      calendarCacheRef.current?.remove(session.id);
      setSessionModalTarget(current => (
        current?.mode === 'edit' && current.session.id === session.id ? null : current
      ));
      setAttendanceTarget(current => (
        current?.session.id === session.id ? null : current
      ));
      onSessionRemoved(session.id);
      refreshProgramOverviews();
      refreshHoursQueries();
    },
  }), [onSessionRemoved, queryClient, refreshHoursQueries, refreshProgramOverviews, sessionTableQueryKey, syncAssignments]);

  const closeConfirmation = useCallback(() => setConfirmAction(null), []);

  return {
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
    actionError,
    calendarRevision,
    calendarCacheRef,
  };
}
