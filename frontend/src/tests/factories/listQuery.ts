import type { InfiniteListQueryResult } from '../../query/hooks/useInfiniteListQuery';

/**
 * Builds a settled, fully loaded cursor-list result for components that read a list query.
 * @param rows - Loaded rows in display order.
 * @param overrides - Loading, failure, or paging state that differs from a settled, complete list.
 * @example makeListQuery([task], { hasNextPage: true, loadNextPage }) // one row with another page
 */
export function makeListQuery<T>(
  rows: T[],
  overrides: Partial<InfiniteListQueryResult<T>> = {},
): InfiniteListQueryResult<T> {
  return {
    rows,
    loading: false,
    refreshing: false,
    loadingNextPage: false,
    hasNextPage: false,
    loadNextPage: () => undefined,
    retryNextPage: () => undefined,
    nextPageError: '',
    retry: () => undefined,
    error: '',
    ...overrides,
  };
}
