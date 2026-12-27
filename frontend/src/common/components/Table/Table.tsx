import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnSizingState,
  type SortingState,
  type TableOptions,
  type TableState,
  type Updater,
  type VisibilityState,
} from '@tanstack/react-table';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type useInfiniteListQuery from '../../../query/hooks/useInfiniteListQuery';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import MessageOverlay from '../MessageOverlay/MessageOverlay';
import TableBody from './components/TableBody/TableBody';
import TableHeader from './components/TableHeader/TableHeader';
import TableToolbar from './components/TableToolbar/TableToolbar';
import useTableResize from './hooks/useTableResize/useTableResize';
import {
  DEFAULT_COLUMN,
  getEffectiveColumnVisibility,
  normalizeTableColumns,
  resolveColumnWidths,
} from './table.utils';
import './Table.css';

/**
 * Flat columns use unique, nonempty IDs shared by sorting, visibility, and saved widths.
 * A column sorts when its ID is one of the state's sort keys; headers also label visibility and resize controls.
 * Column size/minSize/maxSize values are CSS pixels.
 */
export type TableColumnDef<T, TValue = unknown> = ColumnDef<T, TValue> & {
  columns?: never;
  header: string;
} & (
  | { id: string }
  | { accessorKey: string; id?: string }
);

interface TableProps<T extends { id: string }> {
  /** Plural record name, such as "Hours"; names the table and its empty and unavailable messages. */
  label: string;
  columns: TableColumnDef<T, unknown>[];

  // Rows, loading, and failure
  /**
   * The cursor list from useInfiniteListQuery. Table shows its rows, loading states, and next
   * page, and reports its errors and out-of-order notice to the page messages.
   */
  query: ReturnType<typeof useInfiniteListQuery<T>>;
  /** Search or filters are applied, so an empty list says no records match them. */
  filtered?: boolean;

  // Selection
  /** Selected row ID. */
  selectedKey?: string | null;
  scrollToSelected?: boolean;
  /** Reports the original record from row activation or navigation; the caller updates selectedKey. */
  onRowSelect?: (item: T) => void;

  // Sorting, column sizing, and visibility
  /** Caller-owned table state; omit for a fixed table that does not sort or resize. */
  state?: Pick<TableState, 'sorting' | 'columnSizing' | 'columnVisibility'>
    & Required<Pick<TableOptions<unknown>, 'onSortingChange' | 'onColumnSizingChange' | 'onColumnVisibilityChange'>>
    & {
      /** Column IDs the server can sort by; only these columns' headers request sorting. */
      sortKeys: readonly string[];
    };

  // Layout
  /** Optional height cap when the parent does not constrain the table. */
  maxHeight?: string;
}

const EMPTY_SORT_KEYS: readonly string[] = [];
const EMPTY_SORTING: SortingState = [];
const EMPTY_SIZING: ColumnSizingState = {};
const EMPTY_VISIBILITY: VisibilityState = {};

/**
 * Displays a cursor list using TanStack Table directly for sorting, visibility, and column sizing.
 * Displays load failures and keeps refresh warnings alongside the affected rows.
 * Sorting requests go to the state's owner; this component does not fetch or sort records.
 * @param props.label - Plural record name; "Hours" names the table, "Hours unavailable", and "No hours found".
 * @param props.columns - Flat columns with stable IDs and string headers; grouped columns are rejected.
 * @param props.query - Loaded rows and paging state from useInfiniteListQuery; row IDs identify rows.
 * @param props.state - Caller-owned sorting, widths, and visibility; omitted for a fixed table.
 * @example Two task records and Name/Status columns produce two rows with each task's name and status.
 */
export default function Table<T extends { id: string }>({
  label,
  columns,
  query,
  filtered = false,
  maxHeight,
  selectedKey,
  scrollToSelected = false,
  onRowSelect,
  state,
}: TableProps<T>) {
  const sortKeys = state?.sortKeys ?? EMPTY_SORT_KEYS;
  const sorting = state?.sorting ?? EMPTY_SORTING;
  const columnSizing = state?.columnSizing ?? EMPTY_SIZING;
  const columnVisibility = state?.columnVisibility ?? EMPTY_VISIBILITY;
  const onColumnSizingChange = state?.onColumnSizingChange;
  const { rows: data, loading, refreshing, loadingNextPage, nextPageError, refreshNotice } = query;
  const updating = refreshing || loadingNextPage;
  const unavailable = Boolean(query.error && data.length === 0);
  const records = label.toLowerCase();
  const emptyMessage = filtered ? `No ${records} match these filters` : `No ${records} found`;
  const wrapperRef = useRef<HTMLDivElement>(null);
  const previousPageIndexRef = useRef(query.pageIndex);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [messageArea, setMessageArea] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (previousPageIndexRef.current === query.pageIndex) return;
    previousPageIndexRef.current = query.pageIndex;
    wrapperRef.current?.scrollTo?.({ top: 0 });
  }, [query.pageIndex]);

  useLayoutEffect(() => {
    const page = wrapperRef.current?.closest('main');
    setMessageArea(page?.querySelector<HTMLElement>(':scope > [data-page-messages]') ?? null);
  }, []);
  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || typeof ResizeObserver === 'undefined') return;

    // clientWidth rounds fractional CSS pixels and can create a scrollbar with no usable scroll range.
    const observer = new ResizeObserver(([entry]) => setViewportWidth(entry.contentRect.width));
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  const tanstackColumns = useMemo(
    () => normalizeTableColumns(columns, sortKeys),
    [columns, sortKeys],
  );
  const effectiveVisibility = useMemo(
    () => getEffectiveColumnVisibility(columns, columnVisibility),
    [columns, columnVisibility],
  );
  const canResize = Boolean(onColumnSizingChange);
  const resize = useTableResize({
    viewportRef: wrapperRef,
    viewportWidth,
    widths: columnSizing,
    onCommit: onColumnSizingChange,
    enabled: canResize,
  });

  // A drag release commits its previewed width; otherwise TanStack is resetting a column's size.
  const handleColumnSizingChange = useCallback((updater: Updater<ColumnSizingState>) => {
    if (!canResize || resize.commitResize()) return;
    onColumnSizingChange?.(updater);
  }, [canResize, onColumnSizingChange, resize]);

  const table = useReactTable({
    data,
    columns: tanstackColumns,
    defaultColumn: DEFAULT_COLUMN,
    state: {
      sorting,
      columnSizing,
      columnVisibility: effectiveVisibility,
      columnSizingInfo: resize.info,
    },
    manualSorting: true,
    enableMultiSort: false,
    // Headers request ascending first, then toggle; a sorted column never returns to unsorted.
    sortDescFirst: false,
    enableSortingRemoval: false,
    // Header sort requests go straight to the caller, which validates them and reloads ordered rows.
    onSortingChange: state?.onSortingChange,
    onColumnVisibilityChange: state?.onColumnVisibilityChange,
    columnResizeMode: 'onEnd',
    enableColumnResizing: canResize,
    onColumnSizingInfoChange: resize.onSizingInfoChange,
    onColumnSizingChange: handleColumnSizingChange,
    getCoreRowModel: getCoreRowModel(),
    getRowId: row => row.id,
  });

  const leafColumns = table.getAllLeafColumns();
  const { widths: resolvedColumnWidths, totalWidth } = useMemo(
    () => resolveColumnWidths(leafColumns, viewportWidth),
    // TanStack columns retain identity while their controlled sizing and visibility change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [leafColumns, columnSizing, effectiveVisibility, viewportWidth],
  );
  const headers = table.getHeaderGroups()[0].headers;
  const rows = table.getRowModel().rows;
  const isResizing = Boolean(table.getState().columnSizingInfo.isResizingColumn);

  const messages = <MessageOverlay inline messages={[
    query.error && {
      message: unavailable ? `${label} unavailable` : query.error,
      details: unavailable ? query.error : undefined,
      action: { label: 'Retry', onClick: query.retry },
    },
    nextPageError && !loadingNextPage && {
      message: 'More rows unavailable',
      details: nextPageError,
      action: { label: 'Retry', onClick: query.retryNextPage },
    },
    refreshNotice && {
      severity: 'warning',
      message: 'This table’s data is out of order.',
      action: { label: 'Refresh', onClick: refreshNotice.onRefresh, disabled: refreshNotice.refreshing },
    },
  ]} />;

  return (
    <div className="table-container" style={{ maxHeight }}>
      <TableToolbar
        columns={state ? leafColumns : undefined}
        hasPreviousPage={query.hasPreviousPage}
        hasNextPage={query.hasNextPage}
        pagingDisabled={loading || updating}
        onPreviousPage={query.previousPage}
        onNextPage={query.nextPage}
      />
      <div
        ref={wrapperRef}
        className={`table-wrapper${isResizing ? ' resizing' : ''}`}
      >
        {messageArea ? createPortal(messages, messageArea) : messages}
        <table
          className={`table${loading ? ' loading' : ''}`}
          aria-label={label}
          aria-busy={loading || updating || undefined}
          style={{ width: totalWidth, minWidth: totalWidth }}
        >
          <colgroup>
            {headers.map(header => (
              <col
                key={header.column.id}
                style={{ width: resolvedColumnWidths[header.column.id] }}
              />
            ))}
          </colgroup>
          <TableHeader
            headers={headers}
            onResizeDrag={resize.startResize}
            onResizeKeyDown={resize.resizeByStep}
          />
          <TableBody
            data={data}
            rows={rows}
            visibleColumnCount={headers.length}
            loading={loading}
            refreshing={updating}
            unavailable={unavailable}
            emptyMessage={emptyMessage}
            selectedKey={selectedKey}
            scrollToSelected={scrollToSelected}
            wrapperRef={wrapperRef}
            onRowSelect={onRowSelect}
          />
        </table>
        {resize.guide && <div className="table-resize-guide" aria-hidden="true" style={resize.guide} />}
        {updating && data.length > 0 && (
          <div className="table-refresh-status" role="status" aria-label="Updating rows">
            <LoadingSpinner label="Updating rows…" />
          </div>
        )}
      </div>
    </div>
  );
}
