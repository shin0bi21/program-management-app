import type { ReactNode, RefObject } from 'react';
import { useRowVirtualization } from '../../hooks/useRowVirtualization/useRowVirtualization';

interface GridProps {
  viewportRef: RefObject<HTMLDivElement | null>;
  ariaLabel: string;
  rowCount: number;
  header: ReactNode;
  children: (visibleRows: ReturnType<typeof useRowVirtualization>) => ReactNode;
}

/**
 * Displays the calendar's scroll viewport, shared by the date headings and resource rows.
 * @param props.rowCount - Number of resource rows, including those scrolled out of view.
 * @param props.header - Date headings, which stay visible while the rows scroll.
 * @param props.children - Renders the rows from the first and exclusive last indices near the viewport.
 * @example With 60 rows, only the few rows near the scroll position reach children.
 */
export default function Grid({ viewportRef, ariaLabel, rowCount, header, children }: GridProps) {
  const visibleRows = useRowVirtualization(rowCount, viewportRef);

  return (
    <div ref={viewportRef} className="body" role="grid" aria-label={ariaLabel}>
      {header}
      {children(visibleRows)}
    </div>
  );
}
