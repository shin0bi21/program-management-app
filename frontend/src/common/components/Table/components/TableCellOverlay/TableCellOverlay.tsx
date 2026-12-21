import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import useViewportDismissal from '../../../FloatingMenu/hooks/useViewportDismissal';
import {
  isTableNavigationKey,
  type TableCellOverlayMode,
  type TableCellOverlayPlacement,
  type TableNavigationKey,
} from '../../Table.types';
import './TableCellOverlay.css';

interface TableCellOverlayProps {
  anchorEl: HTMLTableCellElement;
  mode: TableCellOverlayMode;
  placement?: TableCellOverlayPlacement;
  ariaLabel?: string;
  saving?: boolean;
  error?: string | null;
  onClose: (options?: { restoreFocus?: boolean }) => void;
  onSwitchToEditMode?: () => void;
  onNavigate?: (key: TableNavigationKey) => void;
  children: ReactNode;
}

interface OverlayLayout {
  top: number;
  left: number;
  width: number;
}

const VIEWPORT_MARGIN = 8;

/**
 * Portals a cell preview or editor directly over its table cell, clamped within the viewport.
 * Stops synthetic events from bubbling back to the table row.
 * In view mode, clicking outside or scrolling dismisses it; in edit mode, the editor owns blur/save dismissal.
 * @example <TableCellOverlay anchorEl={cellEl} mode="view" onClose={close}>{content}</TableCellOverlay>
 */
export default function TableCellOverlay({
  anchorEl,
  mode,
  placement = 'cover',
  ariaLabel,
  saving = false,
  error = null,
  onClose,
  onSwitchToEditMode,
  onNavigate,
  children,
}: TableCellOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<OverlayLayout>(() => computeOverlayLayout(anchorEl, null, placement));

  const reposition = useCallback(() => {
    setLayout(current => {
      const next = computeOverlayLayout(anchorEl, overlayRef.current, placement);
      if (current.top === next.top && current.left === next.left && current.width === next.width) {
        return current;
      }
      return next;
    });
  }, [anchorEl, placement]);

  useLayoutEffect(() => {
    reposition();
    const overlay = overlayRef.current;
    if (!overlay || typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(reposition);
    observer.observe(anchorEl);
    observer.observe(overlay);
    return () => observer.disconnect();
  }, [anchorEl, reposition]);

  useLayoutEffect(() => {
    if (mode === 'view') overlayRef.current?.focus({ preventScroll: true });
  }, [mode]);

  useViewportDismissal(mode === 'view', () => onClose({ restoreFocus: false }), overlayRef);

  useEffect(() => {
    if (mode !== 'edit') return undefined;

    window.addEventListener('scroll', reposition, { capture: true, passive: true });
    window.addEventListener('resize', reposition, { passive: true });
    return () => {
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    };
  }, [mode, reposition]);

  useEffect(() => {
    if (mode !== 'view') return undefined;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (overlayRef.current?.contains(target)) return;
      if (anchorEl.contains(target)) return;
      onClose({ restoreFocus: false });
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [anchorEl, mode, onClose]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    event.stopPropagation();

    if (mode !== 'view') return;

    if (event.key === 'Escape') {
      event.preventDefault();
      onClose({ restoreFocus: true });
    } else if (event.key === 'Enter' && onSwitchToEditMode) {
      event.preventDefault();
      onSwitchToEditMode();
    } else if (isTableNavigationKey(event.key) && onNavigate) {
      event.preventDefault();
      onNavigate(event.key);
    }
  };

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (mode !== 'view' || !onSwitchToEditMode) return;
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && overlayRef.current?.contains(selection.anchorNode)) {
      return;
    }
    onSwitchToEditMode();
  };

  const handleDoubleClick = () => {
    if (mode === 'view' && onSwitchToEditMode) onSwitchToEditMode();
  };

  return createPortal(
    <div
      ref={overlayRef}
      role="dialog"
      aria-label={ariaLabel}
      tabIndex={mode === 'view' ? -1 : undefined}
      className={`table-cell-overlay ${mode === 'edit' ? 'editing' : 'viewing'}${placement === 'below' ? ' below' : ''}`}
      style={{ top: layout.top, left: layout.left, width: layout.width }}
      onClick={handleClick}
      onDoubleClick={event => {
        event.stopPropagation();
        handleDoubleClick();
      }}
      onKeyDown={handleKeyDown}
    >
      {children}
      {saving && <div className="table-cell-editor-status" role="status">Saving…</div>}
      {error && <div className="table-cell-editor-error" role="alert">{error}</div>}
    </div>,
    document.body,
  );
}

/**
 * Computes fixed coordinates aligned to the cell's left or right edge (and top or bottom edge),
 * matching the cell width and clamping inside the viewport margins when needed.
 * View and edit modes share the exact same sizing so promoting never shifts or resizes the box.
 * @example computeOverlayLayout(cellEl, overlayEl)
 */
function computeOverlayLayout(
  anchorEl: HTMLElement,
  overlayEl: HTMLElement | null,
  placement: TableCellOverlayPlacement,
): OverlayLayout {
  const anchorRect = anchorEl.getBoundingClientRect();
  const maxWidth = Math.max(0, window.innerWidth - VIEWPORT_MARGIN * 2);
  const width = Math.min(anchorRect.width, maxWidth);
  const measuredHeight = overlayEl?.getBoundingClientRect().height ?? anchorRect.height;

  const top = placement === 'below'
    ? alignBelowWithinViewport(anchorRect.top, anchorRect.bottom, measuredHeight, window.innerHeight)
    : alignWithinViewport(anchorRect.top, anchorRect.bottom, measuredHeight, window.innerHeight);

  return {
    left: alignWithinViewport(anchorRect.left, anchorRect.right, width, window.innerWidth),
    top,
    width,
  };
}

/**
 * Places an overlay directly below the anchor edge, flipping above if it would overflow the viewport.
 * @example alignBelowWithinViewport(100, 144, 160, 800) // 144
 */
function alignBelowWithinViewport(anchorTop: number, anchorBottom: number, size: number, viewportSize: number) {
  if (anchorBottom + size <= viewportSize - VIEWPORT_MARGIN) {
    return Math.max(VIEWPORT_MARGIN, anchorBottom);
  }
  if (anchorTop - size >= VIEWPORT_MARGIN) {
    return anchorTop - size;
  }
  const maxStart = viewportSize - size - VIEWPORT_MARGIN;
  return Math.max(VIEWPORT_MARGIN, Math.min(anchorBottom, maxStart));
}

/**
 * Aligns an overlay edge to the cell's start edge (left/top), flips to the end edge (right/bottom)
 * when expanding forward would overflow, and clamps inside the viewport margins otherwise.
 * @example alignWithinViewport(820, 960, 200, 1000) // 760
 */
function alignWithinViewport(start: number, end: number, size: number, viewportSize: number) {
  const maxStart = viewportSize - size - VIEWPORT_MARGIN;
  if (start + size <= viewportSize - VIEWPORT_MARGIN) {
    return Math.max(VIEWPORT_MARGIN, start);
  }
  if (end - size >= VIEWPORT_MARGIN) {
    return end - size;
  }
  return Math.max(VIEWPORT_MARGIN, Math.min(start, maxStart));
}
