import { Temporal } from 'temporal-polyfill';
import { getBoundedDate, isDateRange, type DateRange } from '../../../../utils/dateRange';
import { addDays, buildDayPeriod, buildInitialDayPeriods } from '../../utils/periods';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { PERIOD_WIDTH, ROW_HEADER_WIDTH, type CalendarPeriod, type CalendarPosition } from '../../types';

const PERIOD_COUNT = 2500;
const OVERSCAN_PERIODS = 14;

interface UsePeriodVirtualizationOptions {
  // Period construction
  initialDate: string;
  dateRange?: DateRange;

  // Viewport and saved position
  initialOffset: number;
  onPositionChange?: (position: CalendarPosition) => void;

  // Range loading callbacks
  onInitialPeriods?: (periods: readonly CalendarPeriod[]) => void;
  onPeriodsBuilt?: (periods: readonly CalendarPeriod[], direction: 'left' | 'right') => void;
  onPeriodsReset?: (periods: readonly CalendarPeriod[]) => void;
}

/**
 * Builds the calendar's periods, mounts only the window around the viewport, and restores and reports
 * the horizontal position. Reports the first window once, then the new edge period whenever the window moves.
 * @param options.dateRange - Applied range of valid, ordered dates; its days replace the window centered on initialDate.
 * @param options.initialOffset - Saved pixel offset into the initial period; ignored when initialDate is out of range.
 * @param options.onInitialPeriods - Receives the first window; when supplied late, receives the window shown at that point.
 * @param options.onPositionChange - Receives the position after navigation, or 100 ms after horizontal scrolling stops.
 * @example usePeriodVirtualization({ ...options, dateRange: { start: '2026-08-01', end: '2026-08-31' } }) // 31 day periods; scrolling right reports the newly mounted last day
 */
export function usePeriodVirtualization({
  initialDate,
  dateRange,

  initialOffset,
  onPositionChange,

  onInitialPeriods,
  onPeriodsBuilt,
  onPeriodsReset,
}: UsePeriodVirtualizationOptions) {
  const allPeriods = useMemo(
    () => buildCalendarPeriods(initialDate, dateRange),
    [dateRange, initialDate],
  );

  const viewportRef = useRef<HTMLDivElement>(null);
  const initialIndex = useMemo(() => {
    const index = allPeriods.findIndex(period => initialDate >= period.start && initialDate < period.end);

    if (index >= 0) return index;

    // Only an applied range can exclude the initial date; open at its nearest end.
    return initialDate < allPeriods[0].start ? 0 : allPeriods.length - 1;
  }, [allPeriods, initialDate]);

  const initialDateIsInRange = initialDate >= allPeriods[0].start
    && initialDate < allPeriods[allPeriods.length - 1].end;
  const restoredOffset = initialDateIsInRange ? initialOffset : 0;

  const virtualizer = useVirtualizer({
    count: allPeriods.length,
    getScrollElement: () => viewportRef.current,
    estimateSize: () => PERIOD_WIDTH,
    horizontal: true,
    overscan: OVERSCAN_PERIODS,
    initialOffset: initialIndex * PERIOD_WIDTH + restoredOffset,
    getItemKey: index => allPeriods[index].key,
  });

  const virtualItems = virtualizer.getVirtualItems().filter(item => item.index < allPeriods.length);
  const scrollOffset = virtualizer.scrollOffset ?? initialIndex * PERIOD_WIDTH;
  const visibleViewportWidth = Math.max(
    0,
    (virtualizer.scrollRect?.width ?? 0) - ROW_HEADER_WIDTH,
  );
  // Center the uncovered timeline area rather than the sticky row-header region.
  const visibleCenter = scrollOffset + ROW_HEADER_WIDTH + visibleViewportWidth / 2;
  const visiblePeriodIndex = Math.min(
    allPeriods.length - 1,
    Math.max(0, Math.floor(visibleCenter / PERIOD_WIDTH)),
  );
  const visibleYear = Number(allPeriods[visiblePeriodIndex].start.slice(0, 4));

  const firstVirtualIndex = virtualItems[0]?.index ?? initialIndex;
  const lastVirtualIndex = virtualItems[virtualItems.length - 1]?.index ?? initialIndex;
  const periods = useMemo(
    () => allPeriods.slice(firstVirtualIndex, lastVirtualIndex + 1),
    [allPeriods, firstVirtualIndex, lastVirtualIndex],
  );

  const leadingPeriodWidth = virtualItems[0]?.start ?? initialIndex * PERIOD_WIDTH;
  const trailingPeriodWidth = virtualItems.length
    ? Math.max(0, virtualizer.getTotalSize() - virtualItems[virtualItems.length - 1].end)
    : Math.max(0, virtualizer.getTotalSize() - leadingPeriodWidth);

  const didInitialize = useRef(false);
  const previousRange = useRef<{ first: number; last: number } | null>(null);

  /**
   * Scrolls to a date, reports it as the position, and reports the replacement window around it.
   * Within an applied range, a date outside it goes to the nearest end.
   * @example goToDate('2026-08-19') // scrolls to Aug 19 and reports the periods around it
   */
  const goToDate = useCallback((date: string) => {
    const boundedDate = getBoundedDate(date, dateRange);
    const targetIndex = allPeriods.findIndex(period => boundedDate >= period.start && boundedDate < period.end);

    if (targetIndex < 0) throw new Error('Calendar target date is outside its virtual period range');

    virtualizer.scrollToOffset(targetIndex * PERIOD_WIDTH, { align: 'start' });
    onPositionChange?.({ date: allPeriods[targetIndex].key, offset: 0 });

    const resetStart = Math.max(0, targetIndex - OVERSCAN_PERIODS);
    const resetEnd = Math.min(allPeriods.length, targetIndex + OVERSCAN_PERIODS + 1);

    onPeriodsReset?.(allPeriods.slice(resetStart, resetEnd));
  }, [allPeriods, dateRange, onPeriodsReset, onPositionChange, virtualizer]);

  /**
   * Reads the leftmost day beside the row header, including one that is partly scrolled past.
   * @example At scrollLeft 350, returns the third day.
   */
  function getFirstVisibleDate() {
    // Zoomed browsers can settle a fraction of a pixel short of the requested scroll position.
    const scrollLeft = Math.round(viewportRef.current?.scrollLeft ?? 0);
    const periodIndex = Math.min(allPeriods.length - 1, Math.floor(scrollLeft / PERIOD_WIDTH));

    return allPeriods[periodIndex].key;
  }

  const rangeKey = dateRange ? `${dateRange.start}:${dateRange.end}` : '';
  const previousRangeKey = useRef(rangeKey);
  useEffect(function resetVisibleRange() {
    if (previousRangeKey.current === rangeKey) return;

    previousRangeKey.current = rangeKey;
    didInitialize.current = false;
    previousRange.current = null;
    virtualizer.scrollToOffset(initialIndex * PERIOD_WIDTH, { align: 'start' });
  }, [rangeKey, initialIndex, virtualizer]);

  useEffect(function publishVisiblePeriods() {
    if (!virtualItems.length) return;

    const first = virtualItems[0].index;
    const last = virtualItems[virtualItems.length - 1].index;
    const previous = previousRange.current;

    previousRange.current = { first, last };

    if (!didInitialize.current) {
      // Without a receiver yet, wait: these days may scroll away before loading can start.
      if (!onInitialPeriods) return;

      didInitialize.current = true;
      onInitialPeriods(periods);
      return;
    }

    if (!previous) return;

    if (first < previous.first) onPeriodsBuilt?.([allPeriods[first]], 'left');
    if (last > previous.last) onPeriodsBuilt?.([allPeriods[last]], 'right');
  }, [allPeriods, onInitialPeriods, onPeriodsBuilt, periods, virtualItems]);

  useEffect(function observeCalendarPosition() {
    const viewport = viewportRef.current;

    if (!viewport || !onPositionChange) return;

    const observedViewport = viewport;
    let reportTimer: ReturnType<typeof setTimeout> | undefined;
    let lastScrollLeft = observedViewport.scrollLeft;

    /**
     * Reports the first visible period and the offset within it.
     * @example At scrollLeft 350, reports the third period with offset 50.
     */
    function reportPosition() {
      const periodIndex = Math.min(
        allPeriods.length - 1,
        Math.max(0, Math.floor(observedViewport.scrollLeft / PERIOD_WIDTH)),
      );
      const period = allPeriods[periodIndex];

      if (!period) return;

      onPositionChange?.({ date: period.key, offset: observedViewport.scrollLeft - periodIndex * PERIOD_WIDTH });
    }

    /**
     * Debounces horizontal changes while ignoring vertical-only scrolling.
     * @example Horizontal scrolling reports 100 ms after it stops; vertical scrolling reports nothing.
     */
    function schedulePositionReport() {
      if (observedViewport.scrollLeft === lastScrollLeft) return;

      lastScrollLeft = observedViewport.scrollLeft;
      if (reportTimer) clearTimeout(reportTimer);
      reportTimer = setTimeout(reportPosition, 100);
    }

    observedViewport.addEventListener('scroll', schedulePositionReport, { passive: true });

    return function stopObservingCalendarPosition() {
      if (reportTimer) clearTimeout(reportTimer);
      observedViewport.removeEventListener('scroll', schedulePositionReport);
    };
  }, [allPeriods, onPositionChange]);

  return {
    periods,
    allPeriods,
    viewportRef,
    getFirstVisibleDate,
    goToDate,
    visibleYear,
    leadingPeriodWidth,
    trailingPeriodWidth,
  };
}

/**
 * Builds daily periods for an applied range or a window centered on the initial date.
 * Throws when an applied range contains invalid or reversed dates.
 * @example buildCalendarPeriods('2028-02-28', { start: '2028-02-28', end: '2028-03-01' }) // three day periods, Feb 29 included
 */
function buildCalendarPeriods(initialDate: string, dateRange?: DateRange) {
  if (!dateRange) return buildInitialDayPeriods(initialDate, PERIOD_COUNT);
  if (!isDateRange(dateRange)) throw new Error('Calendar date range must contain valid ordered dates');

  const first = dateRange.start;
  const dayCount = Temporal.PlainDate.from(first).until(dateRange.end).days + 1;

  return Array.from({ length: dayCount }, (_, index) => buildDayPeriod(addDays(first, index)));
}
