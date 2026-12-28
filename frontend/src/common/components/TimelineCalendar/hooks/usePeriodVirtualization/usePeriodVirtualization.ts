import { Temporal } from 'temporal-polyfill';
import { isDateRange, type DateRange } from '../../../../utils/dateRange';
import { buildDayPeriod, addDays } from '../../utils/periods';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { CalendarPeriod, CalendarPosition, PeriodDefinition } from '../../types';

interface UsePeriodVirtualizationOptions {
  // Period construction
  periodDefinition: PeriodDefinition;
  initialDate: string;
  periodCount: number;
  dateRange?: DateRange;

  // Viewport and saved position
  initialOffset: number;
  overscan: number;
  periodWidth: number;
  coveredLeftWidth: number;
  onPositionChange?: (position: CalendarPosition) => void;

  // Range loading callbacks
  onInitialPeriods?: (periods: readonly CalendarPeriod[]) => void;
  onPeriodsBuilt?: (periods: readonly CalendarPeriod[], direction: 'left' | 'right') => void;
  onPeriodsReset?: (periods: readonly CalendarPeriod[]) => void;
}

/**
 * Builds the calendar's periods, mounts only the window around the viewport, and restores and reports
 * the horizontal position. Reports the first window once, then the new edge period whenever the window moves.
 * @param options.periodDefinition - Builds chronological periods for the initial window when there is no dateRange.
 * @param options.dateRange - Applied range of valid, ordered dates; its days replace the initial window.
 * @param options.initialOffset - Saved pixel offset into the initial period; ignored when initialDate is out of range.
 * @param options.coveredLeftWidth - Width of the sticky row header covering the start of the viewport, in pixels.
 * @param options.onPositionChange - Receives the position after navigation, or 100 ms after horizontal scrolling stops.
 * @example usePeriodVirtualization({ ...options, dateRange: { start: '2026-08-01', end: '2026-08-31' } }) // 31 day periods; scrolling right reports the newly mounted last day
 */
export function usePeriodVirtualization({
  periodDefinition,
  initialDate,
  periodCount: requestedPeriodCount,
  dateRange,

  initialOffset,
  overscan: requestedOverscan,
  periodWidth,
  coveredLeftWidth,
  onPositionChange,

  onInitialPeriods,
  onPeriodsBuilt,
  onPeriodsReset,
}: UsePeriodVirtualizationOptions) {
  const { periodCount, overscan } = normalizePeriodVirtualizationOptions(requestedPeriodCount, requestedOverscan);
  const allPeriods = useMemo(
    () => buildCalendarPeriods(periodDefinition, initialDate, periodCount, dateRange),
    [dateRange, initialDate, periodCount, periodDefinition],
  );

  const viewportRef = useRef<HTMLDivElement>(null);
  const initialIndex = useMemo(() => {
    const index = allPeriods.findIndex(period => initialDate >= period.start && initialDate < period.end);

    if (index < 0 && dateRange) return initialDate < allPeriods[0].start ? 0 : allPeriods.length - 1;
    if (index < 0) throw new Error('Calendar anchor date is outside its virtual period range');

    return index;
  }, [allPeriods, dateRange, initialDate]);

  const initialDateIsInRange = initialDate >= allPeriods[0].start
    && initialDate < allPeriods[allPeriods.length - 1].end;
  const restoredOffset = initialDateIsInRange ? initialOffset : 0;

  const virtualizer = useVirtualizer({
    count: allPeriods.length,
    getScrollElement: () => viewportRef.current,
    estimateSize: () => periodWidth,
    horizontal: true,
    overscan,
    initialOffset: initialIndex * periodWidth + restoredOffset,
    getItemKey: index => allPeriods[index].key,
  });

  const virtualItems = virtualizer.getVirtualItems().filter(item => item.index < allPeriods.length);
  const scrollOffset = virtualizer.scrollOffset ?? initialIndex * periodWidth;
  const visibleViewportWidth = Math.max(
    0,
    (virtualizer.scrollRect?.width ?? 0) - coveredLeftWidth,
  );
  // Center the uncovered timeline area rather than the sticky row-header region.
  const visibleCenter = scrollOffset + coveredLeftWidth + visibleViewportWidth / 2;
  const visiblePeriodIndex = Math.min(
    allPeriods.length - 1,
    Math.max(0, Math.floor(visibleCenter / periodWidth)),
  );
  const visibleYear = Number(allPeriods[visiblePeriodIndex].start.slice(0, 4));

  const firstVirtualIndex = virtualItems[0]?.index ?? initialIndex;
  const lastVirtualIndex = virtualItems[virtualItems.length - 1]?.index ?? initialIndex;
  const periods = useMemo(
    () => allPeriods.slice(firstVirtualIndex, lastVirtualIndex + 1),
    [allPeriods, firstVirtualIndex, lastVirtualIndex],
  );

  const leadingPeriodWidth = virtualItems[0]?.start ?? initialIndex * periodWidth;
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
    const boundedDate = dateRange
      ? [allPeriods[0].start, date, allPeriods[allPeriods.length - 1].start].sort()[1]
      : date;
    const targetIndex = allPeriods.findIndex(period => boundedDate >= period.start && boundedDate < period.end);

    if (targetIndex < 0) throw new Error('Calendar target date is outside its virtual period range');

    virtualizer.scrollToOffset(targetIndex * periodWidth, { align: 'start' });
    onPositionChange?.({ date: allPeriods[targetIndex].key, offset: 0 });

    const resetStart = Math.max(0, targetIndex - overscan);
    const resetEnd = Math.min(allPeriods.length, targetIndex + overscan + 1);

    onPeriodsReset?.(allPeriods.slice(resetStart, resetEnd));
  }, [allPeriods, dateRange, onPeriodsReset, onPositionChange, overscan, periodWidth, virtualizer]);

  const rangeKey = dateRange ? `${dateRange.start}:${dateRange.end}` : '';
  const previousRangeKey = useRef(rangeKey);
  useEffect(function resetVisibleRange() {
    if (previousRangeKey.current === rangeKey) return;

    previousRangeKey.current = rangeKey;
    didInitialize.current = false;
    previousRange.current = null;
    virtualizer.scrollToOffset(initialIndex * periodWidth, { align: 'start' });
  }, [rangeKey, initialIndex, periodWidth, virtualizer]);

  useEffect(function publishVisiblePeriods() {
    if (!virtualItems.length) return;

    const first = virtualItems[0].index;
    const last = virtualItems[virtualItems.length - 1].index;
    const previous = previousRange.current;

    previousRange.current = { first, last };

    if (!didInitialize.current) {
      didInitialize.current = true;
      onInitialPeriods?.(periods);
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
     * @example At scrollLeft 350 with 100-pixel periods, reports the fourth period with offset 50.
     */
    function reportPosition() {
      const periodIndex = Math.min(
        allPeriods.length - 1,
        Math.max(0, Math.floor(observedViewport.scrollLeft / periodWidth)),
      );
      const period = allPeriods[periodIndex];

      if (!period) return;

      onPositionChange?.({ date: period.key, offset: observedViewport.scrollLeft - periodIndex * periodWidth });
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
  }, [allPeriods, onPositionChange, periodWidth]);

  return {
    periods,
    allPeriods,
    viewportRef,
    goToDate,
    visibleYear,
    leadingPeriodWidth,
    trailingPeriodWidth,
  };
}

/**
 * Produces whole counts with at least one period and nonnegative overscan.
 * @example normalizePeriodVirtualizationOptions(3.8, -2) // { periodCount: 3, overscan: 0 }
 */
function normalizePeriodVirtualizationOptions(periodCount: number, overscan: number) {
  return {
    periodCount: Math.max(1, Math.floor(periodCount) || 1),
    overscan: Math.max(0, Math.floor(overscan) || 0),
  };
}

/**
 * Builds daily periods for an applied range or uses the configured initial window.
 * Throws when an applied range contains invalid or reversed dates.
 * @example buildCalendarPeriods(definition, '2028-02-28', 7, { start: '2028-02-28', end: '2028-03-01' }) // three day periods, Feb 29 included
 */
function buildCalendarPeriods(
  periodDefinition: PeriodDefinition,
  initialDate: string,
  periodCount: number,
  dateRange?: DateRange,
) {
  if (!dateRange) return periodDefinition.buildInitial(initialDate, periodCount);
  if (!isDateRange(dateRange)) throw new Error('Calendar date range must contain valid ordered dates');

  const first = dateRange.start;
  const dayCount = Temporal.PlainDate.from(first).until(dateRange.end).days + 1;

  return Array.from({ length: dayCount }, (_, index) => buildDayPeriod(addDays(first, index)));
}
