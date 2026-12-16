import { useVirtualizer } from '@tanstack/react-virtual';
import { useMemo, type RefObject } from 'react';

/**
 * Produces the rows to mount and their first and last indices for a fixed-height calendar viewport.
 * Rows outside the window still take up scroll space but are not mounted.
 * @param rowHeight - Rendered height of every row, in pixels.
 * @param headerHeight - Height of the sticky header above the first row, in pixels.
 * @param overscanRows - Extra rows mounted beyond each edge of the visible window.
 * @example useRowVirtualization(staff, viewportRef, 48, 40, 5) // mounts the visible rows plus 5 on each side
 */
export function useRowVirtualization<TRow>(
  rows: readonly TRow[],
  viewportRef: RefObject<HTMLElement | null>,
  rowHeight: number,
  headerHeight: number,
  overscanRows: number,
) {
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => viewportRef.current,
    estimateSize: () => rowHeight,
    overscan: overscanRows,
    scrollMargin: headerHeight,
  });

  const virtualItems = virtualizer.getVirtualItems();
  const first = virtualItems[0]?.index ?? 0;
  const last = virtualItems.length ? virtualItems[virtualItems.length - 1].index + 1 : 0;

  return useMemo(() => ({
    first,
    last,
    rows: rows.slice(first, last),
  }), [first, last, rows]);
}
