import { useEffect, useMemo, type MutableRefObject } from 'react';
import TimelineCalendar from '../../../../../common/components/TimelineCalendar/TimelineCalendar';
import type {
  BuildItemContext,
  ItemMoveContext,
  RenderRowContext,
} from '../../../../../common/components/TimelineCalendar/types';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';
import type { DateRange } from '../../../../../common/utils/dateRange';
import type { Session, SessionFilters } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionCalendarCache } from '../../types';
import useSessionCalendarData, { getSessionId, getSessionRange } from './hooks/useSessionCalendarData';
import SessionItem from './SessionItem/SessionItem';
import type useSessionActions from '../../hooks/actions/useSessionActions';
import type useSessionSelection from '../../hooks/selection/useSessionSelection';

const SESSION_CALENDAR_POSITION_KEY = 'resource-calendar:sessions:position';

interface SessionCalendarProps {
  ready?: boolean;
  revision?: number;
  filters: SessionFilters;
  dateRange?: DateRange | null;
  programs: Program[];
  cycles: readonly CycleReference[];
  canWrite: boolean;
  actions: Pick<ReturnType<typeof useSessionActions>, 'add' | 'edit' | 'delete' | 'move'>;
  selection: Pick<ReturnType<typeof useSessionSelection>, 'selectedProgramId' | 'selectedSessionId' | 'selectProgram' | 'selectSession' | 'syncSelectedSession'>;
  calendarCacheRef: MutableRefObject<SessionCalendarCache | null>;
}

/**
 * Displays complete sessions through a date-range buffer.
 * @example <SessionCalendar ready={preferences.ready} filters={filters} {...viewProps} />
 */
export default function SessionCalendar({
  ready = true,
  revision = 0,
  filters,
  dateRange,
  programs,
  cycles,
  canWrite,
  actions,
  selection,
  calendarCacheRef,
}: SessionCalendarProps) {
  const { programIds } = filters;
  const { add, edit, delete: remove, move } = actions;
  const { selectedProgramId, selectedSessionId, selectProgram, selectSession, syncSelectedSession } = selection;

  const calendar = useSessionCalendarData(filters, dateRange, cycles, calendarCacheRef, ready, revision);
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
   * Reports the requested date to the session mutation owner.
   * @example moveSession(context) // saves the new start day
   */
  async function moveSession({ item: session, nextRange }: ItemMoveContext<Program, Session>) {
    await move(session, nextRange.start);
  }

  return (
    <TimelineCalendar
      ariaLabel="Sessions calendar"
      dateRange={dateRange ?? undefined}
      positionStorageKey={SESSION_CALENDAR_POSITION_KEY}
      onPeriodsBuilt={calendar.onPeriodsBuilt}
      onInitialPeriods={calendar.initialize}
      onPeriodsReset={calendar.reset}
      loading={calendar.loading}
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

      getItemCapabilities={() => ({ draggable: canWrite, resizable: false })}
      onItemActivate={({ data: session }) => selectSession(session)}
      onItemMove={canWrite ? moveSession : undefined}
      canItemMove={canMoveWithinProgram}

      onCellActivate={canWrite ? ({ row, period }) => add({ programId: row.id, date: period.key }) : undefined}
    />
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
