import { useVirtualizer } from '@tanstack/react-virtual';
import type { RefObject } from 'react';
import { ROW_HEIGHT } from '../../types';

const HEADER_HEIGHT = 40;
const OVERSCAN_ROWS = 3;

/**
 * Produces the first and exclusive last indices for a fixed-height calendar viewport.
 * Rows outside the window still take up scroll space but are not mounted.
 * @example useRowVirtualization(staff.length, viewportRef) // mounts the visible rows plus 3 on each side
 */
export function useRowVirtualization(
  rowCount: number,
  viewportRef: RefObject<HTMLElement | null>,
) {
  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => viewportRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: OVERSCAN_ROWS,
    scrollMargin: HEADER_HEIGHT,
  });

  const virtualItems = virtualizer.getVirtualItems();
  const first = virtualItems[0]?.index ?? 0;
  const last = virtualItems.length ? virtualItems[virtualItems.length - 1].index + 1 : 0;

  return { first, last };
}
