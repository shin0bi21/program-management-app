import {
  hashKey,
  useInfiniteQuery,
  useQueryClient,
  type QueryClient,
  type QueryFunctionContext,
  type QueryKey,
} from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useSyncExternalStore, useRef, useLayoutEffect, useState } from 'react';
import type { CursorPage } from '../../../../backend/src/common/contracts/validation/queryParams';
import type { ListOrdering } from '../listOrdering';
import {
  registerInfiniteListQuery,
  reconcileInfiniteListData,
  reconcileInfiniteListRead,
  subscribeInfiniteListView,
  getInfiniteListViewState,
  refreshInfiniteListView,
} from '../infiniteListCache';
import { getErrorMessage } from '../../http/errors';

interface InfiniteListQueryOptions<T> {
  queryKey: QueryKey;
  queryFn: (context: QueryFunctionContext<QueryKey, string | null>) => Promise<CursorPage<T>>;
  errorMessage: string;
  ordering?: ListOrdering<T>;
  enabled?: boolean;
}

/**
 * Supplies one page of a table's cursor list at a time, caching visited pages for instant back/forward navigation.
 * Changing the query key starts on page 0 without previous rows; unused lists are discarded immediately.
 * @param options.queryKey - Identifies the list and its search, filters, and sorting,
 * e.g. ['tasks', 'table', filters, sorting].
 * @param options.queryFn - Fetches one page using its cursor and cancellation signal;
 * returns { rows, nextCursor }. Forward the signal to the API adapter.
 * @param options.errorMessage - Fallback text when a page cannot load.
 * @param options.ordering - How to read and compare each row's sort value after an edit.
 * @returns Current page rows, loading/error states, and previous/next/retry actions. refreshNotice offers
 * a first-page refresh when an edited row no longer fits its position; edits stay in place.
 * @example Loading 50 rows then calling nextPage advances to the next 50 rows; previousPage returns to the first 50.
 */
export default function useInfiniteListQuery<T extends { id: string }>({
  queryKey,
  queryFn,
  errorMessage,
  ordering,
  enabled = true,
}: InfiniteListQueryOptions<T>) {
  const queryClient = useQueryClient();
  const queryIdentity = hashKey(queryKey);
  const [pageState, setPageState] = useState({ queryIdentity, index: 0 });
  const refreshOptionsRef = useRef({ queryKey, queryFn, queryIdentity });

  useLayoutEffect(() => {
    refreshOptionsRef.current = { queryKey, queryFn, queryIdentity };
  }, [queryFn, queryIdentity, queryKey]);
  useEffect(() => {
    registerInfiniteListQuery(queryClient, queryKey, { ordering });
  }, [ordering, queryClient, queryKey]);

  const query = useInfiniteQuery(createInfiniteListQueryOptions(queryClient, queryKey, queryFn, enabled));

  /**
   * Calls the listener when edits change this list's order warning or refresh state.
   * @param listener - Requests another snapshot when this exact list changes.
   * @returns A cleanup function that removes this listener.
   * @example Editing a sort value can notify a second observer of the same query.
   */
  const subscribeToView = useCallback((listener: () => void) => (
    subscribeInfiniteListView(queryClient, queryKey, listener)
  ), [queryClient, queryKey]);

  /**
   * Reports whether edited rows fit their positions or need a refresh.
   * @returns 'current' when no misplaced edit is detected, 'retained' for misplaced edits, or
   * 'refreshing' while those edits await a first-page refresh.
   * @example A misplaced edited row produces 'retained' until refresh or correction.
   */
  const getViewState = useCallback(() => getInfiniteListViewState(queryClient, queryKey), [queryClient, queryKey]);
  const viewState = useSyncExternalStore(subscribeToView, getViewState, getViewState);

  /**
   * Replaces loaded rows with a fresh first page, keeping existing rows if loading fails.
   * Cancels the exact list's pending fetch; failures appear through the hook's error state.
   * @example Refreshing a 100-row list successfully replaces it with the first 50 fresh rows.
   */
  const refreshView = useCallback(() => {
    const options = refreshOptionsRef.current;
    if (options.queryIdentity !== queryIdentity) return;

    const { queryKey: refreshKey, queryFn: loadPage, queryIdentity: refreshKeyIdentity } = options;
    void refreshInfiniteListView(queryClient, refreshKey, async () => {
      await queryClient.cancelQueries({ queryKey: refreshKey, exact: true });
      await queryClient.fetchInfiniteQuery({
        ...createInfiniteListQueryOptions(queryClient, refreshKey, loadPage),
        pages: 1,
        staleTime: 0,
      });
      if (refreshOptionsRef.current.queryIdentity === refreshKeyIdentity) {
        setPageState({ queryIdentity: refreshKeyIdentity, index: 0 });
      }
    }).catch(() => undefined);
  }, [queryClient, queryIdentity]);
  const refreshNotice = useMemo(() => viewState === 'current'
    ? undefined
    : { refreshing: viewState === 'refreshing', onRefresh: refreshView }, [refreshView, viewState]);
  const loadedPageCount = query.data?.pages.length ?? 0;
  const rawPageIndex = pageState.queryIdentity === queryIdentity ? pageState.index : 0;
  const pageIndex = loadedPageCount === 0 ? 0 : Math.min(rawPageIndex, loadedPageCount - 1);
  const rows = useMemo(
    () => query.data?.pages[pageIndex]?.rows ?? [],
    [query.data, pageIndex],
  );
  const { refetch, fetchNextPage } = query;
  const nextPageError = query.isFetchNextPageError && query.error
    ? getErrorMessage(query.error, errorMessage)
    : '';
  const hasPreviousPage = pageIndex > 0;
  const hasNextPage = (pageIndex + 1 < loadedPageCount)
    || (Boolean(query.hasNextPage) && !query.isError);

  /**
   * Fetches the next cursor page and advances the active page index only if this query is still current.
   * @example Fetching page 2 advances pageIndex from 0 to 1 once the response succeeds.
   */
  const fetchAndAdvance = useCallback(() => {
    const targetIndex = pageIndex + 1;
    void fetchNextPage().then(result => {
      if (
        refreshOptionsRef.current.queryIdentity === queryIdentity
        && !result.isError
        && (result.data?.pages.length ?? 0) > targetIndex
      ) {
        setPageState({ queryIdentity, index: targetIndex });
      }
    });
  }, [fetchNextPage, pageIndex, queryIdentity]);

  /**
   * Moves back to the previous cached cursor page.
   * @example Calling previousPage on page 2 displays page 1 immediately without refetching.
   */
  const previousPage = useCallback(() => {
    if (query.isFetching) return;
    setPageState(current => {
      const index = current.queryIdentity === queryIdentity ? current.index : 0;
      return { queryIdentity, index: Math.max(0, index - 1) };
    });
  }, [query.isFetching, queryIdentity]);

  /**
   * Advances to the next cursor page, reusing it from cache when already visited or fetching it once.
   * @example Calling nextPage on page 1 fetches page 2 and advances once it loads.
   */
  const nextPage = useCallback(() => {
    if (query.isFetching) return;
    if (pageIndex + 1 < loadedPageCount) {
      setPageState({ queryIdentity, index: pageIndex + 1 });
      return;
    }
    if (!query.hasNextPage || query.isError) return;
    fetchAndAdvance();
  }, [fetchAndAdvance, loadedPageCount, pageIndex, query.hasNextPage, query.isError, query.isFetching, queryIdentity]);

  /**
   * Retries a failed next-page request while keeping the current page visible, advancing on success.
   * @example Retry after a failed second page keeps page 1 visible and moves to page 2 once recovered.
   */
  const retryNextPage = useCallback(() => {
    if (!query.hasNextPage || query.isFetching) return;
    fetchAndAdvance();
  }, [fetchAndAdvance, query.hasNextPage, query.isFetching]);

  /**
   * Reloads the collection and exposes its result through the returned data/error state.
   * @example Retry after an initial failure requests the collection again.
   */
  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);

  return {
    rows,
    pageIndex,
    refreshNotice,
    loading: !enabled || query.isLoading,
    refreshing: query.isFetching && !query.isFetchingNextPage && !query.isLoading,
    loadingNextPage: query.isFetchingNextPage,
    hasPreviousPage,
    hasNextPage,
    previousPage,
    nextPage,
    retryNextPage,
    nextPageError,
    retry,
    error: query.error && !query.isFetchNextPageError ? getErrorMessage(query.error, errorMessage) : '',
  };
}

/**
 * Configures cursor loading so normal requests and first-page refreshes preserve concurrent edits.
 * @param queryClient - Owns the list cache and concurrent edit tracking.
 * @param queryKey - The list and its filters/sorting.
 * @param queryFn - Loads one cursor page; no request runs until the returned queryFn is called.
 * @returns Shared cursor and reconciliation options; request failures propagate to TanStack Query.
 * @example Both loading paths start with a null cursor and reconcile saved rows before displaying them.
 */
function createInfiniteListQueryOptions<T extends { id: string }>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  queryFn: InfiniteListQueryOptions<T>['queryFn'],
  enabled = true,
) {
  return {
    queryKey,
    enabled,
    gcTime: 0,
    /**
     * Loads one cursor page while tracking edits that arrive before it completes.
     * @param context - TanStack request identity, page cursor, and cancellation signal.
     * @returns The requested page, or the loader's rejection.
     * @example A null pageParam requests the first page using context.signal.
     */
    queryFn: (context: QueryFunctionContext<QueryKey, string | null>) => (
      reconcileInfiniteListRead(queryClient, context.queryKey, () => queryFn(context))
    ),
    initialPageParam: null as string | null,
    /**
     * Supplies the cursor for the following page, or ends pagination.
     * @param page - The last page returned by the API.
     * @example A page with nextCursor: null returns undefined.
     */
    getNextPageParam: (page: CursorPage<T>) => page.nextCursor ?? undefined,
    /**
     * Preserves edits received during loading and reuses unchanged cached values.
     * @param previous - Cached infinite-page data before this result arrived.
     * @param incoming - Fetched infinite-page data to reconcile with saved changes.
     * @example A row saved during loading replaces its older value in incoming pages.
     */
    structuralSharing: (previous: unknown, incoming: unknown) => (
      reconcileInfiniteListData<T>(queryClient, queryKey, previous, incoming)
    ),
  };
}
