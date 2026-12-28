import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import type { ColumnSizingState, Header, RowData } from '@tanstack/react-table';
import { MIN_COLUMN_WIDTH, MAX_COLUMN_WIDTH, RESIZE_KEYBOARD_STEP, clampColumnWidth, type AppTableFeatures } from '../../table.utils';

interface ResizeSession {
  id: string;
  pointerId: number;
  widths: ColumnSizingState;
  width: number;
  startX: number;
  deltaX: number;
  left: number;
  scrollLeft: number;
  viewport: HTMLDivElement;
  clamp: (width: number) => number;
  controller: AbortController;
}

interface UseTableResizeOptions {
  /** Scroll container that positions the drag guide. */
  viewportRef: RefObject<HTMLDivElement>;
  /** Saved widths; a resize keeps them for every column it does not measure. */
  widths: ColumnSizingState;
  /** Rendered viewport width used to keep visible columns filling the viewport. */
  viewportWidth: number;
  onCommit: ((widths: ColumnSizingState) => void) | undefined;
  enabled?: boolean;
}

/**
 * Owns column resize gestures: pointer drags, keyboard steps, preview guide, and saved widths.
 * Every resize starts from the rendered widths so the first move never shifts a column, and keeps
 * saved widths for hidden columns.
 * @example Dragging Status from 280.5px to 330.5px saves Name's rendered 320.25px alongside it.
 */
export default function useTableResize({
  viewportRef,
  widths,
  viewportWidth,
  onCommit,
  enabled = true,
}: UseTableResizeOptions) {
  const session = useRef<ResizeSession | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [guide, setGuide] = useState<{ left: number; top: number; height: number }>();

  function previewWidth(current: ResizeSession) {
    return current.clamp(current.width + current.deltaX + current.viewport.scrollLeft - current.scrollLeft);
  }

  function updateGuide() {
    const current = session.current;
    if (!current) return;
    setGuide({
      left: current.left + previewWidth(current),
      top: current.viewport.scrollTop,
      height: current.viewport.clientHeight,
    });
  }

  const cancel = useCallback(() => {
    session.current?.controller.abort();
    session.current = null;
    setIsResizing(false);
    setGuide(undefined);
  }, []);

  useEffect(() => () => { session.current?.controller.abort(); }, []);
  useEffect(() => { if (!enabled) cancel(); }, [enabled, cancel]);

  /**
   * Captures a resize's starting widths: the saved widths, with each visible resizable column at
   * its rendered width, keeping fractional pixels.
   * @param header - Header being resized; its group lists the visible columns in cell order.
   * @param cell - Rendered header cell whose row supplies the sibling cells.
   * @example A 180.5px Name header starts at 180.5px while a hidden Notes width stays saved.
   */
  function lockWidths<T extends RowData>(header: Header<AppTableFeatures, T, unknown>, cell: HTMLTableCellElement) {
    const cells = cell.parentElement?.children;
    const siblingHeaders = header.headerGroup?.headers ?? [];
    return {
      ...widths,
      ...Object.fromEntries(siblingHeaders.flatMap((sibling, index) => sibling.column.getCanResize()
        ? [[sibling.column.id, cells?.[index]?.getBoundingClientRect().width || sibling.getSize()]]
        : [])),
    };
  }

  /**
   * Limits one column to its own size limits and to the width that keeps the table filling the viewport.
   * @example With 40px of fixed columns in a 400px viewport, Name cannot shrink below 360px.
   */
  function clampFor<T extends RowData>(header: Header<AppTableFeatures, T, unknown>, locked: ColumnSizingState) {
    const siblingHeaders = header.headerGroup?.headers ?? [];
    const siblingWidth = siblingHeaders.reduce((sum, sibling) => {
      if (sibling.column.id === header.column.id) return sum;
      const width = sibling.column.getCanResize()
        ? locked[sibling.column.id] ?? sibling.column.getSize()
        : sibling.column.getSize();
      return sum + width;
    }, 0);
    const { minSize = MIN_COLUMN_WIDTH, maxSize = MAX_COLUMN_WIDTH } = header.column.columnDef;
    const minimum = Math.max(minSize, viewportWidth - siblingWidth);
    return (width: number) => clampColumnWidth(width, minimum, maxSize);
  }

  function startResize<T extends RowData>(header: Header<AppTableFeatures, T, unknown>, event: PointerEvent<HTMLButtonElement>) {
    const viewport = viewportRef.current;
    if (!viewport || session.current || event.isPrimary === false || event.button !== 0) return;
    const cell = event.currentTarget.closest('th');
    if (!cell) return;

    event.preventDefault();
    const locked = lockWidths(header, cell);
    const controller = new AbortController();
    const ownerDocument = cell.ownerDocument;
    session.current = {
      id: header.column.id,
      pointerId: event.pointerId,
      widths: locked,
      width: locked[header.column.id],
      startX: event.clientX,
      deltaX: 0,
      left: cell.getBoundingClientRect().left - viewport.getBoundingClientRect().left - viewport.clientLeft + viewport.scrollLeft,
      scrollLeft: viewport.scrollLeft,
      viewport,
      controller,
      clamp: clampFor(header, locked),
    };
    setIsResizing(true);
    updateGuide();

    const onMove = (moveEvent: globalThis.PointerEvent) => {
      const current = session.current;
      if (!current || moveEvent.pointerId !== current.pointerId) return;
      current.deltaX = moveEvent.clientX - current.startX;
      updateGuide();
    };
    const onUp = (upEvent: globalThis.PointerEvent) => {
      const current = session.current;
      if (!current || upEvent.pointerId !== current.pointerId) return;
      const nextWidths = { ...current.widths, [current.id]: previewWidth(current) };
      cancel();
      onCommit?.(nextWidths);
    };
    const onCancel = (cancelEvent: globalThis.PointerEvent) => {
      const current = session.current;
      if (!current || cancelEvent.pointerId !== current.pointerId) return;
      cancel();
    };

    ownerDocument.addEventListener('pointermove', onMove, { signal: controller.signal });
    ownerDocument.addEventListener('pointerup', onUp, { signal: controller.signal });
    ownerDocument.addEventListener('pointercancel', onCancel, { signal: controller.signal });
    ownerDocument.addEventListener('keydown', keyEvent => {
      if (keyEvent.key === 'Escape') cancel();
    }, { signal: controller.signal });
    ownerDocument.defaultView?.addEventListener('blur', cancel, { signal: controller.signal });
    viewport.addEventListener('scroll', updateGuide, { signal: controller.signal });
  }

  /**
   * Saves one keyboard step when ArrowLeft or ArrowRight is pressed on a resize handle.
   * @example ArrowRight on a 180px Name handle saves 190px.
   */
  function resizeByStep<T extends RowData>(header: Header<AppTableFeatures, T, unknown>, event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;

    event.preventDefault();
    const cell = event.currentTarget.closest('th');
    if (!cell) return;

    const locked = lockWidths(header, cell);
    const step = event.key === 'ArrowLeft' ? -RESIZE_KEYBOARD_STEP : RESIZE_KEYBOARD_STEP;
    onCommit?.({ ...locked, [header.column.id]: clampFor(header, locked)(locked[header.column.id] + step) });
  }

  return { isResizing, guide, startResize, resizeByStep };
}
