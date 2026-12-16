interface ItemPreviewBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Produces a non-interactive copy of an item, clipped to the calendar viewport, for drag feedback.
 * The caller owns the returned host and removes it when the move or resize completes or cancels.
 * @param sourceElement - The item element to copy at its current position.
 * @param variant - Adds the move or resize preview class.
 * @example const { host, element } = createItemPreview(viewport, item, 'move') // later: host.remove()
 */
export function createItemPreview(
  viewport: HTMLElement,
  sourceElement: HTMLElement,
  variant: 'move' | 'resize',
) {
  const bounds = getPreviewBounds(viewport);
  const itemBounds = sourceElement.getBoundingClientRect();
  const host = document.createElement('div');
  host.className = 'timeline-calendar-portal';
  host.inert = true;
  Object.assign(host.style, getPreviewHostStyle(bounds));

  const element = sourceElement.cloneNode(true) as HTMLElement;
  element.classList.add('item-preview', `item-${variant}-preview`);
  element.setAttribute('aria-hidden', 'true');
  Object.assign(element.style, {
    position: 'absolute',
    left: `${itemBounds.left - bounds.left}px`,
    top: `${itemBounds.top - bounds.top}px`,
    width: `${itemBounds.width}px`,
    height: `${itemBounds.height}px`,
    gridColumn: '',
    transform: '',
  });
  host.appendChild(element);
  document.body.appendChild(host);
  return { host, element, bounds, itemBounds };
}

/**
 * Measures the clipping rectangle shared by the preview host and item copy.
 * @example getPreviewBounds(viewport) // { left: 0, top: 120, width: 960, height: 480 }
 */
function getPreviewBounds(viewport: HTMLElement) {
  const bounds = viewport.getBoundingClientRect();
  return { left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height };
}

/**
 * Converts viewport bounds into fixed portal coordinates.
 * @example getPreviewHostStyle({ left: 0, top: 120, width: 960, height: 480 }) // { left: '0px', top: '120px', ... }
 */
function getPreviewHostStyle(bounds: ItemPreviewBounds) {
  return {
    left: `${bounds.left}px`,
    top: `${bounds.top}px`,
    width: `${bounds.width}px`,
    height: `${bounds.height}px`,
  };
}
