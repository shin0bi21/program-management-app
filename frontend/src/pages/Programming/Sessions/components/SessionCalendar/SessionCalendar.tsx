import { useEffect, useMemo, type MutableRefObject } from 'react';
import TimelineCalendar from '../../../../../common/components/TimelineCalendar/TimelineCalendar';
import type {
  BuildItemContext,
  ItemCapabilityContext,
  ItemMoveContext,
  RenderRowContext,
} from '../../../../../common/components/TimelineCalendar/types';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/contracts/program.schemas';
import type { DateRange } from '../../../../../common/utils/dateRange';
import type { Session, SessionFilters } from '../../../../../../../backend/src/features/programming/sessions/contracts/session.schemas';
import type { SessionCalendarCache } from '../../types';
import useSessionCalendarData, { getSessionId, getSessionRange } from './hooks/useSessionCalendarData';
import SessionItem from './SessionItem/SessionItem';
import './SessionCalendar.css';
import type useSessionActions from '../../hooks/actions/useSessionActions';
import type useSessionSelection from '../../hooks/selection/useSessionSelection';

const SESSION_CALENDAR_POSITION_KEY = 'resource-calendar:sessions:position';

interface SessionCalendarProps {
  filters: SessionFilters;
  dateRange: DateRange;
  programs: Program[];
  canWrite: boolean;
  actions: Pick<ReturnType<typeof useSessionActions>, 'add' | 'edit' | 'delete' | 'move'>;
  selection: Pick<ReturnType<typeof useSessionSelection>, 'selectedProgramId' | 'selectedSessionId' | 'selectProgram' | 'selectSession' | 'syncSelectedSession'>;
  calendarCacheRef: MutableRefObject<SessionCalendarCache | null>;
}

/**
 * Displays complete sessions through a date-range buffer.
 * @example <SessionCalendar filters={filters} dateRange={dateRange} {...viewProps} />
 */
export default function SessionCalendar({
  filters,
  dateRange,
  programs,
  canWrite,
  actions,
  selection,
  calendarCacheRef,
}: SessionCalendarProps) {
  const { programIds } = filters;
  const { add, edit, delete: remove, move } = actions;
  const { selectedProgramId, selectedSessionId, selectProgram, selectSession, syncSelectedSession } = selection;

  const calendar = useSessionCalendarData(filters, dateRange, calendarCacheRef);
  const loadedSelection = Object.values(calendar.items).flatMap(items => items ?? []).find(session => session.id === selectedSessionId);
  useEffect(() => {
    if (loadedSelection) syncSelectedSession(loadedSelection);
  }, [loadedSelection, syncSelectedSession]);

  const visiblePrograms = useMemo(() => {
    if (!programIds.length) return programs;

    return programs.filter(program => programIds.includes(program.id));
  }, [programIds, programs]);

  /**
   * Displays a shared session with selection and permitted edit/delete actions.
   * @example buildItem(context) // session item for its program row
   */
  function buildItem({ data: session, calendar: itemCalendar }: BuildItemContext<Program, Session>) {
    return (
      <SessionItem
        calendar={itemCalendar}
        session={session}
        selected={session.id === selectedSessionId}
        onEdit={canWrite ? () => edit(session) : undefined}
        onDelete={canWrite ? () => remove(session) : undefined}
      />
    );
  }

  /**
   * Allows dragging upcoming, active sessions.
   * @example getItemCapabilities(context) // draggable flag and resizing disabled
   */
  function getItemCapabilities({ data: session }: ItemCapabilityContext<Program, Session>) {
    const draggable = canWrite
      && !session.cancelledAt
      && session.movable;

    return { draggable, resizable: false };
  }

  /**
   * Reports the requested date to the session mutation owner.
   * @example moveSession(context) // saves the new start day
   */
  async function moveSession({ item: session, nextRange }: ItemMoveContext<Program, Session>) {
    await move(session, nextRange.start);
  }

  return (
    <div className="sessions-calendar-view">
      <TimelineCalendar
        ariaLabel="Sessions calendar"
        dateRange={dateRange}
        positionStorageKey={SESSION_CALENDAR_POSITION_KEY}
        onPeriodsBuilt={calendar.onPeriodsBuilt}
        onInitialPeriods={calendar.initialize}
        onPeriodsReset={calendar.reset}
        error={calendar.error}
        errorTitle="Sessions calendar unavailable"
        onRetry={calendar.retry}

        rows={visiblePrograms}
        rowHeader="Program"
        getRowId={getProgramId}
        renderRow={renderProgramRow}
        selectedRowId={selectedProgramId}
        onRowSelect={selectProgram}

        items={calendar.items}
        getItemId={getSessionId}
        getItemRange={getSessionRange}
        buildItem={buildItem}

        getItemCapabilities={getItemCapabilities}
        onItemActivate={({ data: session }) => selectSession(session)}
        onItemMove={canWrite ? moveSession : undefined}
        canItemMove={canMoveWithinProgram}

        onCellActivate={canWrite ? ({ row, period }) => add({ programId: row.id, date: period.key }) : undefined}
      />
    </div>
  );
}

/** Returns a program's stable resource key. @example getProgramId(program) // program.id */
function getProgramId(program: Program) {
  return program.id;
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
