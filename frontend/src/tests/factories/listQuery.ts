import type useInfiniteListQuery from '../../query/hooks/useInfiniteListQuery';

/**
 * Builds a settled, fully loaded cursor-list result for components that read a list query.
 * @param rows - Loaded rows in display order.
 * @param overrides - Loading, failure, or paging state that differs from a settled, complete list.
 * @example makeListQuery([task], { hasNextPage: true, nextPage }) // one row with another page
 */
export function makeListQuery<T extends { id: string }>(
  rows: T[],
  overrides: Partial<ReturnType<typeof useInfiniteListQuery<T>>> = {},
): ReturnType<typeof useInfiniteListQuery<T>> {
  return {
    rows,
    pageIndex: 0,
    loading: false,
    refreshing: false,
    loadingNextPage: false,
    hasPreviousPage: false,
    hasNextPage: false,
    previousPage: () => undefined,
    nextPage: () => undefined,
    retryNextPage: () => undefined,
    nextPageError: '',
    retry: () => undefined,
    error: '',
    refreshNotice: undefined,
    ...overrides,
  };
}
