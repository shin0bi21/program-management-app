import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { Temporal } from 'temporal-polyfill';
import type { ItemEnvironment, ItemPlacement } from '../../../../calendarContext';
import type { ItemRange } from '../../../../types';
import { getEdgeScrollDelta, getPeriodZoneBounds } from '../../utils/edgeAutoScroll';
import { createItemPreview } from '../../utils/itemPreview';

interface ActiveMove {
  // Source element and initial pointer position
  source: HTMLElement;
  startX: number;
  startY: number;
  startScrollLeft: number;

  // Original period placement
  originalRange: ItemRange;

  // Pending move result
  nextRange: ItemRange;
  delta: number;
  destinationRowId?: string;

  // Preview state
  moving: boolean;
  x?: number;
  y?: number;
  preview?: ReturnType<typeof createItemPreview>;
}

/**
 * Moves an item by mouse or pen drag: a preview copy follows the pointer, the viewport scrolls near
 * its edges, and release reports the snapped range and destination row when they changed and are allowed.
 * A cancelled pointer session drops the move without reporting it.
 * @param placement - The item's calendar placement and interaction wiring; without it, or when it is not movable, presses do nothing.
 * @param hideDetails - Closes the item's details when a press starts a move.
 * @example const move = useItemMove(placement, hideDetails) // dragging a two-day item one period keeps it two days long
 */
export default function useItemMove<TRow, TItemData>(
  placement: ItemPlacement<TRow, TItemData> | null | undefined,
  hideDetails: () => void,
) {
  const activeRef = useRef<ActiveMove | null>(null);

  /**
   * Validates pointer input and claims a pending session without starting the preview.
   * @example A left-button mouse press on a movable item claims the pointer; touch presses are ignored.
   */
  function startMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!placement?.movable || event.pointerType === 'touch' || event.button !== 0) return;

    const { environment, target } = placement;
    const viewport = environment.viewportRef.current;

    if (!viewport) return;

    hideDetails();

    const range = { start: target.range.start, end: target.range.end };
    const pending: ActiveMove = {
      source: event.currentTarget,
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: viewport.scrollLeft,
      originalRange: range,
      nextRange: range,
      delta: 0,
      moving: false,
    };

    const claimed = environment.onPointerSessionRequest({
      type: 'item-move',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      captureElement: viewport,
      onActivate: startMovePreview,
      onMove: updateMove,
      onFrame: updateMoveAutoScroll,
      onEnd: endMove,
      onCancel: cancelMove,
    });

    // A rejected second interaction must not replace an already active move.
    if (claimed) activeRef.current = pending;
  }

  /**
   * Creates the preview copy and marks the source as moving once the drag threshold is crossed.
   * @example startMovePreview() // the copy appears and the source gets the moving class
   */
  function startMovePreview() {
    const current = activeRef.current;
    const viewport = placement?.environment.viewportRef.current;

    if (!current || !viewport) return;

    current.preview = createItemPreview(viewport, current.source, 'move');
    current.source.classList.add('moving');
    current.moving = true;
  }

  /**
   * Updates the snapped destination and positions the preview beneath the pointer.
   * @example Moving the pointer 30 pixels right moves the preview 30 pixels right.
   */
  function updateMove(event: PointerEvent) {
    const current = activeRef.current;
    const environment = placement?.environment;
    const viewport = environment?.viewportRef.current;

    if (!current?.moving || !viewport || !environment) return;

    current.x = event.clientX;
    current.y = event.clientY;
    updateMoveDestination(current, environment, viewport);

    current.preview?.element.style.setProperty(
      'transform',
      `translate(${event.clientX - current.startX}px, ${event.clientY - current.startY}px)`,
    );
  }

  /**
   * Performs one edge-scroll frame and updates the destination for the new scroll position.
   * @example Holding the pointer near the right edge scrolls right every frame and moves the destination with it.
   */
  function updateMoveAutoScroll() {
    const current = activeRef.current;
    const environment = placement?.environment;
    const viewport = environment?.viewportRef.current;

    if (!current?.moving || !viewport || !environment || current.x === undefined || current.y === undefined) return;

    const zone = getPeriodZoneBounds(viewport, environment.coveredLeftWidth);
    const horizontal = getEdgeScrollDelta(current.x, zone.left, zone.right, environment.dragEdgeSize, environment.dragScrollSpeed);
    const vertical = getEdgeScrollDelta(current.y, zone.viewportBounds.top, zone.viewportBounds.bottom, environment.dragEdgeSize, environment.dragScrollSpeed);

    if (!horizontal && !vertical) return;

    viewport.scrollLeft += horizontal;
    viewport.scrollTop += vertical;
    updateMoveDestination(current, environment, viewport);
  }

  /**
   * Cleans up the interaction, then reports a changed destination allowed by current props.
   * @example Releasing one period later on the same row calls onItemMove with the shifted range; releasing in place calls nothing.
   */
  function endMove(event: PointerEvent) {
    const current = activeRef.current;

    // Release visuals before validation or upstream callbacks, including rejected drops.
    cancelMove();

    if (!placement || !current?.moving || event.type !== 'pointerup' || !current.destinationRowId) return;

    const sameRow = current.destinationRowId === placement.layout.rowId;

    if (current.delta === 0 && sameRow) return;

    placement.environment.onClickSuppressionRequest();

    const state = placement.stateRef.current;
    const destinationRow = state.rows.find(row => state.getRowId(row) === current.destinationRowId);

    if (!destinationRow || !state.onItemMove) return;

    const target = placement.target;
    const context = {
      row: target.row,
      item: target.data,
      originalRange: target.range,
      nextRange: current.nextRange,
      destinationRow,
    };

    if (state.canItemMove && !state.canItemMove(context)) return;

    void state.onItemMove(context);
  }

  /**
   * Removes pending or active move state and visuals without reporting a record update.
   * @example cancelMove() // the preview and moving class are removed; onMove is not called
   */
  function cancelMove() {
    const current = activeRef.current;
    activeRef.current = null;

    current?.source.classList.remove('moving');
    current?.preview?.host.remove();
  }

  return { onPointerDown: startMove };
}

/**
 * Updates the supplied session's shifted date range and destination row from pointer and scroll coordinates.
 * @example With 100-pixel periods, a 140-pixel drag shifts the range one day.
 */
function updateMoveDestination(current: ActiveMove, environment: ItemEnvironment, viewport: HTMLElement) {
  if (current.x === undefined || current.y === undefined) return;

  const delta = Math.round((current.x - current.startX
    + viewport.scrollLeft - current.startScrollLeft) / environment.periodWidth);
  const row = document.elementFromPoint(current.x, current.y)?.closest<HTMLElement>('.row');

  current.delta = delta;
  current.nextRange = {
    start: shiftDateKey(current.originalRange.start, delta),
    end: shiftDateKey(current.originalRange.end, delta),
  };
  current.destinationRowId = row && viewport.contains(row) ? row.dataset.rowId : undefined;
}

/** Shifts a YYYY-MM-DD business date by whole calendar days without timezone conversion. */
function shiftDateKey(dateKey: string, days: number) {
  return Temporal.PlainDate.from(dateKey).add({ days }).toString();
}
