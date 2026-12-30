import { useCallback, useLayoutEffect, useRef, useState } from 'react';

const LIST_BATCH_SIZE = 25;
const SCROLL_THRESHOLD_PX = 32;

interface ListWindow {
  start: number;
  end: number;
}

interface UseListItemsOptions<T extends { id: string; label: string }> {
  options: readonly T[];
  searchEnabled?: boolean;
  /** Optional selected ID to seed a window of 25 items in each direction; omit to start at index 0. */
  anchorId?: string;
}

/**
 * Filters options and manages a 25-item scroll window for Checklist and FloatingSelect.
 * When `anchorId` is provided, the initial window includes 25 items before and after that option
 * and expands in both directions while preserving scroll offset when prepending previous items.
 * @param options.options - Full option list with unique IDs and searchable labels.
 * @param options.searchEnabled - Filters matches by case-insensitive label substring when true.
 * @param options.anchorId - Selected option ID used to center the initial window; omit to start at index 0.
 * @example const { containerRef, items, handleScroll, setSearch } = useListItems({ options, anchorId: value });
 */
export function useListItems<T extends { id: string; label: string }>({
  options,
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

  const start = Math.max(0, Math.min(windowRange.start, matches.length));
  const end = Math.max(start, Math.min(windowRange.end, matches.length));
  const items = matches.slice(start, end);

  useLayoutEffect(() => {
    const nextAnchor = query ? -1 : anchorIndex;
    setWindowRange(computeInitialWindow(matches.length, nextAnchor));
    if (nextAnchor < 0 && containerRef.current) containerRef.current.scrollTop = 0;
    // Reset only when the search query changes, not on unrelated option array identities.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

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

  const loadPrevious = useCallback(() => {
    if (start <= 0) return;

    if (containerRef.current) pendingScrollHeightRef.current = containerRef.current.scrollHeight;
    setWindowRange(current => ({
      ...current,
      start: Math.max(0, current.start - LIST_BATCH_SIZE),
    }));
  }, [start]);

  const loadNext = useCallback(() => {
    if (end >= matches.length) return;

    setWindowRange(current => ({
      ...current,
      end: Math.min(matches.length, current.end + LIST_BATCH_SIZE),
    }));
  }, [end, matches.length]);

  const ensureIndexVisible = useCallback((index: number) => {
    if (index < 0 || index >= matches.length) return;

    setWindowRange(current => {
      if (index >= current.start && index < current.end) return current;
      if (index < current.start) return { ...current, start: Math.max(0, index) };
      return { ...current, end: Math.min(matches.length, index + 1) };
    });
  }, [matches.length]);

  const resetToAnchor = useCallback((nextAnchorId?: string) => {
    const nextIndex = nextAnchorId ? options.findIndex(option => option.id === nextAnchorId) : -1;
    setWindowRange(computeInitialWindow(options.length, nextIndex));
  }, [options]);

  const handleScroll = useCallback(() => {
    const container = containerRef.current;
    if (!container || container.clientHeight === 0) return;

    if (container.scrollTop <= SCROLL_THRESHOLD_PX) loadPrevious();
    const distanceToBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    if (distanceToBottom <= SCROLL_THRESHOLD_PX) loadNext();
  }, [loadNext, loadPrevious]);

  return {
    containerRef,
    search,
    setSearch,
    matches,
    items,
    start,
    loadNext,
    ensureIndexVisible,
    resetToAnchor,
    handleScroll,
  };
}

/**
 * Computes an initial window with 25 items before and after `anchorIndex`,
 * or the first 25 items when no anchor is supplied.
 * @param total - Total number of filtered options.
 * @param anchorIndex - Index of the anchored option in matches, or negative when unanchored.
 * @example computeInitialWindow(100, 50) // { start: 25, end: 76 }
 */
function computeInitialWindow(total: number, anchorIndex: number): ListWindow {
  if (anchorIndex < 0) return { start: 0, end: Math.min(LIST_BATCH_SIZE, total) };

  const start = Math.max(0, anchorIndex - LIST_BATCH_SIZE);
  const end = Math.min(total, anchorIndex + LIST_BATCH_SIZE + 1);
  return { start, end };
}
