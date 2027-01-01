import { getDate } from '../../utils/date';
import { useState } from 'react';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import MessageOverlay from '../MessageOverlay/MessageOverlay';
import { usePeriodVirtualization } from './hooks/usePeriodVirtualization/usePeriodVirtualization';
import { useToday } from './hooks/useToday/useToday';
import Toolbar from './components/Toolbar/Toolbar';
import Grid from './components/Grid/Grid';
import GridBody from './components/GridBody/GridBody';
import GridHeader from './components/GridHeader/GridHeader';
import { PERIOD_WIDTH, ROW_HEADER_WIDTH, type CalendarRecord, type TimelineCalendarProps } from './types';
import './TimelineCalendar.css';

/**
 * Displays items across date columns and resource rows, rendering only the nearby rows/columns.
 * The position is read once on mount; callers own item updates and handle rejected save requests.
 * @param props.actions - Buttons shown at the start of the toolbar, such as "+ Add".
 * @param props.rows - Resources shown down the calendar, such as staff members or programs.
 * @param props.records - Source records grouped by resource row ID, such as each staff member's tasks.
 * @param props.getItem - Converts a record into the item the calendar shows; keep it stable so unchanged rows are not rebuilt.
 * @param props.dateRange - Earliest/latest dates the user may navigate to; both included.
 * @param props.position - Saved position to open at instead of initialDate.
 * @param props.onPositionChange - Reports the position to save after horizontal scrolling or navigation; keep it stable.
 * @param props.onRowSelect - Reports the row of a clicked header or item; an item's own click follows in `onItemActivate`.
 * @param props.onItemMove - Saves an item's new date range and destination resource.
 * @param props.onItemResize - Saves an item's changed start or end date.
 * @param props.error - Load failure reported with errorTitle and Retry; the calendar and its loaded items stay visible.
 * @param props.loading - Covers the calendar with one centered loading overlay while initial data loads.
 * @example With staff rows and task items, a May 1–3 task spans three day columns in its assignee's row.
 */
export default function TimelineCalendar<TRow extends CalendarRecord, TRecord extends CalendarRecord>({
  // Accessibility
  ariaLabel = 'Timeline calendar',

  // Toolbar
  actions,

  // Periods and range loading
  initialDate = getDate(),
  position,
  onPositionChange,
  dateRange,
  onInitialPeriods,
  onPeriodsBuilt,
  onPeriodsReset,

  // Rows
  rows,
  rowHeader = 'Row',

  // Availability and error reporting
  loading = false,
  error = null,
  errorTitle = 'Calendar unavailable',
  onRetry,

  // Row, item, and cell props that only GridBody uses
  ...bodyProps
}: TimelineCalendarProps<TRow, TRecord>) {
  const [initialPosition] = useState(() => position ?? { date: initialDate, offset: 0 });

  const {
    periods,
    allPeriods,
    viewportRef,
    getFirstVisibleDate,
    goToDate,
    visibleYear,
    leadingPeriodWidth,
    trailingPeriodWidth,
  } = usePeriodVirtualization({
    initialDate: initialPosition.date,
    initialOffset: initialPosition.offset,
    onPositionChange,
    dateRange,
    onPeriodsBuilt,
    onInitialPeriods,
    onPeriodsReset,
  });

  const gridColumns = `${ROW_HEADER_WIDTH}px ${leadingPeriodWidth}px repeat(${periods.length}, ${PERIOD_WIDTH}px) ${trailingPeriodWidth}px`;
  const { today, refreshDate } = useToday();

  return (
    <div className="timeline-calendar" aria-busy={loading || undefined}>
      <MessageOverlay messages={[error && {
        message: errorTitle,
        details: error,
        action: onRetry ? { label: 'Retry', onClick: onRetry } : undefined,
      }]} />
      {loading && (
        <div className="timeline-calendar-loading">
          <LoadingSpinner label="Loading calendar…" />
        </div>
      )}
      <Toolbar
        actions={actions}
        year={visibleYear}
        allPeriods={allPeriods}
        today={today}
        refreshDate={refreshDate}
        getFirstVisibleDate={getFirstVisibleDate}
        goToDate={goToDate}
      />
      <Grid
        viewportRef={viewportRef}
        ariaLabel={ariaLabel}
        rowCount={rows.length}
        header={(
          <GridHeader
            periods={periods}
            today={today}
            rowHeader={rowHeader}
            gridColumns={gridColumns}
            leadingPeriodWidth={leadingPeriodWidth}
          />
        )}
      >
        {({ first, last }) => (
          <GridBody
            {...bodyProps}
            rows={rows}
            first={first}
            last={last}
            viewportRef={viewportRef}
            periods={periods}
            allPeriods={allPeriods}
            gridColumns={gridColumns}
            leadingPeriodWidth={leadingPeriodWidth}
          />
        )}
      </Grid>
    </div>
  );
}
