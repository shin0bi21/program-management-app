import type { DateRange } from '../../../../../common/utils/dateRange';
import { useCallback, useMemo, type MutableRefObject } from 'react';
import TimelineCalendar from '../../../../../common/components/TimelineCalendar/TimelineCalendar';
import type {
  BuildItemContext,
  CalendarCellContext,
  ItemCapabilityContext,
  ItemMoveContext,
  RenderRowContext,
} from '../../../../../common/components/TimelineCalendar/types';
import { formatCompactPersonName } from '../../../../../common/utils/name';
import type { CycleReference, StaffReference } from '../../../../../../../backend/src/features/referenceData/contracts/referenceData.schemas';
import type { HoursCalendarCache } from '../../types';
import type { Hours, HoursFilters } from '../../../../../../../backend/src/features/staff/hours/contracts/hours.schemas';
import HoursCalendarItem from './HoursItem/HoursItem';
import useHoursCalendarData from './hooks/useHoursCalendarData';

import './HoursCalendar.css';
import type useHoursActions from '../../hooks/actions/useHoursActions';
import type useHoursSelection from '../../hooks/selection/useHoursSelection';

const HOURS_CALENDAR_POSITION_KEY = 'resource-calendar:hours:position';

interface HoursCalendarProps {
  staff: StaffReference[];
  cycles: readonly CycleReference[];
  filters: HoursFilters;
  dateRange: DateRange;
  canWrite: boolean;
  calendarCacheRef: MutableRefObject<HoursCalendarCache | null>;
  actions: Pick<ReturnType<typeof useHoursActions>, 'add' | 'edit' | 'move' | 'delete'>;
  selection: Pick<ReturnType<typeof useHoursSelection>, 'selectedStaff' | 'selectStaff'>;
}

/**
 * Displays Hours rows from the calendar range buffer.
 * @example <HoursCalendar filters={filters} {...viewProps} />
 */
export default function HoursCalendar({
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
  const calendar = useHoursCalendarData(filters, dateRange, cycles, calendarCacheRef);

  const visibleStaff = useMemo(() => {
    if (!staffIds.length) return staff;

    return staff.filter(staffMember => staffIds.includes(staffMember.id));
  }, [staffIds, staff]);

  const buildItem = useCallback(({
    row,
    data,
    calendar: itemCalendar,
  }: BuildItemContext<StaffReference, Hours>) => {
    const entry = data;
    const canModifyEntry = canWrite && row.writable;

    return (
      <HoursCalendarItem
        calendar={itemCalendar}
        item={entry}
        onEdit={canModifyEntry ? () => edit(entry) : undefined}
        onDelete={canModifyEntry ? () => deleteHours(entry) : undefined}
      />
    );
  }, [canWrite, deleteHours, edit]);

  /**
   * Allows dragging only writable entries without session-owned placement.
   * @example getItemCapabilities(context) // { draggable: false } for a session entry
   */
  function getItemCapabilities({ row, data }: ItemCapabilityContext<StaffReference, Hours>) {
    const entry = data;
    const draggable = canWrite && row.writable && !entry.sessionId;

    return { draggable };
  }

  /**
   * Sends the destination day to page-owned placement actions.
   * @example moveHours(context) // saves context.nextRange.start
   */
  function moveHours({ item, nextRange }: ItemMoveContext<StaffReference, Hours>) {
    return move(item, nextRange.start);
  }

  /**
   * Offers source-specific entry creation for a writable staff member and day.
   * @example getCellActions(context) // [] for a read-only staff member
   */
  function getCellActions({ row, period }: CalendarCellContext<StaffReference, Hours>) {
    if (!row.writable) return [];

    const target = { staffId: row.id, date: period.key };

    return [
      { id: 'regular', label: 'Log hours', onSelect: () => add({ ...target, type: 'regular' }) },
      { id: 'session', label: 'Log session', onSelect: () => add({ ...target, type: 'session' }) },
    ];
  }

  return (
    <TimelineCalendar<StaffReference, Hours>
      ariaLabel="Staff hours calendar"
      dateRange={dateRange}
      positionStorageKey={HOURS_CALENDAR_POSITION_KEY}
      onPeriodsBuilt={calendar.onPeriodsBuilt}
      onInitialPeriods={calendar.initialize}
      onPeriodsReset={calendar.reset}
      error={calendar.error}
      errorTitle="Hours calendar unavailable"
      onRetry={calendar.retry}

      rows={visibleStaff}
      rowHeader="Name"
      getRowId={getStaffId}
      renderRow={renderStaffRow}
      selectedRowId={selection.selectedStaff?.id}
      onRowSelect={row => selection.selectStaff(row.id)}

      items={calendar.items}
      getItemId={getHoursItemId}
      getItemRange={getHoursItemRange}
      buildItem={buildItem}

      getItemCapabilities={getItemCapabilities}
      onItemMove={canWrite ? moveHours : undefined}
      canItemMove={canMoveWithinStaff}

      getCellActions={canWrite ? getCellActions : undefined}
    />
  );
}

/** Identifies a staff calendar row. @example getStaffId(staff) // staff.id */
function getStaffId(staffMember: StaffReference) {
  return staffMember.id;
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

/** Identifies a saved entry in a calendar membership index. @example getHoursItemId(entry) // entry.id */
function getHoursItemId(item: Hours) {
  return item.id;
}
/** Places an entry on its logged day. @example getHoursItemRange(entry) // { start: entry.date, end: entry.date } */
function getHoursItemRange(data: Hours) {
  return { start: data.date, end: data.date };
}

/**
 * Allows a move only within the same writable staff row.
 * @example canMoveWithinStaff(context) // false when destination staff differs
 */
function canMoveWithinStaff({ row, destinationRow }: ItemMoveContext<StaffReference, Hours>) {
  return row.writable && row.id === destinationRow.id;
}
