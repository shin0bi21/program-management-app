import { useEffect, useRef } from 'react';
import type { Row } from '@tanstack/react-table';
import LoadingSpinner from '../../../LoadingSpinner/LoadingSpinner';
import type { TableCellHandlers, TableCellPosition, TableNavigationKey } from '../../Table.types';
import TableRow from '../TableRow/TableRow';

interface TableBodyProps<T> {
  // Rows & loading state
  rows: Row<T>[];
  visibleColumnCount: number;
  loading: boolean;
  refreshing: boolean;
  unavailable?: boolean;
  emptyMessage: string;

  // Selection & focus
  selectedKey?: string | null;
  focusedCell: TableCellPosition | null;
  tabbableIndex: number;
  onRowSelect?: (item: T) => void;

  // Navigation & cell interactions
  onNavigate: (rowIndex: number, key: TableNavigationKey) => void;
  cellHandlers: TableCellHandlers<T>;
}

/**
 * Displays rows, the loading indicator, or the empty state. Table displays load errors.
 * Refreshing retains the current content and makes the body inert until refreshing ends.
 * @param props.rows - Loaded model rows in display order for keyboard navigation.
 * @example Two records render two rows; loading replaces both with a spinner spanning the visible columns.
 */
export default function TableBody<T>({
  rows,
  visibleColumnCount,
  loading,
  refreshing,
  unavailable,
  emptyMessage,
  selectedKey,
  focusedCell,
  tabbableIndex,
  onRowSelect,
  onNavigate,
  cellHandlers,
}: TableBodyProps<T>) {
  const bodyRef = useRef<HTMLTableSectionElement>(null);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    if (refreshing) body.setAttribute('inert', '');
    else body.removeAttribute('inert');
  }, [refreshing]);

  let content;
  if (loading) {
    content = (
      <tr className="table-loading-row">
        <td colSpan={visibleColumnCount} className="table-state-cell">
          <div className="table-loading-status" role="status" aria-label="Loading rows">
            <LoadingSpinner label="Loading rows…" />
          </div>
        </td>
      </tr>
    );
  } else if (unavailable) {
    content = null;
  } else if (rows.length === 0) {
    content = (
      <tr className="table-empty-row">
        <td colSpan={visibleColumnCount} className="table-empty-cell">{emptyMessage}</td>
      </tr>
    );
  } else {
    content = rows.map((row, index) => (
      <TableRow
        key={row.id}
        row={row}
        cells={row.getVisibleCells()}
        rowIndex={index}
        selected={selectedKey === row.id}
        focusedColumnId={focusedCell?.rowId === row.id ? focusedCell.columnId : null}
        tabbable={index === tabbableIndex}
        onSelect={onRowSelect}
        onNavigate={onNavigate}
        cellHandlers={cellHandlers}
      />
    ));
  }

  return <tbody ref={bodyRef} aria-busy={loading || refreshing || undefined}>{content}</tbody>;
}
