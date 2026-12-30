import {
  useCallback,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  type SyntheticEvent,
} from 'react';
import { usePointerSession } from '../../hooks/usePointerSession/usePointerSession';
import {
  ROW_HEIGHT,
  type CalendarCellContext,
  type CalendarItemContext,
  type CalendarPeriod,
  type CalendarRecord,
  type TimelineCalendarProps,
} from '../../types';
import Row from '../Row/Row';
import useGridItemMove from './hooks/useGridItemMove/useGridItemMove';
import useGridItemResize from './hooks/useGridItemResize/useGridItemResize';

interface GridBodyProps<TRow extends CalendarRecord, TRecord extends CalendarRecord>
  extends Pick<
    TimelineCalendarProps<TRow, TRecord>,
    | 'rows' | 'records' | 'renderRow' | 'getItem'
    | 'selectedRowId' | 'selectedItemId' | 'onRowSelect'
    | 'onItemActivate' | 'canItemMove' | 'onItemMove' | 'onItemResize'
    | 'onCellActivate' | 'canActivateRowCells'
  > {
  first: number;
  last: number;
  viewportRef: RefObject<HTMLDivElement | null>;
  periods: readonly CalendarPeriod[];
  allPeriods: readonly CalendarPeriod[];
  gridColumns: string;
  leadingPeriodWidth: number;
}

const EMPTY_RECORDS = [] as const;

/**
 * Displays the visible resource rows and runs item moves and resizes across all of them.
 * Offscreen rows keep their scroll space. A drag continues after its source row scrolls out of view.
 * @param props.rows - Every resource row, including those outside the visible slice.
 * @param props.first - Index of the first row to show.
 * @param props.last - Index after the last row to show.
 * @param props.periods - Days shown as columns.
 * @param props.allPeriods - Every loaded day, including those outside the shown columns.
 * @example With first 4 and 150-pixel rows, 600 pixels are reserved above the first visible row.
 */
export default function GridBody<TRow extends CalendarRecord, TRecord extends CalendarRecord>({
  first,
  last,
  viewportRef,
  periods,
  allPeriods,
  gridColumns,
  leadingPeriodWidth,
  rows,
  records,
  renderRow,
  getItem,
  selectedRowId,
  selectedItemId,
  onRowSelect,
  onItemActivate,
  canItemMove,
  onItemMove,
  onItemResize,
  onCellActivate,
  canActivateRowCells,
}: GridBodyProps<TRow, TRecord>) {
  const pointer = usePointerSession();
  const startMove = useGridItemMove({ rows, canItemMove, onItemMove, viewportRef, pointer });
  const { startResize, resizeByKeyboard } = useGridItemResize({ allPeriods, onItemResize, viewportRef, pointer });

  // Stable handlers let memoized rows skip renders while still calling the page's latest callbacks.
  const latestRef = useRef({ onRowSelect, onItemActivate, onCellActivate });
  useLayoutEffect(() => {
    latestRef.current = { onRowSelect, onItemActivate, onCellActivate };
  });
  const selectRow = useCallback((row: TRow, source: 'row' | 'item') => latestRef.current.onRowSelect?.(row, source), []);
  const activateItem = useCallback((item: CalendarItemContext<TRow, TRecord>) => latestRef.current.onItemActivate?.(item), []);
  const activateCell = useCallback((cell: CalendarCellContext<TRow>) => latestRef.current.onCellActivate?.(cell), []);

  /**
   * Finds the item under an event, its source record and row, and the resize handle if one was used.
   * @returns Null when the event is outside an item, such as on an empty cell or an open item menu.
   * @example Pressing the end handle of task-1 returns its element, its row and record, and edge 'end'.
   */
  function findEventItem({ target, currentTarget }: SyntheticEvent<HTMLElement>) {
    // Item menus and details render in portals, but their React events still bubble here.
    if (!(target instanceof Element) || !currentTarget.contains(target)) return null;

    const element = target.closest<HTMLElement>('[data-item-id]');
    const rowId = element?.closest<HTMLElement>('[data-row-id]')?.dataset.rowId;
    const row = rows.find(candidate => candidate.id === rowId);
    const record = row && records[row.id]?.find(candidate => candidate.id === element?.dataset.itemId);
    if (!element || !row || !record) return null;

    const edge = target.closest<HTMLElement>('[data-resize-edge]')?.dataset.resizeEdge as 'start' | 'end' | undefined;
    return { element, edge, context: { row, record, item: getItem(record, row) } };
  }

  /**
   * Starts a resize from a handle or a move from the rest of an item, by mouse or pen.
   * @example Touch presses start nothing, so a finger can still scroll the calendar from an item.
   */
  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch' || event.button !== 0) return;

    const pressed = findEventItem(event);
    if (!pressed) return;

    if (pressed.edge) startResize(event, pressed.element, pressed.edge, pressed.context);
    else startMove(event, pressed.element, pressed.context);
  }

  /** Resizes from a focused handle. @example ArrowRight on an end handle extends the item one day. */
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const focused = findEventItem(event);
    if (focused?.edge) resizeByKeyboard(event, focused.edge, focused.context);
  }

  /** Ignores the click left by a drag. @example Dropping an item does not also select its row or open its menu. */
  function handleClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (pointer.isClickSuppressed()) event.stopPropagation();
  }

  return (
    <div
      role="rowgroup"
      className={pointer.activeType ?? undefined}
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
      onClickCapture={handleClickCapture}
    >
      <div style={{ height: first * ROW_HEIGHT }} aria-hidden="true" />
      {rows.slice(first, last).map(row => {
        const rowRecords = records[row.id] ?? EMPTY_RECORDS;

        return (
          <Row
            key={row.id}
            row={row}
            records={rowRecords}
            selected={row.id === selectedRowId}
            // Null unless this row holds the selected item, so other memoized rows skip the change.
            selectedItemId={rowRecords.find(record => record.id === selectedItemId)?.id ?? null}
            periods={periods}
            gridColumns={gridColumns}
            leadingPeriodWidth={leadingPeriodWidth}
            renderRow={renderRow}
            getItem={getItem}
            rowSelectable={Boolean(onRowSelect)}
            onRowSelect={selectRow}
            onItemActivate={activateItem}
            cellsActivatable={Boolean(onCellActivate)}
            canActivateRowCells={canActivateRowCells}
            onCellActivate={activateCell}
          />
        );
      })}
      <div style={{ height: (rows.length - last) * ROW_HEIGHT }} aria-hidden="true" />
    </div>
  );
}
