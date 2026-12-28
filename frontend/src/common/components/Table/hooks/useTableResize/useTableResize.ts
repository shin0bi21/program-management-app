import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
  type TouchEvent,
} from 'react';
import type { ColumnSizingInfoState, ColumnSizingState, Header, Updater } from '@tanstack/react-table';
import { MIN_COLUMN_WIDTH, MAX_COLUMN_WIDTH, RESIZE_KEYBOARD_STEP, clampColumnWidth } from '../../table.utils';

const EMPTY_INFO: ColumnSizingInfoState = {
  startOffset: null, startSize: null, deltaOffset: null, deltaPercentage: null,
  isResizingColumn: false, columnSizingStart: [],
};

export type ResizeEvent = MouseEvent<HTMLButtonElement> | TouchEvent<HTMLButtonElement>;

interface ResizeSession {
  id: string;
  widths: ColumnSizingState;
  width: number;
  left: number;
  scrollLeft: number;
  viewport: HTMLDivElement;
  clamp: (width: number) => number;
  controller: AbortController;
}

interface UseTableResizeOptions {
  /** Scroll container that positions the drag guide. */
  viewportRef: RefObject<HTMLDivElement>;
  /** Viewport width in CSS pixels; resizing keeps visible columns at least this wide. */
  viewportWidth?: number;
  /** Saved widths; a resize keeps them for every column it does not measure. */
  widths: ColumnSizingState;
  onCommit: ((widths: ColumnSizingState) => void) | undefined;
  enabled?: boolean;
}

/**
 * Owns column resize gestures: drag previews, keyboard steps, and the widths each one saves.
 * Every resize starts from the rendered widths so the first move never shifts a column, and keeps
 * saved widths for hidden columns. TanStack owns drag offsets and release timing.
 * @example Dragging Status from 280.5px to 330.5px saves Name's rendered 320.25px alongside it.
 */
export default function useTableResize({
  viewportRef,
  viewportWidth = 0,
  widths,
  onCommit,
  enabled = true,
}: UseTableResizeOptions) {
  const session = useRef<ResizeSession | null>(null);
  const infoRef = useRef(EMPTY_INFO);
  const [info, setInfo] = useState(EMPTY_INFO);
  const [guide, setGuide] = useState<{ left: number; top: number; height: number }>();

  function previewWidth(current: ResizeSession) {
    return current.clamp(current.width + (infoRef.current.deltaOffset ?? 0)
      + current.viewport.scrollLeft - current.scrollLeft);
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
    infoRef.current = EMPTY_INFO;
    setInfo(EMPTY_INFO);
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
  function lockWidths<T>(header: Header<T, unknown>, cell: HTMLTableCellElement) {
    const cells = cell.parentElement?.children;
    return {
      ...widths,
      ...Object.fromEntries(header.headerGroup.headers.flatMap((sibling, index) => sibling.column.getCanResize()
        ? [[sibling.column.id, cells?.[index]?.getBoundingClientRect().width || sibling.getSize()]]
        : [])),
    };
  }

  /**
   * Limits one column to its own size limits and to the width that keeps the table filling the viewport.
   * @example With 40px of fixed columns in a 400px viewport, Name cannot shrink below 360px.
   */
  function clampFor<T>(header: Header<T, unknown>, locked: ColumnSizingState) {
    const { minSize = MIN_COLUMN_WIDTH, maxSize = MAX_COLUMN_WIDTH } = header.column.columnDef;
    const siblingWidth = header.headerGroup.headers.reduce((sum, sibling) => {
      if (sibling.column.id === header.column.id) return sum;
      const width = sibling.column.getCanResize()
        ? locked[sibling.column.id] ?? sibling.getSize()
        : sibling.getSize();
      return sum + width;
    }, 0);
    const minimum = Math.max(minSize, viewportWidth - siblingWidth);
    return (width: number) => clampColumnWidth(width, minimum, maxSize);
  }

  function onSizingInfoChange(updater: Updater<ColumnSizingInfoState>) {
    const next = typeof updater === 'function' ? updater(infoRef.current) : updater;
    infoRef.current = next;
    setInfo(next);
    if (!next.isResizingColumn) cancel();
    else updateGuide();
  }

  function commitResize() {
    const current = session.current;
    if (!current) return false;
    onCommit?.({ ...current.widths, [current.id]: previewWidth(current) });
    return true;
  }

  function startResize<T>(header: Header<T, unknown>, event: ResizeEvent) {
    const viewport = viewportRef.current;
    if (!viewport || session.current || ('touches' in event ? event.touches.length !== 1 : event.button !== 0)) return;
    const cell = event.currentTarget.closest('th')!;
    const locked = lockWidths(header, cell);
    const controller = new AbortController();
    const document = cell.ownerDocument;
    session.current = {
      id: header.column.id, widths: locked, width: locked[header.column.id],
      left: cell.getBoundingClientRect().left - viewport.getBoundingClientRect().left - viewport.clientLeft + viewport.scrollLeft,
      scrollLeft: viewport.scrollLeft, viewport, controller, clamp: clampFor(header, locked),
    };

    // Scope TanStack's document listeners to this gesture so cancellation and unmount remove them.
    // Touchend has no remaining touches; pass its changed touch to TanStack's release handler.
    const context = {
      addEventListener(type: string, listener: EventListener, options?: AddEventListenerOptions | boolean) {
        document.addEventListener(type, type === 'touchend' ? (event: Event) => {
          const touch = event as globalThis.TouchEvent;
          listener({ touches: touch.changedTouches, cancelable: false } as unknown as Event);
        } : listener, { ...(typeof options === 'object' ? options : {}), signal: controller.signal });
      },
      removeEventListener(type: string, listener: EventListener) { document.removeEventListener(type, listener); },
    } as Document;
    document.addEventListener('touchcancel', cancel, { signal: controller.signal });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') cancel(); }, { signal: controller.signal });
    document.defaultView?.addEventListener('blur', cancel, { signal: controller.signal });
    viewport.addEventListener('scroll', updateGuide, { signal: controller.signal });
    header.getResizeHandler(context)(event);
  }

  /**
   * Saves one keyboard step when ArrowLeft or ArrowRight is pressed on a resize handle.
   * @example ArrowRight on a 180px Name handle saves 190px.
   */
  function resizeByStep<T>(header: Header<T, unknown>, event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;

    event.preventDefault();
    const locked = lockWidths(header, event.currentTarget.closest('th')!);
    const step = event.key === 'ArrowLeft' ? -RESIZE_KEYBOARD_STEP : RESIZE_KEYBOARD_STEP;
    onCommit?.({ ...locked, [header.column.id]: clampFor(header, locked)(locked[header.column.id] + step) });
  }

  return { info, guide, onSizingInfoChange, commitResize, startResize, resizeByStep };
}
