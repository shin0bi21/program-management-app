import { useEffect, useRef, type RefObject } from 'react';
import { INFINITE_SCROLL_ROOT_MARGIN } from '../../table.utils';

interface TableInfiniteScrollProps {
  rootRef: RefObject<HTMLDivElement>;
  dataLength: number;
  hasNextPage: boolean;
  loadingNextPage: boolean;
  refreshing: boolean;
  onLoadNextPage: () => void;
}

/**
 * Requests the next page when the bottom sentinel nears the scroll root's bottom edge
 * and displays the loading status outside the table body.
 * Observes only while another page exists and nothing is loading; each change re-observes,
 * so a sentinel still in view after a page loads requests the following page.
 * @example <TableInfiniteScroll rootRef={wrapperRef} dataLength={data.length} hasNextPage={query.hasNextPage} ... />
 */
export default function TableInfiniteScroll({
  rootRef,
  dataLength,
  hasNextPage,
  loadingNextPage,
  refreshing,
  onLoadNextPage,
}: TableInfiniteScrollProps) {
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    const root = rootRef.current;
    if (!sentinel || !root || !hasNextPage || loadingNextPage || refreshing) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) onLoadNextPage();
    }, { root, rootMargin: INFINITE_SCROLL_ROOT_MARGIN });

    observer.observe(sentinel);
    return () => observer.disconnect();
    // Re-observe after row appends so a still-visible sentinel triggers the next page.
  }, [dataLength, hasNextPage, loadingNextPage, onLoadNextPage, refreshing, rootRef]);

  return (
    <>
      <div ref={sentinelRef} className="table-scroll-sentinel" aria-hidden="true" />
      {loadingNextPage && <div className="table-next-page-status" role="status">Loading more…</div>}
    </>
  );
}
