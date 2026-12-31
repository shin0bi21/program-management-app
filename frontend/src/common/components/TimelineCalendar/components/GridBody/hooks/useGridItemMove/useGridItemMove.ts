import { useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { usePointerSession } from '../../../../hooks/usePointerSession/usePointerSession';
import { PERIOD_WIDTH, type CalendarItemContext, type CalendarRecord, type TimelineCalendarProps } from '../../../../types';
import { addDays } from '../../../../utils/periods';
import { getEdgeScrollDelta, getPeriodZoneBounds } from '../../utils/edgeAutoScroll';
import { createItemPreview } from '../../utils/itemPreview';

interface UseGridItemMoveOptions<TRow extends CalendarRecord, TRecord extends CalendarRecord>
  extends Pick<TimelineCalendarProps<TRow, TRecord>, 'rows' | 'canItemMove' | 'onItemMove'> {
  viewportRef: RefObject<HTMLElement | null>;
  pointer: Pick<ReturnType<typeof usePointerSession>, 'startPointerSession' | 'suppressNextClick'>;
}

/**
 * Moves an item by mouse or pen drag, from the press to the page's onItemMove.
 * A preview follows the pointer, the viewport scrolls near its edges, and release reports the snapped
 * dates and destination row when they changed and canItemMove allows them. A cancelled drag reports nothing.
 * @param options.rows - Every resource row, so an item can drop on a row that was offscreen when the drag began.
 * @param options.pointer - The calendar's one pointer session, shared with resizing so only one gesture runs.
 * @returns A function that starts a move from a press on a draggable item's element.
 * @example Dragging a two-day item one column right reports a two-day range starting one day later.
 */
export default function useGridItemMove<TRow extends CalendarRecord, TRecord extends CalendarRecord>({
  rows,
  canItemMove,
  onItemMove,
  viewportRef,
  pointer,
}: UseGridItemMoveOptions<TRow, TRecord>) {
  const latestRef = useRef({ rows, canItemMove, onItemMove });
  useLayoutEffect(() => {
    // Rows can refresh during a drag, so the drop reads the latest ones.
    latestRef.current = { rows, canItemMove, onItemMove };
  });

  return function startMove(
    event: ReactPointerEvent,
    source: HTMLElement,
    { row, record, item }: CalendarItemContext<TRow, TRecord>,
  ) {
    const viewport = viewportRef.current;
    if (!viewport || !item.draggable) return;

    const { clientX: startX, clientY: startY } = event;
    const startScrollLeft = viewport.scrollLeft;
    const originalRange = { start: item.start, end: item.end };

    let x = startX;
    let y = startY;
    let nextRange = originalRange;
    let destinationRowId: string | undefined;
    let preview: ReturnType<typeof createItemPreview> | undefined;

    /** Snaps the drag to whole days and finds the row under the pointer. @example Dragging 140 pixels shifts one day. */
    const updateDestination = () => {
      const distance = x - startX + viewport.scrollLeft - startScrollLeft;
      const days = Math.round(distance / PERIOD_WIDTH);
      const rowElement = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-row-id]');

      nextRange = { start: addDays(item.start, days), end: addDays(item.end, days) };
      destinationRowId = rowElement && viewport.contains(rowElement) ? rowElement.dataset.rowId : undefined;
    };

    const removePreview = () => {
      source.classList.remove('moving');
      preview?.host.remove();
    };

    pointer.startPointerSession({
      type: 'item-move',
      pointerId: event.pointerId,
      startX,
      startY,
      captureElement: viewport,

      onActivate() {
        preview = createItemPreview(viewport, source, 'move');
        source.classList.add('moving');
      },

      onMove(moveEvent) {
        x = moveEvent.clientX;
        y = moveEvent.clientY;
        updateDestination();
        preview?.element.style.setProperty('transform', `translate(${x - startX}px, ${y - startY}px)`);
      },

      onFrame() {
        const zone = getPeriodZoneBounds(viewport);
        const horizontal = getEdgeScrollDelta(x, zone.left, zone.right);
        const vertical = getEdgeScrollDelta(y, zone.viewportBounds.top, zone.viewportBounds.bottom);
        if (!horizontal && !vertical) return;

        viewport.scrollLeft += horizontal;
        viewport.scrollTop += vertical;
        updateDestination();
      },

      onEnd() {
        removePreview();

        // A press that never became a drag, or a drop outside the rows, has no destination.
        if (!destinationRowId) return;
        if (destinationRowId === row.id && nextRange.start === originalRange.start) return;

        pointer.suppressNextClick();

        const latest = latestRef.current;
        const destinationRow = latest.rows.find(candidate => candidate.id === destinationRowId);
        if (!destinationRow || !latest.onItemMove) return;

        const move = { row, record, originalRange, nextRange, destinationRow };
        if (latest.canItemMove && !latest.canItemMove(move)) return;

        void latest.onItemMove(move);
      },

      onCancel: removePreview,
    });
  };
}
