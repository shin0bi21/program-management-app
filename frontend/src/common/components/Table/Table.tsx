import {
  functionalUpdate,
  getCoreRowModel,
  useReactTable,
  type ColumnSizingState,
  type SortingState,
  type Updater,
  type VisibilityState,
} from '@tanstack/react-table';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import MessageOverlay from '../MessageOverlay/MessageOverlay';
import TableBody from './components/TableBody/TableBody';
import TableCellOverlay from './components/TableCellOverlay/TableCellOverlay';
import TableHeader from './components/TableHeader/TableHeader';
import TableInfiniteScroll from './components/TableInfiniteScroll/TableInfiniteScroll';
import useTableCellOverlay from './hooks/useTableCellOverlay/useTableCellOverlay';
import useTableNavigation from './hooks/useTableNavigation/useTableNavigation';
import useTableResize from './hooks/useTableResize/useTableResize';
import {
  getEffectiveColumnVisibility,
  getMinimumResizeWidth,
  normalizeTableColumns,
  resolveColumnWidths,
} from './table.utils';
import type { TableProps } from './Table.types';
import './Table.css';

const EMPTY_SORT_KEYS: readonly string[] = [];
const EMPTY_SORTING: SortingState = [];
const EMPTY_SIZING: ColumnSizingState = {};
const EMPTY_VISIBILITY: VisibilityState = {};

/**
 * Displays a cursor list using TanStack Table directly for sorting, visibility, and column sizing,
 * with optional row selection, cell focus/overlays, and infinite scrolling.
 * Displays load failures and keeps refresh warnings alongside the affected rows.
 * Sorting requests go to the caller; this component does not fetch or sort records.
 * @param props.label - Plural record name; "Hours" names the table, "Hours unavailable", and "No hours found".
 * @param props.columns - Flat columns with stable IDs and string headers; grouped columns are rejected.
 * @param props.query - Loaded rows and paging state from useInfiniteListQuery; row IDs identify rows.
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
  sorting = EMPTY_SORTING,
  sortableColumns = EMPTY_SORT_KEYS,
  onSortingChange,
  enableColumnResizing = false,
  columnSizing = EMPTY_SIZING,
  onColumnSizingChange,
  columnVisibility = EMPTY_VISIBILITY,
}: TableProps<T>) {
  const { rows: data, loading, refreshing, loadingNextPage, nextPageError, refreshNotice } = query;
  const unavailable = Boolean(query.error && data.length === 0);
  const records = label.toLowerCase();
  const emptyMessage = filtered ? `No ${records} match these filters` : `No ${records} found`;
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [messageArea, setMessageArea] = useState<HTMLElement | null>(null);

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
    () => normalizeTableColumns(columns, sortableColumns),
    [columns, sortableColumns],
  );
  const effectiveVisibility = useMemo(
    () => getEffectiveColumnVisibility(columns, columnVisibility),
    [columns, columnVisibility],
  );
  const getMinWidth = useCallback(
    (columnId: string, widths: ColumnSizingState) => getMinimumResizeWidth(
      columns,
      columnVisibility,
      viewportWidth,
      columnId,
      widths,
    ),
    [columns, columnVisibility, viewportWidth],
  );

  const canResize = enableColumnResizing && Boolean(onColumnSizingChange);
  const resize = useTableResize({
    viewportRef: wrapperRef,
    widths: columnSizing,
    onCommit: onColumnSizingChange,
    getMinimumWidth: getMinWidth,
    enabled: canResize,
  });

  // A drag release commits its previewed width; otherwise TanStack is resetting a column's size.
  const handleColumnSizingChange = useCallback((updater: Updater<ColumnSizingState>) => {
    if (!canResize || resize.commitResize()) return;
    onColumnSizingChange?.(functionalUpdate(updater, columnSizing));
  }, [canResize, columnSizing, onColumnSizingChange, resize]);

  // Report a header's sort request; the caller updates sorting and reloads ordered rows.
  const handleSortingChange = useCallback((updater: Updater<SortingState>) => {
    const next = functionalUpdate(updater, sorting);
    const [first] = next;
    if (first && sortableColumns.includes(first.id)) {
      onSortingChange?.([{ id: first.id, desc: first.desc }]);
    }
  }, [onSortingChange, sortableColumns, sorting]);

  const table = useReactTable({
    data,
    columns: tanstackColumns,
    state: {
      sorting,
      columnSizing,
      columnVisibility: effectiveVisibility,
      columnSizingInfo: resize.info,
    },
    manualSorting: true,
    autoResetPageIndex: false,
    enableMultiSort: false,
    // Headers request ascending first, then toggle; a sorted column never returns to unsorted.
    sortDescFirst: false,
    enableSortingRemoval: false,
    onSortingChange: handleSortingChange,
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

  const visibleColumnIds = useMemo(
    () => headers.map(header => header.column.id),
    [headers],
  );
  const { navigateRows, tabbableIndex, focusedCell, setFocusedCell } = useTableNavigation({
    data,
    visibleColumnIds,
    selectedKey,
    scrollToSelected,
    onRowSelect,
    wrapperRef,
  });
  const { cellHandlers, overlay } = useTableCellOverlay({
    data,
    columns,
    visibleColumnIds,
    refreshing,
    setFocusedCell,
    onNavigate: navigateRows,
  });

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
    <div
      ref={wrapperRef}
      className={`table-wrapper${isResizing ? ' resizing' : ''}`}
      style={{ maxHeight }}
    >
      {messageArea ? createPortal(messages, messageArea) : messages}
      <table
        className={`table${loading ? ' loading' : ''}`}
        aria-label={label}
        aria-busy={loading || refreshing || undefined}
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
          loading={loading}
          refreshing={refreshing}
          unavailable={unavailable}
          emptyMessage={emptyMessage}
          selectedKey={selectedKey}
          focusedCell={focusedCell}
          tabbableIndex={tabbableIndex}
          onRowSelect={onRowSelect}
          onNavigate={navigateRows}
          cellHandlers={cellHandlers}
        />
      </table>
      {overlay && (
        <TableCellOverlay
          anchorEl={overlay.anchorEl}
          mode={overlay.mode}
          placement={overlay.placement}
          ariaLabel={overlay.ariaLabel}
          saving={overlay.saving}
          error={overlay.error}
          onClose={overlay.onClose}
          onSwitchToEditMode={overlay.onSwitchToEditMode}
          onNavigate={overlay.onNavigate}
        >
          {overlay.content}
        </TableCellOverlay>
      )}
      {resize.guide && <div className="table-resize-guide" aria-hidden="true" style={resize.guide} />}
      {refreshing && data.length > 0 && (
        <div className="table-refresh-status" role="status" aria-label="Updating rows">
          <LoadingSpinner label="Updating rows…" />
        </div>
      )}
      <TableInfiniteScroll
        rootRef={wrapperRef}
        dataLength={data.length}
        hasNextPage={query.hasNextPage}
        loadingNextPage={loadingNextPage}
        refreshing={refreshing}
        onLoadNextPage={query.loadNextPage}
      />
    </div>
  );
}
