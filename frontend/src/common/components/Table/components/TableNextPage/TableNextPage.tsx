import type { RefObject } from 'react';
import useTableInfiniteScroll from './hooks/useTableInfiniteScroll/useTableInfiniteScroll';

interface TableNextPageProps {
  rootRef: RefObject<HTMLDivElement>;
  dataLength: number;
  hasNextPage: boolean;
  loadingNextPage: boolean;
  refreshing: boolean;
  onLoadNextPage: () => void;
}

/**
 * Renders the bottom scroll sentinel and loading status outside the table body.
 * @example <TableNextPage rootRef={wrapperRef} dataLength={data.length} hasNextPage={query.hasNextPage} ... />
 */
export default function TableNextPage({
  rootRef,
  dataLength,
  hasNextPage,
  loadingNextPage,
  refreshing,
  onLoadNextPage,
}: TableNextPageProps) {
  const sentinelRef = useTableInfiniteScroll({
    rootRef,
    dataLength,
    hasNextPage,
    loadingNextPage,
    refreshing,
    onLoadNextPage,
  });

  return (
    <>
      <div ref={sentinelRef} className="table-scroll-sentinel" aria-hidden="true" />
      {loadingNextPage && <div className="table-next-page-status" role="status">Loading more…</div>}
    </>
  );
}
