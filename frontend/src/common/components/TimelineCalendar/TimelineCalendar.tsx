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
import { dayPeriodDefinition } from './utils/periods';
import {
  TimelineCalendarContext,
  type ItemEnvironment,
  type ItemInteractionState,
  type TimelineCalendarContextValue,
} from './calendarContext';
import type { CalendarRecord, TimelineCalendarProps } from './types';
import './TimelineCalendar.css';

const PERIOD_WIDTH = 150;
const ROW_WIDTH = 150;
const HEADER_HEIGHT = 40;

/**
 * Displays items across date columns and resource rows, rendering only the nearby rows/columns.
 * The position is read once on mount; callers own item updates and handle rejected save requests.
 * @param props.rows - Resources shown down the calendar, such as staff members or programs.
 * @param props.records - Source records grouped by resource row ID, such as each staff member's tasks.
 * @param props.getItem - Converts a record into the item the calendar shows; keep it stable so unchanged rows are not rebuilt.
 * @param props.dateRange - Earliest/latest dates the user may navigate to; both included.
 * @param props.periodDefinition - Builds a nonempty chronological window containing the restored or initial anchor; dateRange always builds days.
 * @param props.position - Saved position to open at instead of initialDate.
 * @param props.onPositionChange - Reports the position to save after horizontal scrolling or navigation; keep it stable.
 * @param props.onRowSelect - Reports the selected resource and whether a row header or item selected it.
 * @param props.onItemMove - Saves an item's new date range and destination resource.
 * @param props.onItemResize - Saves an item's changed start or end date.
 * @param props.loading - Covers the calendar with one centered loading overlay while initial data loads.
 * @example With staff rows and task items, a May 1–3 task spans three day columns in its assignee's row.
 */
export default function TimelineCalendar<TRow extends CalendarRecord, TRecord extends CalendarRecord>({
  // Grid layout and accessibility
  ariaLabel = 'Timeline calendar',
  rowHeight = 150,
  overscanRows = 3,

  // Periods and range loading
  periodDefinition = dayPeriodDefinition,
  initialDate = getDate(),
  position,
  onPositionChange,
  periodCount = 2500,
  dateRange,
  overscanPeriods = 14,
  onInitialPeriods,
  onPeriodsBuilt,
  onPeriodsReset,

  // Toolbar navigation
  showToolbar = true,
  showTodayButton = true,
  navigateDate,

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
  dragEdgeSize = 72,
  dragScrollSpeed = 14,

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
    periodDefinition,
    initialDate: initialPosition.date,
    initialOffset: initialPosition.offset,
    onPositionChange,
    periodCount,
    dateRange,
    overscan: overscanPeriods,
    periodWidth: PERIOD_WIDTH,
    coveredLeftWidth: ROW_WIDTH,
    onPeriodsBuilt,
    onInitialPeriods,
    onPeriodsReset,
  });

  const visibleRows = useRowVirtualization(
    rows,
    viewportRef,
    rowHeight,
    HEADER_HEIGHT,
    overscanRows,
  );

  const gridColumns = `${ROW_WIDTH}px ${leadingPeriodWidth}px repeat(${periods.length}, ${PERIOD_WIDTH}px) ${trailingPeriodWidth}px`;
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
    periodWidth: PERIOD_WIDTH,
    coveredLeftWidth: ROW_WIDTH,
    dragEdgeSize,
    dragScrollSpeed,
    onPointerSessionRequest: pointer.startPointerSession,
    onClickSuppressionRequest: pointer.suppressNextClick,
    isClickSuppressed: pointer.isClickSuppressed,
  }), [viewportRef, dragEdgeSize, dragScrollSpeed, pointer.startPointerSession, pointer.suppressNextClick, pointer.isClickSuppressed]);

  const rowSelectable = Boolean(onRowSelect);
  const cellsActivatable = Boolean(onCellActivate);

  const calendarContext = useMemo<TimelineCalendarContextValue>(() => ({
    gridColumns, rowHeight, leadingPeriodWidth, periods, today,
    formatPeriodLabel: periodDefinition.formatLabel,
    rowHeader, renderRow, rowSelectable, canActivateRowCells, cellsActivatable,
    getItem, itemEnvironment, stateRef,
  }), [
    gridColumns, rowHeight, leadingPeriodWidth, periods, today, periodDefinition.formatLabel,
    rowHeader, renderRow, rowSelectable, canActivateRowCells, cellsActivatable,
    getItem, itemEnvironment,
  ]);

  const navigationHandler = navigateDate ?? periodDefinition.navigate;
  /**
   * Advances and clamps the navigation anchor before scrolling; no handler means no action.
   * @param direction - Whether to request the preceding or following date from the configured navigation handler.
   * @example Navigating beyond an applied May 1–3 range stops at May 3.
   */
  function navigateCalendar(direction: 'previous' | 'next') {
    if (!navigationHandler) return;

    const currentAnchor = getBoundedDate(navigationAnchor, dateRange);
    const requestedAnchor = navigationHandler(currentAnchor, direction);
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
      {showToolbar && (
        <Toolbar
          year={visibleYear}
          onToday={showTodayButton ? goToToday : undefined}
          todayDisabled={!todayIsInRange}
          onPrevious={navigationHandler ? () => navigateCalendar('previous') : undefined}
          onNext={navigationHandler ? () => navigateCalendar('next') : undefined}
        />
      )}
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
            topSpacerHeight={visibleRows.first * rowHeight}
            bottomSpacerHeight={(rows.length - visibleRows.last) * rowHeight}
          />
        </TimelineCalendarContext.Provider>
      </div>
    </div>
  );
}
