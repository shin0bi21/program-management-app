import { useCallback, useMemo } from 'react';
import type { DateRange } from '../../../../../common/utils/dateRange';
import TimelineCalendar from '../../../../../common/components/TimelineCalendar/TimelineCalendar';
import useCalendarPreference from '../../../../../common/features/Preferences/device/calendar/useCalendarPreference';
import type {
  CalendarCellContext,
  ItemMoveContext,
  RenderRowContext,
} from '../../../../../common/components/TimelineCalendar/types';
import { formatCompactPersonName } from '../../../../../common/utils/name';
import type { StaffReference } from '../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { Hours, HoursFilters } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import buildHoursItem from './HoursItem/HoursItem';
import useHoursCalendarData from './hooks/useHoursCalendarData';
import type useHoursActions from '../../hooks/actions/useHoursActions';
import type useHoursSelection from '../../hooks/selection/useHoursSelection';
import './HoursCalendar.css';

interface HoursCalendarProps {
  ready?: boolean;
  staff: StaffReference[];
  cycles: readonly CycleReference[];
  filters: HoursFilters;
  dateRange?: DateRange;
  canWrite: boolean;
  calendarCacheRef: ReturnType<typeof useHoursActions>['calendarCacheRef'];
  actions: Pick<ReturnType<typeof useHoursActions>, 'add' | 'edit' | 'move' | 'delete'>;
  selection: Pick<ReturnType<typeof useHoursSelection>, 'selectedStaff' | 'selectStaff'>;
}

/**
 * Displays Hours rows from the calendar range buffer.
 * @example <HoursCalendar ready={preferences.ready} filters={filters} {...viewProps} />
 */
export default function HoursCalendar({
  ready = true,
  staff,
  cycles,
  filters,
  dateRange,
  canWrite,
  calendarCacheRef,
  actions,
  selection,
}: HoursCalendarProps) {
  const { add, edit, move, delete: deleteHours } = actions;
  const { staffIds } = filters;
  const { position, setPosition } = useCalendarPreference('hours-preferences');
  const calendar = useHoursCalendarData(filters, dateRange, cycles, calendarCacheRef, ready);

  const visibleStaff = useMemo(() => {
    if (!dateRange) return [];
    if (!staffIds.length) return staff;

    return staff.filter(staffMember => staffIds.includes(staffMember.id));
  }, [dateRange, staffIds, staff]);

  const getItem = useCallback((entry: Hours, row: StaffReference) => {
    const canModifyEntry = canWrite && row.writable;

    return {
      ...buildHoursItem(entry, {
        onEdit: canModifyEntry ? () => edit(entry) : undefined,
        onDelete: canModifyEntry ? () => deleteHours(entry) : undefined,
      }),
      draggable: canModifyEntry,
    };
  }, [canWrite, deleteHours, edit]);

  /**
   * Sends the destination day to page-owned placement actions.
   * @example moveHours(context) // saves context.nextRange.start
   */
  function moveHours({ record: entry, nextRange }: ItemMoveContext<StaffReference, Hours>) {
    return move(entry, nextRange.start);
  }

  /**
   * Opens the Hours form with the selected staff member and day.
   * @example addHours(context) // opens the prefilled form
   */
  function addHours({ row, period }: CalendarCellContext<StaffReference>) {
    add({ staffId: row.id, date: period.key });
  }

  return (
    <TimelineCalendar<StaffReference, Hours>
      ariaLabel="Staff hours calendar"
      dateRange={dateRange}
      position={position}
      onPositionChange={setPosition}
      onPeriodsBuilt={calendar.onPeriodsBuilt}
      onInitialPeriods={calendar.initialize}
      onPeriodsReset={calendar.reset}
      loading={calendar.loading}
      error={calendar.error}
      errorTitle="Hours calendar unavailable"
      onRetry={calendar.retry}

      rows={visibleStaff}
      rowHeader="Name"
      renderRow={renderStaffRow}
      selectedRowId={selection.selectedStaff?.id}
      onRowSelect={row => selection.selectStaff(row.id)}

      records={calendar.records}
      getItem={getItem}

      onItemMove={moveHours}
      canItemMove={canMoveWithinStaff}

      onCellActivate={canWrite ? addHours : undefined}
      canActivateRowCells={isWritableStaff}
    />
  );
}

/**
 * Displays the staff member for a calendar row.
 * @example renderStaffRow(context) // compact staff name
 */
function renderStaffRow({ row }: RenderRowContext<StaffReference>) {
  return (
    <span className="hours-calendar-staff-name" aria-label={`${row.firstName} ${row.lastName}`}>
      {formatCompactPersonName(row.firstName, row.lastName)}
    </span>
  );
}

/**
 * Allows a move only within the same staff row.
 * @example canMoveWithinStaff(context) // false when destination staff differs
 */
function canMoveWithinStaff({ row, destinationRow }: ItemMoveContext<StaffReference, Hours>) {
  return row.id === destinationRow.id;
}

/** Reports whether hours can be logged in a staff row. @example isWritableStaff(staffMember) // staffMember.writable */
function isWritableStaff(staffMember: StaffReference) {
  return staffMember.writable;
}
