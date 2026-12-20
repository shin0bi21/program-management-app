import { useLayoutEffect, useState, type MouseEvent, type RefObject } from 'react';
import { useFloatingMenu } from '../../../../../FloatingMenu/hooks/useFloatingMenu';
import { getVisibleItemAnchor } from '../../utils/getVisibleItemAnchor';

const PRECISE_HOVER_QUERY = '(hover: hover) and (pointer: fine)';

interface UseItemMenuOptions {
  triggerRef: RefObject<HTMLButtonElement | null>;
  hasActions: boolean;

  hideDetails: () => void;
  showDetails: () => void;
}

/**
 * Opens the item's action menu at the clicked part of the item, runs the chosen action, and lets
 * touch devices, which cannot hover, open details from the menu.
 * @param options.triggerRef - The item button.
 * @param options.hasActions - Whether the item has menu actions; without them a click only hides details.
 * @example useItemMenu({ triggerRef, hasActions: true, hideDetails, showDetails }) // a click opens actions after the selection update
 */
export default function useItemMenu({ triggerRef, hasActions, hideDetails, showDetails }: UseItemMenuOptions) {
  const [pendingAnchorX, setPendingAnchorX] = useState<number | null>(null);
  const { isOpen, openAtRect, close, position, menuRef } = useFloatingMenu(
    triggerRef,
    { side: 'bottom', align: 'start' },
    { widthEstimate: 150, heightEstimate: 86 },
  );
  const supportsPreciseHover = typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia(PRECISE_HOVER_QUERY).matches;
  const showTouchDetails = isOpen && !supportsPreciseHover;

  /**
   * Closes an open menu or queues opening after the item selection update.
   * @example A click on a closed item queues the menu at event.clientX; a second click closes it.
   */
  function toggleMenu(event: MouseEvent<HTMLButtonElement>) {
    hideDetails();

    if (!hasActions) return;

    if (isOpen) {
      close();
      return;
    }

    setPendingAnchorX(event.clientX);
  }

  /**
   * Closes the menu before invoking an action without activating the containing item.
   * @example runAction(event, () => edit(task)) // the menu closes, then the edit opens
   */
  function runAction(event: MouseEvent<HTMLButtonElement>, action: () => void) {
    event.stopPropagation();
    close();
    action();
  }

  /**
   * Replaces the touch action menu with item details.
   * @example Tapping View details closes the menu and shows the item's details.
   */
  function viewDetails(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    close();
    showDetails();
  }

  useLayoutEffect(function openMenuAfterSelection() {
    if (pendingAnchorX === null) return;

    // Selection may change the layout above the calendar during the opening click.
    const anchor = getVisibleItemAnchor(triggerRef.current, pendingAnchorX);
    setPendingAnchorX(null);

    if (anchor) openAtRect(anchor);
  }, [pendingAnchorX, openAtRect, triggerRef]);

  return { isOpen, close, position, menuRef, showTouchDetails, onClick: toggleMenu, runAction, viewDetails };
}
