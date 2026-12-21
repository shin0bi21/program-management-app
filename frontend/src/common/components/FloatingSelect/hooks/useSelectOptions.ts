import { useLayoutEffect, useState } from 'react';
import { useListItems } from '../../../hooks/useListItems';
import type { FloatingSelectOption } from '../types';

export interface UseSelectOptionsOptions {
  id: string;
  value: string;
  options: readonly FloatingSelectOption[];
  isOpen?: boolean;
}

/**
 * Supplies the selector's search results, bidirectional 25-item scroll window centered on the selection,
 * and keyboard-highlighted choice.
 * @example With 120 choices and value at index 50, the initial window shows 25..75 and expands both ways on scroll.
 */
export function useSelectOptions({ id, value, options, isOpen = true }: UseSelectOptionsOptions) {
  const {
    containerRef: listRef,
    search,
    setSearch,
    matches,
    items: visibleMatches,
    start: windowStart,
    ensureIndexVisible,
    resetToAnchor,
    handleScroll,
  } = useListItems({ options, dynamicItems: true, anchorId: value });
  const [activeValue, setActiveValue] = useState<string | null>(value);

  const activeIndex = Math.max(0, matches.findIndex(option => option.id === activeValue));
  const activeOption = matches[activeIndex];
  const listId = `${id}-options`;
  const activeId = activeOption ? `${listId}-${activeIndex}` : undefined;

  useLayoutEffect(() => {
    if (isOpen && activeOption) {
      ensureIndexVisible(activeIndex);
      if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [activeId, activeIndex, activeOption, ensureIndexVisible, isOpen, search]);

  /**
   * Replaces search text; non-empty searches highlight the first match from the top,
   * while clearing re-centers the window and highlight on the selected value.
   * @param nextSearch - Label text to match, ignoring letter case.
   * @example Searching 'art' highlights the first match; clearing returns to the selected option.
   */
  const changeSearch = (nextSearch: string) => {
    setSearch(nextSearch);
    if (nextSearch) {
      setActiveValue(null);
      if (listRef.current) listRef.current.scrollTop = 0;
      return;
    }

    setActiveValue(value);
    resetToAnchor(value);
  };

  /**
   * Moves one highlight with wraparound; empty match sets remain unchanged.
   * @param offset - 1 for the next match, or -1 for the previous match.
   * @example Moving -1 from the first of three matches highlights the third.
   */
  const moveActiveOption = (offset: 1 | -1) => {
    if (matches.length === 0) return;

    const nextIndex = (activeIndex + offset + matches.length) % matches.length;
    ensureIndexVisible(nextIndex);
    setActiveValue(matches[nextIndex].id);
  };

  return {
    search,
    changeSearch,
    matches,
    visibleMatches,
    windowStart,
    activeIndex,
    activeOption,
    activeId,
    listId,
    listRef,
    handleScroll,
    setActiveValue,
    moveActiveOption,
  };
}
