import { getBoundedDate } from '../../utils/dateRange';
import { getDate } from '../../utils/date';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import MessageOverlay from '../MessageOverlay/MessageOverlay';
import { usePeriodVirtualization } from './hooks/usePeriodVirtualization/usePeriodVirtualization';
import { usePointerSession } from './hooks/usePointerSession/usePointerSession';
import { useRowVirtualization } from './hooks/useRowVirtualization/useRowVirtualization';
import { useToday } from './hooks/useToday/useToday';
import Toolbar from './components/Toolbar/Toolbar';
import Grid from './components/Grid/Grid';
import { addDays } from './utils/periods';
import {
  TimelineCalendarContext,
  type ItemEnvironment,
  type ItemInteractionState,
  type TimelineCalendarContextValue,
} from './calendarContext';
import { PERIOD_WIDTH, ROW_HEADER_WIDTH, ROW_HEIGHT, type CalendarRecord, type TimelineCalendarProps } from './types';
import './TimelineCalendar.css';

const NAVIGATION_DAYS = 7;

/**
 * Displays items across date columns and resource rows, rendering only the nearby rows/columns.
 * The position is read once on mount; callers own item updates and handle rejected save requests.
 * @param props.rows - Resources shown down the calendar, such as staff members or programs.
 * @param props.records - Source records grouped by resource row ID, such as each staff member's tasks.
 * @param props.getItem - Converts a record into the item the calendar shows; keep it stable so unchanged rows are not rebuilt.
 * @param props.dateRange - Earliest/latest dates the user may navigate to; both included.
 * @param props.position - Saved position to open at instead of initialDate.
 * @param props.onPositionChange - Reports the position to save after horizontal scrolling or navigation; keep it stable.
 * @param props.onRowSelect - Reports the selected resource and whether a row header or item selected it.
 * @param props.onItemMove - Saves an item's new date range and destination resource.
 * @param props.onItemResize - Saves an item's changed start or end date.
 * @param props.loading - Covers the calendar with one centered loading overlay while initial data loads.
 * @example With staff rows and task items, a May 1–3 task spans three day columns in its assignee's row.
 */
export default function TimelineCalendar<TRow extends CalendarRecord, TRecord extends CalendarRecord>({
  // Accessibility
  ariaLabel = 'Timeline calendar',

  // Periods and range loading
  initialDate = getDate(),
  position,
  onPositionChange,
  dateRange,
  onInitialPeriods,
  onPeriodsBuilt,
  onPeriodsReset,

  // Rows and selection
  rows,
  rowHeader = 'Row',
  renderRow,
  selectedRowId,
  onRowSelect,

  // Item data and rendering
  records,
  getItem,
  selectedItemId,

  // Item interactions
  onItemActivate,
  canItemMove,
  onItemMove,
  onItemResize,

  // Cell actions
  onCellActivate,
  canActivateRowCells,

  // Availability and error reporting
  loading = false,
  error = null,
  errorTitle = 'Calendar unavailable',
  onRetry,
}: TimelineCalendarProps<TRow, TRecord>) {
  const [initialPosition] = useState(() => position ?? { date: initialDate, offset: 0 });
  const [navigationAnchor, setNavigationAnchor] = useState(() => initialPosition.date);

  const { periods, allPeriods, viewportRef, goToDate, visibleYear, leadingPeriodWidth, trailingPeriodWidth } = usePeriodVirtualization({
    initialDate: initialPosition.date,
    initialOffset: initialPosition.offset,
    onPositionChange,
    dateRange,
    onPeriodsBuilt,
    onInitialPeriods,
    onPeriodsReset,
  });

  const visibleRows = useRowVirtualization(rows, viewportRef);

  const gridColumns = `${ROW_HEADER_WIDTH}px ${leadingPeriodWidth}px repeat(${periods.length}, ${PERIOD_WIDTH}px) ${trailingPeriodWidth}px`;
  const { today, refreshDate } = useToday();
  const todayIsInRange = today >= allPeriods[0].start && today < allPeriods[allPeriods.length - 1].end;

  const pointer = usePointerSession();
  const latestState: ItemInteractionState = {
    periods: allPeriods, rows,
    onRowSelect, onItemActivate, onCellActivate,
    canItemMove, onItemMove, onItemResize,
  };
  const stateRef = useRef(latestState);
  useLayoutEffect(() => {
    // Active sessions and event handlers always read committed props without re-rendering rows.
    stateRef.current = latestState;
  });

  const itemEnvironment = useMemo<ItemEnvironment>(() => ({
    viewportRef,
    onPointerSessionRequest: pointer.startPointerSession,
    onClickSuppressionRequest: pointer.suppressNextClick,
    isClickSuppressed: pointer.isClickSuppressed,
  }), [viewportRef, pointer.startPointerSession, pointer.suppressNextClick, pointer.isClickSuppressed]);

  const rowSelectable = Boolean(onRowSelect);
  const cellsActivatable = Boolean(onCellActivate);

  const calendarContext = useMemo<TimelineCalendarContextValue>(() => ({
    gridColumns, leadingPeriodWidth, periods, today,
    rowHeader, renderRow, rowSelectable, canActivateRowCells, cellsActivatable,
    getItem, itemEnvironment, stateRef,
  }), [
    gridColumns, leadingPeriodWidth, periods, today,
    rowHeader, renderRow, rowSelectable, canActivateRowCells, cellsActivatable,
    getItem, itemEnvironment,
  ]);

  /**
   * Moves the navigation anchor one week and clamps it to the applied range before scrolling.
   * @example Navigating beyond an applied May 1–3 range stops at May 3.
   */
  function navigateCalendar(direction: 'previous' | 'next') {
    const currentAnchor = getBoundedDate(navigationAnchor, dateRange);
    const requestedAnchor = addDays(currentAnchor, direction === 'previous' ? -NAVIGATION_DAYS : NAVIGATION_DAYS);
    const nextAnchor = getBoundedDate(requestedAnchor, dateRange);

    setNavigationAnchor(nextAnchor);
    goToDate(nextAnchor);
  }

  /**
   * Refreshes the clock and navigates only when today belongs to the built period range.
   * @example Today outside the selected cycle bounds leaves the viewport unchanged.
   */
  function goToToday() {
    const today = refreshDate();
    if (today < allPeriods[0].start || today >= allPeriods[allPeriods.length - 1].end) return;

    setNavigationAnchor(today);
    goToDate(today);
  }

  if (error) {
    return <MessageOverlay inline messages={[{
      message: errorTitle,
      details: error,
      action: onRetry ? { label: 'Retry', onClick: onRetry } : undefined,
    }]} />;
  }

  return (
    <div className="timeline-calendar" aria-busy={loading || undefined}>
      {loading && (
        <div className="timeline-calendar-loading" role="status" aria-label="Loading calendar">
          <LoadingSpinner label="Loading…" />
        </div>
      )}
      <Toolbar
        year={visibleYear}
        onToday={goToToday}
        todayDisabled={!todayIsInRange}
        onPrevious={() => navigateCalendar('previous')}
        onNext={() => navigateCalendar('next')}
      />
      <div
        ref={viewportRef}
        className={`body${pointer.activeType ? ` ${pointer.activeType}` : ''}`}
        role="grid"
        aria-label={ariaLabel}
      >
        <TimelineCalendarContext.Provider value={calendarContext}>
          <Grid
            rows={visibleRows.rows}
            records={records}
            selectedRowId={selectedRowId}
            selectedItemId={selectedItemId}
            topSpacerHeight={visibleRows.first * ROW_HEIGHT}
            bottomSpacerHeight={(rows.length - visibleRows.last) * ROW_HEIGHT}
          />
        </TimelineCalendarContext.Provider>
      </div>
    </div>
  );
}
