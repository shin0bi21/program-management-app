import { useCallback, useEffect, useRef, type KeyboardEvent } from 'react';
import type { Row, RowData } from '@tanstack/react-table';
import LoadingSpinner from '../../../LoadingSpinner/LoadingSpinner';
import type { TABLE_FEATURES } from '../../table.utils';
import TableRow from '../TableRow/TableRow';

interface TableBodyProps<T extends RowData> {
  rows: Row<typeof TABLE_FEATURES, T>[];
  visibleColumnCount: number;
  loading: boolean;
  updating: boolean;
  unavailable: boolean;
  emptyMessage: string;
  selectedKey?: string | null;
  onRowSelect?: (item: T) => void;
  getRowTone?: (item: T) => 'danger' | undefined;
}

/**
 * Displays rows, the loading indicator, or the empty state, and moves selection and focus between rows.
 * Table displays load errors. Updating retains the current rows and makes the body inert until it ends.
 * @param props.rows - Loaded model rows in display order.
 * @example Two records render two rows; loading replaces both with a spinner spanning the visible columns.
 */
export default function TableBody<T extends RowData>({
  rows,
  visibleColumnCount,
  loading,
  updating,
  unavailable,
  emptyMessage,
  selectedKey,
  onRowSelect,
  getRowTone,
}: TableBodyProps<T>) {
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const tabbableIndex = Math.max(0, rows.findIndex(row => row.id === selectedKey));

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    if (updating) body.setAttribute('inert', '');
    else body.removeAttribute('inert');
  }, [updating]);

  /**
   * Selects and focuses the row an arrow, Home, or End key leads to, stopping at the first and last rows.
   * Memoized so selecting a row does not rerender the unchanged rows.
   * @example ArrowDown on the first row selects and focuses the second row.
   */
  const navigateRows = useCallback((currentIndex: number, event: KeyboardEvent<HTMLTableRowElement>) => {
    const lastIndex = rows.length - 1;
    let nextIndex: number;
    if (event.key === 'ArrowUp') nextIndex = Math.max(0, currentIndex - 1);
    else if (event.key === 'ArrowDown') nextIndex = Math.min(lastIndex, currentIndex + 1);
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = lastIndex;
    else return;

    event.preventDefault();
    onRowSelect?.(rows[nextIndex].original);
    bodyRef.current?.rows[nextIndex]?.focus();
  }, [onRowSelect, rows]);

  let content;
  if (loading) {
    content = (
      <tr className="table-loading-row">
        <td colSpan={visibleColumnCount} className="table-state-cell">
          <LoadingSpinner label="Loading rows…" />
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
    content = rows.map(row => (
      <TableRow
        key={row.id}
        row={row}
        cells={row.getVisibleCells()}
        selected={selectedKey === row.id}
        tone={getRowTone?.(row.original)}
        tabbable={row.index === tabbableIndex}
        onSelect={onRowSelect}
        onNavigate={navigateRows}
      />
    ));
  }

  return <tbody ref={bodyRef}>{content}</tbody>;
}
