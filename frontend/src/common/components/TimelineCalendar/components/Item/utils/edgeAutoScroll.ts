/**
 * Produces a signed scroll speed while the pointer is inside either edge zone, or zero outside them.
 * Speed grows toward the edge, from 2 pixels per frame up to maxSpeed.
 * @param pointer - Pointer coordinate on the scrolling axis.
 * @param start - Start of the scrollable zone; must not exceed end.
 * @param end - End of the scrollable zone.
 * @param edgeSize - Positive width of each edge zone, in pixels.
 * @param maxSpeed - Speed at the very edge; at least 2.
 * @example getEdgeScrollDelta(5, 0, 100, 20, 10) // -7.5, scrolling toward the start
 */
export function getEdgeScrollDelta(
  pointer: number,
  start: number,
  end: number,
  edgeSize: number,
  maxSpeed: number,
) {
  const startDistance = pointer - start;

  if (startDistance >= 0 && startDistance < edgeSize) {
    return -Math.max(2, maxSpeed * (1 - startDistance / edgeSize));
  }

  const endDistance = end - pointer;

  if (endDistance >= 0 && endDistance < edgeSize) {
    return Math.max(2, maxSpeed * (1 - endDistance / edgeSize));
  }

  return 0;
}

/**
 * Produces the period area's scroll-zone bounds, excluding the row header column.
 * @param rowColumnWidth - Width of the sticky row header, in pixels.
 * @example getPeriodZoneBounds(viewport, 125) // left starts 125 pixels into the viewport
 */
export function getPeriodZoneBounds(viewport: HTMLElement, rowColumnWidth: number) {
  const bounds = viewport.getBoundingClientRect();
  return {
    viewportBounds: bounds,
    left: bounds.left + rowColumnWidth,
    right: bounds.right,
  };
}
