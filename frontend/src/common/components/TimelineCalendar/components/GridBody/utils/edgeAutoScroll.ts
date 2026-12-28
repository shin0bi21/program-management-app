import { ROW_HEADER_WIDTH } from '../../../types';

const EDGE_SIZE = 72;
const MIN_SPEED = 2;
const MAX_SPEED = 14;

/**
 * Produces a signed scroll speed while the pointer is inside either edge zone, or zero outside them.
 * Speed grows toward the edge, from MIN_SPEED to MAX_SPEED pixels per frame.
 * @param pointer - Pointer coordinate on the scrolling axis.
 * @param start - Start of the scrollable zone; must not exceed end.
 * @param end - End of the scrollable zone.
 * @example getEdgeScrollDelta(36, 0, 600) // -7, scrolling toward the start
 */
export function getEdgeScrollDelta(pointer: number, start: number, end: number) {
  const startDistance = pointer - start;

  if (startDistance >= 0 && startDistance < EDGE_SIZE) {
    return -Math.max(MIN_SPEED, MAX_SPEED * (1 - startDistance / EDGE_SIZE));
  }

  const endDistance = end - pointer;

  if (endDistance >= 0 && endDistance < EDGE_SIZE) {
    return Math.max(MIN_SPEED, MAX_SPEED * (1 - endDistance / EDGE_SIZE));
  }

  return 0;
}

/**
 * Produces the period area's scroll-zone bounds, excluding the row header column.
 * @example getPeriodZoneBounds(viewport) // left starts one row header into the viewport
 */
export function getPeriodZoneBounds(viewport: HTMLElement) {
  const bounds = viewport.getBoundingClientRect();
  return {
    viewportBounds: bounds,
    left: bounds.left + ROW_HEADER_WIDTH,
    right: bounds.right,
  };
}
