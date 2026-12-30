import { useCallback, useMemo } from 'react';
import TimelineCalendar from '../../../../../common/components/TimelineCalendar/TimelineCalendar';
import useCalendarPreference from '../../../../../common/features/Preferences/device/calendar/useCalendarPreference';
import type {
  ItemMoveContext,
  RenderRowContext,
} from '../../../../../common/components/TimelineCalendar/types';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { DateRange } from '../../../../../common/utils/dateRange';
import type { Session, SessionFilters } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import useSessionCalendarData from './hooks/useSessionCalendarData';
import buildSessionItem from './SessionItem/SessionItem';
import type useSessionActions from '../../hooks/actions/useSessionActions';
import type useSessionSelection from '../../hooks/selection/useSessionSelection';

interface SessionCalendarProps {
  ready?: boolean;
  revision?: number;
  filters: SessionFilters;
  dateRange?: DateRange;
  programs: Program[];
  cycles: readonly CycleReference[];
  canWrite: boolean;
  actions: Pick<ReturnType<typeof useSessionActions>, 'add' | 'edit' | 'delete' | 'move'>;
  selection: Pick<ReturnType<typeof useSessionSelection>, 'selectedProgramId' | 'selectedSessionId' | 'selectProgram' | 'selectSession'>;
  calendarCacheRef: ReturnType<typeof useSessionActions>['calendarCacheRef'];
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
  const { selectedProgramId, selectedSessionId, selectProgram, selectSession } = selection;

  const { position, setPosition } = useCalendarPreference('session-preferences');
  const calendar = useSessionCalendarData(filters, dateRange, cycles, calendarCacheRef, ready, revision);

  const visiblePrograms = useMemo(() => {
    if (!dateRange) return [];
    if (!programIds.length) return programs;

    return programs.filter(program => programIds.includes(program.id));
  }, [dateRange, programIds, programs]);

  const getItem = useCallback((session: Session) => ({
    ...buildSessionItem(session, {
      onEdit: canWrite ? () => edit(session) : undefined,
      onDelete: canWrite ? () => remove(session) : undefined,
    }),
    draggable: canWrite,
  }), [canWrite, edit, remove]);

  /**
   * Reports the requested date to the session mutation owner.
   * @example moveSession(context) // saves the new start day
   */
  async function moveSession({ record: session, nextRange }: ItemMoveContext<Program, Session>) {
    await move(session, nextRange.start);
  }

  return (
    <TimelineCalendar
      ariaLabel="Sessions calendar"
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
      onItemMove={moveSession}
      canItemMove={canMoveWithinProgram}

      onCellActivate={canWrite ? ({ row, period }) => add({ programId: row.id, date: period.key }) : undefined}
    />
  );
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
