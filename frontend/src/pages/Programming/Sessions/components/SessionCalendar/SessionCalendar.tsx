import { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import Button from '../../../../../common/components/Button/Button';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import MessageOverlay from '../../../../../common/components/MessageOverlay/MessageOverlay';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import TimelineCalendar from '../../../../../common/components/TimelineCalendar/TimelineCalendar';
import useCalendarPreference from '../../../../../common/features/Preferences/device/calendar/useCalendarPreference';
import type {
  ItemMoveContext,
  RenderRowContext,
} from '../../../../../common/components/TimelineCalendar/types';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { DateRange } from '../../../../../common/utils/dateRange';
import { formatShortDate } from '../../../../../common/utils/date';
import { getErrorMessage } from '../../../../../http/errors';
import type { Session, SessionFilters } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import SessionModal, { type SessionModalProps } from '../SessionModal/SessionModal';
import useSessionCalendarData from './hooks/useSessionCalendarData';
import buildSessionItem from './SessionItem/SessionItem';
import { deleteSession, setSession } from '../../api/sessions.api';
import type useSessionSelection from '../../hooks/selection/useSessionSelection';

interface SessionCalendarProps {
  queryKey: readonly unknown[];
  ready?: boolean;
  filters: SessionFilters;
  dateRange?: DateRange;
  programs: Program[];
  cycles: readonly CycleReference[];
  canWrite: boolean;
  selection: Pick<
    ReturnType<typeof useSessionSelection>,
    'selectedProgramId' | 'selectedSessionId' | 'selectProgram' | 'selectSession' | 'syncSelectedSession' | 'removeSelectedSession'
  >;
}

/**
 * Displays sessions by program and day, and saves the changes made on the calendar.
 * @param props.queryKey - Page namespace for session queries.
 * @param props.selection - Shared program and session selection, told about each saved or deleted session.
 * @example <SessionCalendar ready={preferences.ready} filters={filters} {...viewProps} />
 */
export default function SessionCalendar({
  queryKey,
  ready = true,
  filters,
  dateRange,
  programs,
  cycles,
  canWrite,
  selection,
}: SessionCalendarProps) {
  const { programIds } = filters;
  const { selectedProgramId, selectedSessionId, selectProgram, selectSession, syncSelectedSession, removeSelectedSession } = selection;
  const queryClient = useQueryClient();
  const openModal = useOpenModal();
  const [actionError, setActionError] = useState<string | null>(null);
  const [calendarRevision, setCalendarRevision] = useState(0);
  const { position, setPosition } = useCalendarPreference('session-preferences');
  const calendar = useSessionCalendarData(filters, dateRange, cycles, ready, calendarRevision);
  const { upsertRecord, removeRecord } = calendar;

  const visiblePrograms = useMemo(() => {
    if (!dateRange) return [];
    if (!programIds.length) return programs;

    return programs.filter(program => programIds.includes(program.id));
  }, [dateRange, programIds, programs]);

  // Cache synchronization.
  const syncUpdatedSession = useCallback((session: Session, previousDate: string) => {
    upsertRecord(session);
    syncSelectedSession(session);
    if (session.date !== previousDate) {
      void queryClient.invalidateQueries({ queryKey: [...queryKey, session.id, 'roster'] });
    }
  }, [queryClient, queryKey, syncSelectedSession, upsertRecord]);

  // Add and edit workflows.
  const add = useCallback((context: SessionModalProps['context']) => {
    openModal(SessionModal, {
      context,
      // Only the server knows whether a new session matches the filters.
      onSaved: () => setCalendarRevision(revision => revision + 1),
    });
  }, [openModal]);

  const edit = useCallback((session: Session) => {
    openModal(SessionModal, { session, onSaved: saved => syncUpdatedSession(saved, session.date) });
  }, [openModal, syncUpdatedSession]);

  // Placement workflow (drag-and-drop move).
  const move = useCallback(async (session: Session, date: string) => {
    setActionError(null);

    try {
      const saved = await setSession({
        programId: session.programId,
        sessionType: session.sessionType,
        title: session.title,
        date,
        startTime: session.startTime,
        endTime: session.endTime,
        description: session.description,
      }, session.id);
      syncUpdatedSession(saved, session.date);
    } catch (cause) {
      setActionError(getErrorMessage(cause, 'Could not move session'));
    }
  }, [syncUpdatedSession]);

  // Delete workflow (confirmation and removal).
  const remove = useCallback((session: Session) => openModal(ConfirmModal, {
    title: 'Delete Session',
    message: `Delete the ${session.title} session for the ${session.program} program on ${formatShortDate(session.date)}? This cannot be undone.`,
    action: 'delete',
    onConfirm: async () => {
      await deleteSession(session.id);

      removeRecord(session);
      removeSelectedSession(session.id);
    },
  }), [openModal, removeRecord, removeSelectedSession]);

  const getItem = useCallback((session: Session) => ({
    ...buildSessionItem(session, {
      onEdit: canWrite ? () => edit(session) : undefined,
      onDelete: canWrite ? () => remove(session) : undefined,
    }),
    draggable: canWrite,
  }), [canWrite, edit, remove]);

  return <>
    <MessageOverlay messages={[actionError]} />
    <TimelineCalendar
      ariaLabel="Sessions calendar"
      actions={canWrite && <Button onClick={() => add({ programId: selectedProgramId ?? undefined })}>+ Add</Button>}
      dateRange={dateRange}
      position={position}
      onPositionChange={setPosition}
      onPeriodsBuilt={calendar.onPeriodsBuilt}
      onInitialPeriods={calendar.initialize}
      onPeriodsReset={calendar.reset}
      loading={calendar.loading}
      error={calendar.error}
      errorTitle="Sessions calendar unavailable"
      onRetry={calendar.retry}

      rows={visiblePrograms}
      rowHeader="Program"
      renderRow={renderProgramRow}
      selectedRowId={selectedProgramId}
      onRowSelect={selectProgram}

      records={calendar.records}
      getItem={getItem}
      selectedItemId={selectedSessionId}

      onItemActivate={({ record: session }) => selectSession(session)}
      onItemMove={({ record, nextRange }) => move(record, nextRange.start)}
      canItemMove={canMoveWithinProgram}

      onCellActivate={canWrite ? ({ row, period }) => add({ programId: row.id, date: period.key }) : undefined}
    />
  </>;
}

/**
 * Displays the program name in a calendar resource header.
 * @example renderProgramRow(context) // program display name
 */
function renderProgramRow({ row }: RenderRowContext<Program>) {
  return <span>{row.title}</span>;
}

/**
 * Restricts session moves to their existing program.
 * @example canMoveWithinProgram(context) // false for a different program
 */
function canMoveWithinProgram({ row, destinationRow }: ItemMoveContext<Program, Session>) {
  return row.id === destinationRow.id;
}
