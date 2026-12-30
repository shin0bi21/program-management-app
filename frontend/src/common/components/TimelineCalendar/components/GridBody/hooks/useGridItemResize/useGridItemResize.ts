import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { DateRange } from '../../../../../../utils/dateRange';
import type { usePointerSession } from '../../../../hooks/usePointerSession/usePointerSession';
import {
  PERIOD_WIDTH,
  ROW_HEADER_WIDTH,
  type CalendarItemContext,
  type CalendarPeriod,
  type CalendarRecord,
  type ItemResizeContext,
  type TimelineCalendarProps,
} from '../../../../types';
import { getEdgeScrollDelta, getPeriodZoneBounds } from '../../utils/edgeAutoScroll';
import { createItemPreview } from '../../utils/itemPreview';

type ResizeEdge = ItemResizeContext<CalendarRecord, CalendarRecord>['edge'];

interface UseGridItemResizeOptions<TRow extends CalendarRecord, TRecord extends CalendarRecord>
  extends Pick<TimelineCalendarProps<TRow, TRecord>, 'onItemResize'> {
  allPeriods: readonly CalendarPeriod[];
  viewportRef: RefObject<HTMLElement | null>;
  pointer: Pick<ReturnType<typeof usePointerSession>, 'startPointerSession' | 'suppressNextClick'>;
}

/**
 * Resizes an item from its start or end handle, from the press or arrow key to the page's onItemResize.
 * A preview follows the pointer and the viewport scrolls near its horizontal edges; release reports the
 * new range when it changed. A cancelled drag reports nothing.
 * @param options.allPeriods - Every loaded day, including days outside the rendered columns; an edge stays within them.
 * @param options.pointer - The calendar's one pointer session, shared with moving so only one gesture runs.
 * @returns Functions that start a resize from a handle press and step an edge one day by arrow key.
 * @example Dragging the end handle of a Mon–Tue item one column right reports Mon–Wed.
 */
export default function useGridItemResize<TRow extends CalendarRecord, TRecord extends CalendarRecord>({
  allPeriods,
  onItemResize,
  viewportRef,
  pointer,
}: UseGridItemResizeOptions<TRow, TRecord>) {
  const latestRef = useRef({ allPeriods, onItemResize });
  useLayoutEffect(() => {
    // Edge scrolling can load more days during a drag, so the gesture reads the latest ones.
    latestRef.current = { allPeriods, onItemResize };
  });

  /**
   * Starts resizing one edge while the opposite edge stays on its date.
   * @example Dragging the start handle past the end stops the start at the end date.
   */
  function startResize(
    event: ReactPointerEvent,
    source: HTMLElement,
    edge: ResizeEdge,
    { row, record, item }: CalendarItemContext<TRow, TRecord>,
  ) {
    const viewport = viewportRef.current;
    const isEdgeLoaded = allPeriods.some(period => period.key === item[edge]);
    if (!viewport || !item.resizable || !isEdgeLoaded) return;

    const originalRange = { start: item.start, end: item.end };

    let x = event.clientX;
    let nextRange = originalRange;
    let preview: ReturnType<typeof createItemPreview> | undefined;
    let previewScrollLeft = viewport.scrollLeft;

    /** Snaps the dragged edge to the day under the pointer and stretches the preview to the pointer itself. */
    const updateResize = () => {
      if (!preview) return;

      const distance = x - viewport.getBoundingClientRect().left + viewport.scrollLeft - ROW_HEADER_WIDTH;
      const periodIndex = Math.floor(distance / PERIOD_WIDTH);
      nextRange = getResizedRange(originalRange, edge, periodIndex, latestRef.current.allPeriods);

      // Keep the opposite edge on its original date as the timeline scrolls beneath the preview.
      const scrolled = viewport.scrollLeft - previewScrollLeft;
      const originalLeft = preview.itemBounds.left - preview.bounds.left - scrolled;
      const originalRight = originalLeft + preview.itemBounds.width;
      const pointerLeft = x - preview.host.getBoundingClientRect().left;

      const left = edge === 'start' ? Math.min(pointerLeft, originalRight) : originalLeft;
      const right = edge === 'end' ? Math.max(pointerLeft, originalLeft) : originalRight;
      preview.element.style.left = `${left}px`;
      preview.element.style.width = `${right - left}px`;
    };

    const removePreview = () => preview?.host.remove();

    pointer.startPointerSession({
      type: 'item-resize',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      axis: 'horizontal',
      captureElement: viewport,

      onActivate() {
        preview = createItemPreview(viewport, source, 'resize');
        previewScrollLeft = viewport.scrollLeft;
      },

      onMove(moveEvent) {
        x = moveEvent.clientX;
        updateResize();
      },

      onFrame() {
        const zone = getPeriodZoneBounds(viewport);
        const horizontal = getEdgeScrollDelta(x, zone.left, zone.right);
        if (!horizontal) return;

        viewport.scrollLeft += horizontal;
        updateResize();
      },

      onEnd() {
        removePreview();

        // A press that never became a drag keeps its click.
        if (!preview) return;

        pointer.suppressNextClick();
        if (nextRange[edge] === originalRange[edge]) return;

        void latestRef.current.onItemResize?.({ row, record, originalRange, nextRange, edge });
      },

      onCancel: removePreview,
    });
  }

  /**
   * Moves one edge a day earlier or later for the left and right arrow keys.
   * @example ArrowRight on the end handle of a Mon–Tue item reports Mon–Wed.
   */
  function resizeByKeyboard(
    event: KeyboardEvent,
    edge: ResizeEdge,
    { row, record, item }: CalendarItemContext<TRow, TRecord>,
  ) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (!item.resizable || !onItemResize) return;

    event.preventDefault();

    const currentIndex = allPeriods.findIndex(period => period.key === item[edge]);
    if (currentIndex < 0) return;

    const originalRange = { start: item.start, end: item.end };
    const nextIndex = currentIndex + (event.key === 'ArrowLeft' ? -1 : 1);
    const nextRange = getResizedRange(originalRange, edge, nextIndex, allPeriods);
    if (nextRange[edge] === originalRange[edge]) return;

    void onItemResize({ row, record, originalRange, nextRange, edge });
  }

  return { startResize, resizeByKeyboard };
}

/**
 * Moves one edge of a range to the day at an index, stopping at the loaded days and the opposite edge.
 * @param range - Range before the resize; both dates included.
 * @param periodIndex - Requested day's position in periods; may fall outside them.
 * @param periods - Loaded days in date order; must not be empty.
 * @example getResizedRange({ start: '2026-08-19', end: '2026-08-20' }, 'start', 9, periods) // start stops at August 20
 */
function getResizedRange(range: DateRange, edge: ResizeEdge, periodIndex: number, periods: readonly CalendarPeriod[]) {
  const loadedIndex = Math.max(0, Math.min(periods.length - 1, periodIndex));
  const date = periods[loadedIndex].key;

  if (edge === 'start') return { start: date < range.end ? date : range.end, end: range.end };
  return { start: range.start, end: date > range.start ? date : range.start };
}
