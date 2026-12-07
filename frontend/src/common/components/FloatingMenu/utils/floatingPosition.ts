type Side = 'top' | 'bottom' | 'left' | 'right';
type Alignment = 'start' | 'end' | 'center';

export interface Placement {
  side: Side;
  align?: Alignment;
}

export interface FloatingPosition {
  top: number;
  left: number;
}

export interface PlacementOptions {
  /** Gap between anchor and menu edge. Default: 4 */
  offset?: number;
  /** Estimated menu width for collision detection. Default: 160 */
  widthEstimate?: number;
  /** Estimated menu height for collision detection. Default: 200 */
  heightEstimate?: number;
}

const DEFAULT_OFFSET = 4;
const DEFAULT_WIDTH_ESTIMATE = 160;
const DEFAULT_HEIGHT_ESTIMATE = 200;

/**
 * Chooses which side of the anchor the menu opens on, flipping to the opposite side
 * only when the preferred side lacks room and the opposite side has it.
 * @param preferred - Side requested by the caller.
 * @param rect - Anchor bounds in viewport pixels.
 * @param heightEstimate - Expected menu height in pixels.
 * @param widthEstimate - Expected menu width in pixels.
 * @param offset - Gap between anchor and menu in pixels.
 * @example resolveSide('bottom', rectNearViewportBottom, 200, 160, 4) // 'top'
 */
function resolveSide(
  preferred: Side,
  rect: DOMRect,
  heightEstimate: number,
  widthEstimate: number,
  offset: number,
): Side {
  switch (preferred) {
    case 'bottom':
      return window.innerHeight - rect.bottom - offset < heightEstimate && rect.top - offset >= heightEstimate
        ? 'top'
        : 'bottom';
    case 'top':
      return rect.top - offset < heightEstimate && window.innerHeight - rect.bottom - offset >= heightEstimate
        ? 'bottom'
        : 'top';
    case 'right':
      return window.innerWidth - rect.right - offset < widthEstimate && rect.left - offset >= widthEstimate
        ? 'left'
        : 'right';
    case 'left':
      return rect.left - offset < widthEstimate && window.innerWidth - rect.right - offset >= widthEstimate
        ? 'right'
        : 'left';
  }
}

/**
 * Chooses how the menu lines up along the anchor's edge, swapping start and end when the
 * preferred alignment would overflow the viewport. Center alignment is clamped later instead.
 * @param preferred - Alignment requested by the caller.
 * @param side - Resolved side the menu opens on.
 * @param rect - Anchor bounds in viewport pixels.
 * @param heightEstimate - Expected menu height in pixels.
 * @param widthEstimate - Expected menu width in pixels.
 * @example resolveAlignment('start', 'bottom', rectNearRightEdge, 200, 160) // 'end'
 */
function resolveAlignment(
  preferred: Alignment,
  side: Side,
  rect: DOMRect,
  heightEstimate: number,
  widthEstimate: number,
): Alignment {
  const isVerticalSide = side === 'top' || side === 'bottom';

  if (isVerticalSide) {
    // alignment affects left/right position of the menu
    if (preferred === 'start') {
      // left-aligned: check if menu fits to the right of rect.left
      return rect.left + widthEstimate <= window.innerWidth ? 'start' : 'end';
    }
    if (preferred === 'end') {
      // right-aligned: check if menu fits to the left of rect.right
      return rect.right - widthEstimate >= 0 ? 'end' : 'start';
    }
  } else {
    // alignment affects top/bottom position of the menu
    if (preferred === 'start') {
      return rect.top + heightEstimate <= window.innerHeight ? 'start' : 'end';
    }
    if (preferred === 'end') {
      return rect.bottom - heightEstimate >= 0 ? 'end' : 'start';
    }
  }

  return preferred; // 'center' — handled in computePosition with clamping
}

/**
 * Converts a resolved side and alignment into viewport coordinates, clamped so the menu stays on screen.
 * @param side - Side of the anchor the menu opens on.
 * @param align - Alignment along the anchor's edge.
 * @param rect - Anchor bounds in viewport pixels.
 * @param offset - Gap between anchor and menu in pixels.
 * @param widthEstimate - Expected menu width in pixels.
 * @param heightEstimate - Expected menu height in pixels.
 * @example computePosition('bottom', 'start', new DOMRect(10, 20, 80, 30), 4, 160, 200) // { top: 54, left: 10 }
 */
function computePosition(
  side: Side,
  align: Alignment,
  rect: DOMRect,
  offset: number,
  widthEstimate: number,
  heightEstimate: number,
): FloatingPosition {
  let top = 0;
  let left = 0;

  // Primary axis (side)
  switch (side) {
    case 'bottom': top = rect.bottom + offset; break;
    case 'top':    top = rect.top - heightEstimate - offset; break;
    case 'right':  left = rect.right + offset; break;
    case 'left':   left = rect.left - widthEstimate - offset; break;
  }

  const isVerticalSide = side === 'top' || side === 'bottom';

  // Secondary axis (alignment)
  if (isVerticalSide) {
    switch (align) {
      case 'start':  left = rect.left; break;
      case 'end':    left = rect.right - widthEstimate; break;
      case 'center': {
        const centered = rect.left + rect.width / 2 - widthEstimate / 2;
        left = Math.max(0, Math.min(centered, window.innerWidth - widthEstimate));
        break;
      }
    }
  } else {
    switch (align) {
      case 'start':  top = rect.top; break;
      case 'end':    top = rect.bottom - heightEstimate; break;
      case 'center': {
        const centered = rect.top + rect.height / 2 - heightEstimate / 2;
        top = Math.max(0, Math.min(centered, window.innerHeight - heightEstimate));
        break;
      }
    }
  }

  const maxTop = Math.max(0, window.innerHeight - heightEstimate);
  const maxLeft = Math.max(0, window.innerWidth - widthEstimate);

  return {
    top: Math.max(0, Math.min(top, maxTop)),
    left: Math.max(0, Math.min(left, maxLeft)),
  };
}

/**
 * Positions a floating menu beside an anchor element, flipping and clamping it to stay within the viewport.
 * @param anchor - Element the menu opens from.
 * @param placement - Preferred side and alignment; defaults to below, start-aligned.
 * @param options - Gap and size estimates in pixels.
 * @example calculateFloatingPosition(button) // { top, left } just below the button
 */
export function calculateFloatingPosition(
  anchor: HTMLElement,
  placement: Placement = { side: 'bottom', align: 'start' },
  options: PlacementOptions = {},
): FloatingPosition {
  return calculateFloatingPositionFromRect(anchor.getBoundingClientRect(), placement, options);
}

/**
 * Positions a floating menu beside viewport bounds, flipping and clamping it to stay within the viewport.
 * @param rect - Anchor bounds in viewport pixels.
 * @param placement - Preferred side and alignment; defaults to below, start-aligned.
 * @param options - Gap (default 4px) and size estimates (default 160×200px).
 * @example calculateFloatingPositionFromRect(new DOMRect(10, 20, 80, 30)) // { top: 54, left: 10 }
 */
export function calculateFloatingPositionFromRect(
  rect: DOMRect,
  placement: Placement = { side: 'bottom', align: 'start' },
  options: PlacementOptions = {},
): FloatingPosition {
  const offset = options.offset ?? DEFAULT_OFFSET;
  const widthEstimate = options.widthEstimate ?? DEFAULT_WIDTH_ESTIMATE;
  const heightEstimate = options.heightEstimate ?? DEFAULT_HEIGHT_ESTIMATE;
  const align = placement.align ?? 'start';

  const resolvedSide = resolveSide(placement.side, rect, heightEstimate, widthEstimate, offset);
  const resolvedAlign = resolveAlignment(align, resolvedSide, rect, heightEstimate, widthEstimate);

  return computePosition(resolvedSide, resolvedAlign, rect, offset, widthEstimate, heightEstimate);
}

/**
 * Positions a floating menu at a pointer location, such as a context-menu click.
 * @param x - Horizontal viewport coordinate in pixels.
 * @param y - Vertical viewport coordinate in pixels.
 * @param placement - Preferred side and alignment; defaults to below, start-aligned.
 * @param options - Gap and size estimates in pixels.
 * @example calculateFloatingPositionFromPoint(100, 200) // { top: 204, left: 100 }
 */
export function calculateFloatingPositionFromPoint(
  x: number,
  y: number,
  placement: Placement = { side: 'bottom', align: 'start' },
  options: PlacementOptions = {},
): FloatingPosition {
  const point = new DOMRect(x, y, 0, 0);
  return calculateFloatingPositionFromRect(point, placement, options);
}
