import { useRef, type ButtonHTMLAttributes, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { ItemEnvironment, ItemPlacement } from '../../../../calendarContext';
import type { DateRange } from '../../../../../../utils/dateRange';
import type { CalendarPeriod } from '../../../../types';
import { getEdgeScrollDelta, getPeriodZoneBounds } from '../../utils/edgeAutoScroll';
import { createItemPreview } from '../../utils/itemPreview';

type ResizeEdge = 'start' | 'end';

interface ActiveResize {
  // Resize target
  edge: ResizeEdge;
  item: HTMLElement;
  originalRange: DateRange;

  // Pending resize result
  nextPeriodKey: string;

  // Preview state
  resizing: boolean;
  x?: number;
  preview?: ReturnType<typeof createItemPreview> & { scrollLeft: number };
}

/**
 * Resizes an item from its start or end handle by mouse or pen drag, or one period per arrow key.
 * A preview follows the pointer and the viewport scrolls near its horizontal edges; release reports the
 * new range when it changed and resizing is still enabled. A cancelled pointer session reports nothing.
 * @param id - Item identifier used for accessible handle labels.
 * @param placement - The item's calendar placement and interaction wiring; without it, or when it is not resizable, there are no handles.
 * @param hideDetails - Closes the item's details when a press starts a resize.
 * @returns Props for the start and end handles; a handle is undefined while that edge is outside the rendered periods.
 * @example const { endHandle } = useItemResize(id, placement, hideDetails) // dragging the end handle changes only the end
 */
export default function useItemResize(
  id: string,
  placement: ItemPlacement | null | undefined,
  hideDetails: () => void,
) {
  const activeRef = useRef<ActiveResize | null>(null);

  /**
   * Validates pointer input and claims a pending resize without starting the preview.
   * @example A left-button mouse press on the end handle claims the pointer for a horizontal session; touch presses are ignored.
   */
  function startResize(event: ReactPointerEvent<HTMLButtonElement>, edge: ResizeEdge) {
    event.stopPropagation();
    if (!placement?.target.item.resizable || event.pointerType === 'touch' || event.button !== 0) return;

    const { target, environment, stateRef } = placement;
    const viewport = environment.viewportRef.current;
    const initialPeriodKey = target.item[edge];
    const initialPeriod = stateRef.current.periods.find(period => period.key === initialPeriodKey);
    const item = event.currentTarget.parentElement;

    if (!viewport || !initialPeriod || !item) return;

    hideDetails();

    const pending: ActiveResize = {
      edge,
      item,
      originalRange: { start: target.item.start, end: target.item.end },
      nextPeriodKey: initialPeriod.key,
      resizing: false,
    };

    const claimed = environment.onPointerSessionRequest({
      type: 'item-resize',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: 0,
      axis: 'horizontal',
      captureElement: viewport,
      onActivate: startResizePreview,
      onMove: updateResize,
      onFrame: updateResizeAutoScroll,
      onEnd: endResize,
      onCancel: cancelResize,
    });

    // A rejected second interaction must not replace an already active resize.
    if (claimed) activeRef.current = pending;
  }

  /**
   * Creates the resize preview once the drag threshold is crossed.
   * @example startResizePreview() // the copy appears and records the scroll position it started at
   */
  function startResizePreview() {
    const current = activeRef.current;
    const viewport = placement?.environment.viewportRef.current;

    if (!current || !viewport) return;

    current.preview = {
      ...createItemPreview(viewport, current.item, 'resize'),
      scrollLeft: viewport.scrollLeft,
    };
    current.resizing = true;
  }

  /**
   * Updates the dragged endpoint and preview from the latest pointer position.
   * @example Dragging the end handle two periods right extends the preview by two periods.
   */
  function updateResize(event: PointerEvent) {
    const current = activeRef.current;
    const environment = placement?.environment;
    const viewport = environment?.viewportRef.current;

    if (!current?.resizing || !viewport || !environment || !placement) return;

    current.x = event.clientX;
    updateResizePreview(current, placement.stateRef.current.periods, environment, viewport);
  }

  /**
   * Performs one horizontal edge-scroll frame and updates the endpoint for the new scroll position.
   * @example Holding the end handle near the right edge scrolls right every frame and extends the end with it.
   */
  function updateResizeAutoScroll() {
    const current = activeRef.current;
    const environment = placement?.environment;
    const viewport = environment?.viewportRef.current;

    if (!current?.resizing || !viewport || !environment || !placement || current.x === undefined) return;

    const zone = getPeriodZoneBounds(viewport, environment.coveredLeftWidth);
    const horizontal = getEdgeScrollDelta(current.x, zone.left, zone.right, environment.dragEdgeSize, environment.dragScrollSpeed);

    if (!horizontal) return;

    viewport.scrollLeft += horizontal;
    updateResizePreview(current, placement.stateRef.current.periods, environment, viewport);
  }

  /**
   * Cleans up the interaction, then reports the resized range when resizing is still enabled.
   * @example Releasing the end handle one period later calls onItemResize with the new end; releasing on the original period calls nothing.
   */
  function endResize(event: PointerEvent) {
    const current = activeRef.current;

    // Release the preview before validation or upstream callbacks, including rejected changes.
    cancelResize();

    if (!placement || !current?.resizing || event.type !== 'pointerup') return;

    placement.environment.onClickSuppressionRequest();
    const { onItemResize } = placement.stateRef.current;
    if (!onItemResize) return;
    if (current.nextPeriodKey === current.originalRange[current.edge]) return;

    const nextRange = current.edge === 'start'
      ? { ...current.originalRange, start: current.nextPeriodKey }
      : { ...current.originalRange, end: current.nextPeriodKey };

    const { row, record } = placement.target;
    void onItemResize({ row, record, originalRange: current.originalRange, nextRange, edge: current.edge });
  }

  /**
   * Removes pending or active resize state and its preview without reporting a record update.
   * @example cancelResize() // the preview is removed; onItemResize is not called
   */
  function cancelResize() {
    const current = activeRef.current;
    activeRef.current = null;

    current?.preview?.host.remove();
  }

  /**
   * Moves one endpoint by one period for an arrow key, never past its opposite endpoint or the loaded periods.
   * @example ArrowRight on the end handle of a Mon–Tue item calls onItemResize with Mon–Wed.
   */
  function resizeByKeyboard(event: KeyboardEvent<HTMLButtonElement>, edge: ResizeEdge) {
    if (!placement?.target.item.resizable || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    const { periods, onItemResize } = placement.stateRef.current;
    if (!onItemResize) return;

    event.preventDefault();

    const { row, record, item: { start, end } } = placement.target;
    const startIndex = periods.findIndex(period => period.key === start);
    const endIndex = periods.findIndex(period => period.key === end);

    const currentIndex = edge === 'start' ? startIndex : endIndex;
    if (currentIndex < 0) return;

    const direction = event.key === 'ArrowLeft' ? -1 : 1;
    let nextIndex = Math.max(0, Math.min(periods.length - 1, currentIndex + direction));

    if (edge === 'start' && endIndex >= 0) nextIndex = Math.min(nextIndex, endIndex);
    else if (edge === 'end' && startIndex >= 0) nextIndex = Math.max(nextIndex, startIndex);

    if (nextIndex === currentIndex) return;

    const nextRange = edge === 'start'
      ? { start: periods[nextIndex].key, end }
      : { start, end: periods[nextIndex].key };
    void onItemResize({ row, record, originalRange: { start, end }, nextRange, edge });
  }

  const startHandle = placement?.target.item.resizable && placement.layout.startsInWindow
    ? buildResizeHandleProps('start', id, startResize, resizeByKeyboard) : undefined;
  const endHandle = placement?.target.item.resizable && placement.layout.endsInWindow
    ? buildResizeHandleProps('end', id, startResize, resizeByKeyboard) : undefined;

  return { startHandle, endHandle };
}

/**
 * Updates the snapped endpoint and preview geometry while keeping the opposite endpoint in place.
 * @example Dragging the start handle past the end stops the start at the end period.
 */
function updateResizePreview(
  current: ActiveResize,
  periods: readonly CalendarPeriod[],
  environment: ItemEnvironment,
  viewport: HTMLElement,
) {
  if (current.x === undefined) return;

  const bounds = viewport.getBoundingClientRect();
  const logicalIndex = Math.floor((current.x - bounds.left + viewport.scrollLeft - environment.coveredLeftWidth) / environment.periodWidth);
  const nextIndex = Math.max(0, Math.min(periods.length - 1, logicalIndex));
  const startIndex = periods.findIndex(period => period.key === current.originalRange.start);
  const endIndex = periods.findIndex(period => period.key === current.originalRange.end);
  let boundedIndex = nextIndex;

  if (current.edge === 'start' && endIndex >= 0) {
    boundedIndex = Math.min(nextIndex, endIndex);
  } else if (current.edge === 'end' && startIndex >= 0) {
    boundedIndex = Math.max(nextIndex, startIndex);
  }

  current.nextPeriodKey = periods[boundedIndex].key;

  const preview = current.preview;

  if (!preview) return;

  const pointerLeft = current.x - preview.host.getBoundingClientRect().left;
  // Keep the opposite edge on its original date as the timeline scrolls beneath the portal.
  const scrollDelta = viewport.scrollLeft - preview.scrollLeft;
  const previewLeft = preview.itemBounds.left - preview.bounds.left - scrollDelta;
  const oppositeRight = previewLeft + preview.itemBounds.width;

  if (current.edge === 'start') {
    const draggedEdge = Math.min(pointerLeft, oppositeRight);
    preview.element.style.left = `${draggedEdge}px`;
    preview.element.style.width = `${oppositeRight - draggedEdge}px`;
  } else {
    preview.element.style.left = `${previewLeft}px`;
    preview.element.style.width = `${Math.max(pointerLeft, previewLeft) - previewLeft}px`;
  }
}

/**
 * Produces an accessible handle that routes pointer and keyboard events for one resize edge.
 * @example buildResizeHandleProps('end', 'task-1', startResize, resizeByKeyboard) // aria-label 'Resize end of task-1'
 */
function buildResizeHandleProps(
  edge: ResizeEdge,
  id: string,
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>, edge: ResizeEdge) => void,
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>, edge: ResizeEdge) => void,
): ButtonHTMLAttributes<HTMLButtonElement> {
  return {
    type: 'button', className: `resize-handle ${edge}`, 'aria-label': `Resize ${edge} of ${id}`,
    onClick: stopResizeClickPropagation,
    onKeyDown: event => onKeyDown(event, edge),
    onPointerDown: event => onPointerDown(event, edge),
  };
}

/**
 * Stops a handle click from bubbling to the item, so it does not activate the item.
 * @example Clicking a resize handle never opens the item menu.
 */
function stopResizeClickPropagation(event: MouseEvent<HTMLButtonElement>) {
  event.stopPropagation();
}
