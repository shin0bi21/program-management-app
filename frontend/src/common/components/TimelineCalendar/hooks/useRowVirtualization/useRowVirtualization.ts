import { useVirtualizer } from '@tanstack/react-virtual';
import { useMemo, type RefObject } from 'react';
import { ROW_HEIGHT } from '../../types';

const HEADER_HEIGHT = 40;
const OVERSCAN_ROWS = 3;

/**
 * Produces the rows to mount and their first and last indices for a fixed-height calendar viewport.
 * Rows outside the window still take up scroll space but are not mounted.
 * @example useRowVirtualization(staff, viewportRef) // mounts the visible rows plus 3 on each side
 */
export function useRowVirtualization<TRow>(
  rows: readonly TRow[],
  viewportRef: RefObject<HTMLElement | null>,
) {
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => viewportRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: OVERSCAN_ROWS,
    scrollMargin: HEADER_HEIGHT,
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
