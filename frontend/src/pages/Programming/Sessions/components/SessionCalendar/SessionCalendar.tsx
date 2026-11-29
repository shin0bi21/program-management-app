import { useEffect, useMemo, type MutableRefObject, type ReactElement } from 'react';
import TimelineCalendar from '../../../../../common/components/TimelineCalendar/TimelineCalendar';
import UnavailableState from '../../../../../common/components/UnavailableState/UnavailableState';
import usePageMessageReporter from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type {
  BuildItemContext,
  ItemCapabilityContext,
  ItemMoveContext,
  RenderRowContext,
} from '../../../../../common/components/TimelineCalendar/types';
import type { Program } from '../../../Programs/types';
import type { DateRange } from '../../../../../common/utils/dateRange';
import type { Session } from '../../../../../common/features/programming/sessions/types';
import type { SessionSelection } from '../../hooks/selection/useSessionSelection';
import type { SessionActions, SessionCalendarCache, SessionFilters } from '../../types';
import useSessionCalendarData, { getSessionId, getSessionRange } from './hooks/useSessionCalendarData';
import SessionItem from './SessionItem/SessionItem';
import './SessionCalendar.css';

const SESSION_CALENDAR_POSITION_KEY = 'resource-calendar:sessions:position';

interface SessionCalendarProps {
  filters: SessionFilters;
  dateRange?: DateRange;
  programs: Program[];
  canWrite: boolean;
  actions: Pick<SessionActions, 'isSessionPending' | 'add' | 'edit' | 'delete' | 'move'>;
  selection: Pick<SessionSelection, 'selectedProgramId' | 'selectedSessionId' | 'selectProgram' | 'selectSession' | 'syncSelectedSession'>;
  calendarCacheRef: MutableRefObject<SessionCalendarCache>;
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
}: SessionCalendarProps): ReactElement {
  const { programIds } = filters;
  const { isSessionPending, add, edit, delete: remove, move } = actions;
  const { selectedProgramId, selectedSessionId, selectProgram, selectSession, syncSelectedSession } = selection;

  const calendar = useSessionCalendarData(filters, dateRange, calendarCacheRef);
  const loadedSelection = Object.values(calendar.items).flatMap(items => items ?? []).find(session => session.id === selectedSessionId);
  useEffect(() => {
    if (loadedSelection) syncSelectedSession(loadedSelection);
  }, [loadedSelection, syncSelectedSession]);

  const retryAction = useMemo(() => ({ label: 'Retry', onClick: calendar.retry }), [calendar.retry]);
  usePageMessageReporter(undefined, calendar.error, retryAction);

  const visiblePrograms = useMemo(() => {
    if (!programIds.length) return programs;

    return programs.filter(program => programIds.includes(program.id));
  }, [programIds, programs]);

  /**
   * Displays a shared session with selection and permitted edit/delete actions.
   * @example buildItem(context) // session item for its program row
   */
  function buildItem({ data: session, calendar: itemCalendar }: BuildItemContext<Program, Session>) {
    const isPending = isSessionPending(session.id);

    return (
      <SessionItem
        calendar={itemCalendar}
        session={session}
        selected={session.id === selectedSessionId}
        onEdit={canWrite && !isPending ? () => edit(session) : undefined}
        onDelete={canWrite && !isPending ? () => remove(session) : undefined}
      />
    );
  }

  /**
   * Allows dragging upcoming, active sessions when no mutation is pending.
   * @example getItemCapabilities(context) // draggable flag and resizing disabled
   */
  function getItemCapabilities({ data: session }: ItemCapabilityContext<Program, Session>) {
    const draggable = canWrite
      && !session.cancelledAt
      && session.movable
      && !isSessionPending(session.id);

    return { draggable, resizable: false };
  }

  /**
   * Reports the requested date to the session mutation owner.
   * @example moveSession(context) // saves the new start day
   */
  async function moveSession({ item: session, nextRange }: ItemMoveContext<Program, Session>) {
    await move(session, nextRange.start);
  }

  if (calendar.error) {
    return <UnavailableState title="Sessions calendar unavailable" onRetry={calendar.retry} />;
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
