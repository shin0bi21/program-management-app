import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import MessageOverlay from '../MessageOverlay/MessageOverlay';
import TableBody from './components/TableBody/TableBody';
import TableCellOverlay from './components/TableCellOverlay/TableCellOverlay';
import TableHeader from './components/TableHeader/TableHeader';
import useTableCellOverlay from './hooks/useTableCellOverlay/useTableCellOverlay';
import useTableInfiniteScroll from './hooks/useTableInfiniteScroll/useTableInfiniteScroll';
import useTableModel from './hooks/useTableModel/useTableModel';
import useTableNavigation from './hooks/useTableNavigation/useTableNavigation';
import type { TableProps } from './Table.types';
import './Table.css';

const EMPTY_KEYS: never[] = [];
const EMPTY_WIDTHS: Record<string, number> = {};

/**
 * Displays a cursor list in columns with optional row selection, cell focus/overlays, sorting controls, and column resizing.
 * Displays load failures and keeps refresh warnings alongside the affected rows.
 * Sorting requests go to the caller; this component does not fetch or sort records.
 * @param props.label - Plural record name; "Hours" names the table, "Hours unavailable", and "No hours found".
 * @param props.columns - Flat columns with stable IDs and string headers; grouped columns are rejected.
 * @param props.query - Loaded rows and paging state from useInfiniteListQuery; row IDs identify rows.
 * @example Two task records and Name/Status columns produce two rows with each task's name and status.
 */
export default function Table<T extends { id: string }, TSortKey extends string = string>({
  label,
  columns,
  query,
  filtered = false,
  maxHeight,
  selectedKey,
  scrollToSelected = false,
  onRowSelect,
  sorting,
  sortableColumns = EMPTY_KEYS,
  onSortingChange,
  enableColumnResizing = false,
  columnWidths = EMPTY_WIDTHS,
  onColumnWidthsChange,
  hiddenColumnKeys = EMPTY_KEYS,
}: TableProps<T, TSortKey>) {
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

  const {
    headers,
    rows,
    isResizing,
    resizeGuide,
    startResize,
    resizeByStep,
    resolvedColumnWidths,
    totalWidth,
  } = useTableModel({
    wrapperRef,
    enableColumnResizing,
    viewportWidth,
    data,
    columns,
    hiddenColumnKeys,
    sorting,
    sortableColumns,
    onSortingChange,
    columnWidths,
    onColumnWidthsChange,
  });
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
  const sentinelRef = useTableInfiniteScroll({
    rootRef: wrapperRef,
    dataLength: data.length,
    hasNextPage: query.hasNextPage,
    loadingNextPage,
    refreshing,
    onLoadNextPage: query.loadNextPage,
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
          onResizeDrag={startResize}
          onResizeKeyDown={resizeByStep}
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
      {resizeGuide && <div className="table-resize-guide" aria-hidden="true" style={resizeGuide} />}
      {refreshing && data.length > 0 && (
        <div className="table-refresh-status" role="status" aria-label="Updating rows">
          <LoadingSpinner label="Updating rows…" />
        </div>
      )}
      <div ref={sentinelRef} className="table-scroll-sentinel" aria-hidden="true" />
      {loadingNextPage && <div className="table-next-page-status" role="status">Loading more…</div>}
    </div>
  );
}
