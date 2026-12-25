import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export const LIST_BATCH_SIZE = 25;
const SCROLL_THRESHOLD_PX = 32;

interface ListWindow {
  start: number;
  end: number;
}

interface UseListItemsOptions<T extends { id: string; label: string }> {
  options: readonly T[];
  dynamicItems?: boolean;
  searchEnabled?: boolean;
  /** Optional selected ID to seed a window of 25 items in each direction; omit to start at index 0. */
  anchorId?: string;
}

/**
 * Shared filtering and 25-item scroll-batching hook for Checklist and FloatingSelect.
 * When `anchorId` is provided, the initial window includes 25 items before and after that option
 * and expands in both directions while preserving scroll offset when loading upward.
 * @example const { containerRef, items, handleScroll, setSearch } = useListItems({ options, anchorId: value });
 */
export function useListItems<T extends { id: string; label: string }>({
  options,
  dynamicItems = true,
  searchEnabled = true,
  anchorId,
}: UseListItemsOptions<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pendingScrollHeightRef = useRef<number | null>(null);
  const wasEmptyRef = useRef(false);
  const [search, setSearch] = useState('');
  const query = searchEnabled ? search.toLowerCase() : '';
  const matches = query ? options.filter(option => option.label.toLowerCase().includes(query)) : options;
  const anchorIndex = anchorId ? matches.findIndex(option => option.id === anchorId) : -1;
  const [windowRange, setWindowRange] = useState<ListWindow>(() => (
    computeInitialWindow(matches.length, anchorIndex)
  ));

  const start = dynamicItems ? Math.max(0, Math.min(windowRange.start, matches.length)) : 0;
  const end = dynamicItems ? Math.max(start, Math.min(windowRange.end, matches.length)) : matches.length;
  const items = dynamicItems ? matches.slice(start, end) : matches;
  const hasMoreBefore = dynamicItems && start > 0;
  const hasMoreAfter = dynamicItems && end < matches.length;

  useLayoutEffect(() => {
    const nextAnchor = query ? -1 : anchorIndex;
    setWindowRange(computeInitialWindow(matches.length, nextAnchor));
    if (nextAnchor < 0 && containerRef.current) containerRef.current.scrollTop = 0;
    // Reset only when the search query or dynamic mode changes, not on unrelated option array identities.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, dynamicItems]);

  // Seed the window once async options arrive after an empty initial render.
  useLayoutEffect(() => {
    if (wasEmptyRef.current && matches.length > 0) {
      setWindowRange(computeInitialWindow(matches.length, query ? -1 : anchorIndex));
    }
    wasEmptyRef.current = matches.length === 0;
  }, [anchorIndex, matches.length, query]);

  useLayoutEffect(() => {
    const prevHeight = pendingScrollHeightRef.current;
    const container = containerRef.current;
    if (prevHeight === null || !container) return;

    pendingScrollHeightRef.current = null;
    container.scrollTop += container.scrollHeight - prevHeight;
  }, [start]);

  const loadMoreBefore = useCallback(() => {
    if (!dynamicItems || start <= 0) return;

    if (containerRef.current) pendingScrollHeightRef.current = containerRef.current.scrollHeight;
    setWindowRange(current => ({
      ...current,
      start: Math.max(0, current.start - LIST_BATCH_SIZE),
    }));
  }, [dynamicItems, start]);

  const loadMoreAfter = useCallback(() => {
    if (!dynamicItems || end >= matches.length) return;

    setWindowRange(current => ({
      ...current,
      end: Math.min(matches.length, current.end + LIST_BATCH_SIZE),
    }));
  }, [dynamicItems, end, matches.length]);

  const ensureIndexVisible = useCallback((index: number) => {
    if (!dynamicItems || index < 0 || index >= matches.length) return;

    setWindowRange(current => {
      if (index >= current.start && index < current.end) return current;
      if (index < current.start) return { ...current, start: Math.max(0, index) };
      return { ...current, end: Math.min(matches.length, index + 1) };
    });
  }, [dynamicItems, matches.length]);

  const resetToAnchor = useCallback((nextAnchorId?: string) => {
    const nextIndex = nextAnchorId ? options.findIndex(option => option.id === nextAnchorId) : -1;
    setWindowRange(computeInitialWindow(options.length, nextIndex));
  }, [options]);

  const handleScroll = useCallback(() => {
    const container = containerRef.current;
    if (!container || container.clientHeight === 0) return;

    if (container.scrollTop <= SCROLL_THRESHOLD_PX) loadMoreBefore();
    const distanceToBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    if (distanceToBottom <= SCROLL_THRESHOLD_PX) loadMoreAfter();
  }, [loadMoreAfter, loadMoreBefore]);

  return {
    containerRef,
    search,
    setSearch,
    query,
    matches,
    items,
    start,
    end,
    hasMoreBefore,
    hasMoreAfter,
    loadMoreBefore,
    loadMoreAfter,
    ensureIndexVisible,
    resetToAnchor,
    handleScroll,
  };
}

/**
 * Computes an initial window with 25 items before and after `anchorIndex`,
 * or the first 25 items when no anchor is supplied.
 * @example computeInitialWindow(100, 50) // { start: 25, end: 76 }
 */
function computeInitialWindow(total: number, anchorIndex: number): ListWindow {
  if (anchorIndex < 0) return { start: 0, end: Math.min(LIST_BATCH_SIZE, total) };

  const start = Math.max(0, anchorIndex - LIST_BATCH_SIZE);
  const end = Math.min(total, anchorIndex + LIST_BATCH_SIZE + 1);
  return { start, end };
}
