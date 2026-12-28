import { useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';
import useViewportDismissal from '../../../../../FloatingMenu/hooks/useViewportDismissal';
import { calculateFloatingPositionFromRect, type FloatingPosition } from '../../../../../FloatingMenu/utils/floatingPosition';
import { getVisibleItemAnchor } from '../../utils/getVisibleItemAnchor';

const HOVER_DETAILS_DELAY_MS = 120;

/**
 * Shows item details 120 ms after hover, or at once on keyboard focus, anchored to the visible part
 * of the item. Scrolling or resizing the viewport closes them.
 * @param triggerRef - The item button, set while the item is mounted.
 * @example const details = useItemDetails(buttonRef) // hovering opens details after 120 ms; leaving first cancels them
 */
export default function useItemDetails(triggerRef: RefObject<HTMLButtonElement | null>) {
  const detailRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<DOMRect | null>(null);
  const sizeRef = useRef<{ width: number; height: number } | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const [pending, setPending] = useState(false);
  const [position, setPosition] = useState<FloatingPosition | null>(null);
  const isOpen = position !== null;

  /**
   * Schedules hover details, replacing any earlier pending hover.
   * @example scheduleDetails(event) // details open 120 ms later at event.clientX
   */
  function scheduleDetails(event: MouseEvent<HTMLButtonElement>) {
    cancelPendingDetails();

    const clientX = event.clientX;
    setPending(true);
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      showDetails(clientX);
    }, HOVER_DETAILS_DELAY_MS);
  }

  /**
   * Opens details against the visible part of the item under the pointer.
   * @param clientX - Pointer position in viewport coordinates; omit to anchor to the whole item.
   * @example showDetails(event.clientX) // a multi-day item shows details under the hovered day
   */
  function showDetails(clientX?: number) {
    cancelPendingDetails();
    setPending(false);

    const anchor = getVisibleItemAnchor(triggerRef.current, clientX);

    if (!anchor) return;

    anchorRef.current = anchor;

    const measuredSize = sizeRef.current;
    const next = calculateFloatingPositionFromRect(
      anchor,
      { side: 'bottom', align: 'start' },
      {
        widthEstimate: measuredSize?.width ?? 300,
        heightEstimate: measuredSize?.height ?? 190,
        offset: 8,
      },
    );

    setPosition(current => current?.top === next.top && current.left === next.left ? current : next);
  }

  /**
   * Opens details at once, but only when the item has keyboard-visible focus.
   * @example Tabbing to an item opens its details; focus from a mouse click does not.
   */
  function showFocusedDetails() {
    if (triggerRef.current?.matches(':focus-visible')) showDetails();
  }

  /**
   * Closes visible details and cancels pending hover work.
   * @example hideDetails() // on mouse leave, blur, or pointer down nothing stays open or pending
   */
  function hideDetails() {
    cancelPendingDetails();

    anchorRef.current = null;
    setPending(false);
    setPosition(null);
  }

  /**
   * Cancels a pending timer without changing already-visible details.
   * @example cancelPendingDetails() // a pending hover never opens; open details stay
   */
  function cancelPendingDetails() {
    if (openTimerRef.current === null) return;

    window.clearTimeout(openTimerRef.current);
    openTimerRef.current = null;
  }

  useViewportDismissal(isOpen || pending, hideDetails);

  useLayoutEffect(function observeDetailsLifetime() {
    return function stopPendingDetails() {
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
    };
  }, []);

  useLayoutEffect(function observeDetailsSize() {
    const detail = detailRef.current;

    if (!isOpen || !detail) return undefined;

    const observedDetail = detail;

    /**
     * Repositions after the portal has been measured or resized.
     * @example Details that grow taller are repositioned against the same anchor.
     */
    function repositionDetails() {
      const anchor = anchorRef.current;

      if (!anchor) return;

      const bounds = observedDetail.getBoundingClientRect();
      sizeRef.current = { width: bounds.width, height: bounds.height };
      const next = calculateFloatingPositionFromRect(
        anchor,
        { side: 'bottom', align: 'start' },
        { widthEstimate: bounds.width, heightEstimate: bounds.height, offset: 8 },
      );

      setPosition(current => current?.top === next.top && current.left === next.left ? current : next);
    }

    repositionDetails();

    if (typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(repositionDetails);
    observer.observe(observedDetail);

    return () => observer.disconnect();
  }, [isOpen]);

  return { detailRef, position, showDetails, hideDetails, onMouseEnter: scheduleDetails, onFocus: showFocusedDetails };
}
