/**
 * Finds the part of an item under the pointer to anchor floating content, or null without an item.
 * @param trigger - The item's button element.
 * @param clientX - Pointer position in viewport coordinates; omit to anchor to the whole item.
 * @example getVisibleItemAnchor(button, event.clientX) // a multi-day item anchors to the hovered day only
 */
export function getVisibleItemAnchor(trigger: HTMLElement | null, clientX?: number) {
  if (!trigger) return null;

  const periodCells = trigger.closest('[data-row-id]')
    ?.querySelectorAll<HTMLElement>('[data-period]');
  // Ranged items can extend offscreen, so anchor details to the hovered visible period.
  const hoveredPeriod = clientX === undefined || clientX <= 0
    ? undefined
    : [...(periodCells ?? [])].find(cell => {
      const bounds = cell.getBoundingClientRect();

      return clientX >= bounds.left && clientX < bounds.right;
    });

  const itemBounds = trigger.getBoundingClientRect();
  const periodBounds = hoveredPeriod?.getBoundingClientRect();
  const anchorLeft = periodBounds ? Math.max(periodBounds.left, itemBounds.left) : itemBounds.left;
  const anchorRight = periodBounds ? Math.min(periodBounds.right, itemBounds.right) : itemBounds.right;

  return new DOMRect(
    anchorLeft,
    itemBounds.top,
    anchorRight - anchorLeft,
    itemBounds.height,
  );
}
