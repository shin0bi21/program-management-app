import {
  useTable,
  type ColumnDef,
  type ColumnSizingState,
  type ColumnVisibilityState,
  type OnChangeFn,
  type RowData,
  type SortingState,
} from '@tanstack/react-table';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type useInfiniteListQuery from '../../../query/hooks/useInfiniteListQuery';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import MessageOverlay, { type MessageValue } from '../MessageOverlay/MessageOverlay';
import TableBody from './components/TableBody/TableBody';
import TableHeader from './components/TableHeader/TableHeader';
import TableToolbar from './components/TableToolbar/TableToolbar';
import useTableResize from './hooks/useTableResize/useTableResize';
import {
  DEFAULT_COLUMN,
  TABLE_FEATURES,
  resolveColumnWidths,
} from './table.utils';
import './Table.css';

/**
 * Flat columns use unique, nonempty IDs shared by sorting, visibility, and saved widths.
 * A column sorts when its ID is one of the state's sort keys; headers also label visibility and resize controls.
 * Column size/minSize/maxSize values are CSS pixels.
 */
export type TableColumnDef<T extends RowData> = ColumnDef<typeof TABLE_FEATURES, T, unknown> & {
  id: string;
  header: string;
  columns?: never;
};

interface TableProps<T extends { id: string }> {
  /** Plural record name, such as "Hours"; names the table and its empty and unavailable messages. */
  label: string;
  columns: TableColumnDef<T>[];
  /** Buttons shown at the start of the toolbar, such as "+ Add". */
  actions?: ReactNode;

  // Rows, loading, and failure
  /**
   * The cursor list from useInfiniteListQuery. Table shows its rows, loading states, and next
   * page, and reports its errors and out-of-order notice.
   */
  query: ReturnType<typeof useInfiniteListQuery<T>>;
  /** Search or filters are applied, so an empty list says no records match them. */
  filtered?: boolean;
  /** Colors a row's background; 'danger' is red. */
  getRowTone?: (item: T) => 'danger' | undefined;

  // Selection
  /** Selected row ID. */
  selectedKey?: string | null;
  /** Reports the original record from row activation or navigation; the caller updates selectedKey. */
  onRowSelect?: (item: T) => void;

  // Sorting, column sizing, and visibility
  /** Caller-owned table state; omit for a fixed table that does not sort or resize. */
  state?: {
    /** Column IDs the server can sort by; only these columns' headers request sorting. */
    sortKeys: readonly string[];
    sorting: SortingState;
    onSortingChange: OnChangeFn<SortingState>;
    columnSizing: ColumnSizingState;
    onColumnSizingChange: OnChangeFn<ColumnSizingState>;
    columnVisibility: ColumnVisibilityState;
    onColumnVisibilityChange: OnChangeFn<ColumnVisibilityState>;
  };
}

/**
 * Displays a cursor list using TanStack Table directly for sorting, visibility, and column sizing.
 * Reports its own load failures and refresh warnings.
 * Sorting requests go to the state's owner; this component does not fetch or sort records.
 * @param props.label - Plural record name; "Hours" names the table, "Hours unavailable", and "No hours found".
 * @param props.columns - Flat columns with unique IDs and string headers.
 * @param props.query - Loaded rows and paging state from useInfiniteListQuery; row IDs identify rows.
 * @param props.state - Caller-owned sorting, widths, and visibility; omitted for a fixed table.
 * @example Two task records and Name/Status columns produce two rows with each task's name and status.
 */
export default function Table<T extends { id: string }>({
  label,
  columns,
  actions,
  query,
  filtered = false,
  getRowTone,
  selectedKey,
  onRowSelect,
  state,
}: TableProps<T>) {
  const sortKeys = state?.sortKeys;
  const data = query.rows;
  const updating = query.refreshing || query.loadingNextPage;

  // Viewport
  const wrapperRef = useRef<HTMLDivElement>(null);
  const previousPageIndexRef = useRef(query.pageIndex);
  const [viewportWidth, setViewportWidth] = useState(0);

  useEffect(() => {
    if (previousPageIndexRef.current === query.pageIndex) return;
    previousPageIndexRef.current = query.pageIndex;
    if (wrapperRef.current) wrapperRef.current.scrollTop = 0;
  }, [query.pageIndex]);

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    // clientWidth rounds fractional CSS pixels and can create a scrollbar with no usable scroll range.
    const observer = new ResizeObserver(([entry]) => setViewportWidth(entry.contentRect.width));
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  // Table model
  const tanstackColumns = useMemo(
    () => columns.map(column => ({ ...column, enableSorting: sortKeys?.includes(column.id) ?? false })),
    [columns, sortKeys],
  );
  const table = useTable({
    features: TABLE_FEATURES,
    data,
    columns: tanstackColumns,
    defaultColumn: DEFAULT_COLUMN,
    state,
    getRowId: row => row.id,
    manualSorting: true,
    enableMultiSort: false,
    // Headers request ascending first, then toggle; a sorted column never returns to unsorted.
    sortDescFirst: false,
    enableSortingRemoval: false,
    // Header sort requests go straight to the caller, which validates them and reloads ordered rows.
    onSortingChange: state?.onSortingChange,
    onColumnVisibilityChange: state?.onColumnVisibilityChange,
    // TanStack decides which columns can resize and resets widths; useTableResize owns drags and key steps.
    enableColumnResizing: Boolean(state),
    onColumnSizingChange: state?.onColumnSizingChange,
  });
  const headers = table.getHeaderGroups()[0].headers;
  const rows = table.getRowModel().rows;

  // Column widths
  const { widths: resolvedColumnWidths, totalWidth } = resolveColumnWidths(table.getVisibleLeafColumns(), viewportWidth);
  const resize = useTableResize({ table, viewportRef: wrapperRef, viewportWidth });

  // Messages
  const unavailable = Boolean(query.error && data.length === 0);
  const records = label.toLowerCase();
  const emptyMessage = filtered ? `No ${records} match these filters` : `No ${records} found`;
  const messages: MessageValue[] = [
    query.error && {
      message: unavailable ? `${label} unavailable` : query.error,
      details: unavailable ? query.error : undefined,
      action: { label: 'Retry', onClick: query.retry },
    },
    query.nextPageError && !query.loadingNextPage && {
      message: 'More rows unavailable',
      details: query.nextPageError,
      action: { label: 'Retry', onClick: query.retryNextPage },
    },
    query.refreshNotice && {
      severity: 'warning',
      message: 'This table’s data is out of order.',
      action: {
        label: 'Refresh',
        onClick: query.refreshNotice.onRefresh,
        disabled: query.refreshNotice.refreshing,
      },
    },
  ];

  return (
    <div className="table-container">
      <MessageOverlay messages={messages} />
      <TableToolbar
        actions={actions}
        columns={state ? table.getAllLeafColumns() : undefined}
        hasPreviousPage={query.hasPreviousPage}
        hasNextPage={query.hasNextPage}
        pagingDisabled={query.loading || updating}
        onPreviousPage={query.previousPage}
        onNextPage={query.nextPage}
      />
      <div
        ref={wrapperRef}
        className={`table-wrapper${resize.guide ? ' resizing' : ''}`}
      >
        <table
          className={`table${query.loading ? ' loading' : ''}`}
          aria-label={label}
          aria-busy={query.loading || updating || undefined}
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
            rows={rows}
            visibleColumnCount={headers.length}
            loading={query.loading}
            updating={updating}
            unavailable={unavailable}
            emptyMessage={emptyMessage}
            selectedKey={selectedKey}
            onRowSelect={onRowSelect}
            getRowTone={getRowTone}
          />
        </table>
        {resize.guide && <div className="table-resize-guide" aria-hidden="true" style={resize.guide} />}
        {updating && data.length > 0 && (
          <div className="table-refresh-status">
            <LoadingSpinner label="Updating rows…" />
          </div>
        )}
      </div>
    </div>
  );
}
