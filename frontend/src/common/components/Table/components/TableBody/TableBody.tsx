import { useEffect, useRef, type RefObject } from 'react';
import type { Row, RowData } from '@tanstack/react-table';
import LoadingSpinner from '../../../LoadingSpinner/LoadingSpinner';
import type { AppTableFeatures } from '../../table.utils';
import TableRow from '../TableRow/TableRow';
import useTableNavigation from './hooks/useTableNavigation/useTableNavigation';

interface TableBodyProps<T extends RowData> {
  data: T[];
  rows: Row<AppTableFeatures, T>[];
  visibleColumnCount: number;
  loading: boolean;
  refreshing: boolean;
  unavailable?: boolean;
  emptyMessage: string;
  selectedKey?: string | null;
  scrollToSelected: boolean;
  wrapperRef: RefObject<HTMLDivElement>;
  onRowSelect?: (item: T) => void;
}

/**
 * Displays rows, the loading indicator, or the empty state. Table displays load errors.
 * Refreshing retains the current content and makes the body inert until refreshing ends.
 * @param props.rows - Loaded model rows in display order for keyboard navigation.
 * @example Two records render two rows; loading replaces both with a spinner spanning the visible columns.
 */
export default function TableBody<T extends { id: string }>({
  data,
  rows,
  visibleColumnCount,
  loading,
  refreshing,
  unavailable,
  emptyMessage,
  selectedKey,
  scrollToSelected,
  wrapperRef,
  onRowSelect,
}: TableBodyProps<T>) {
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const { navigateRows, tabbableIndex } = useTableNavigation({
    data,
    selectedKey,
    scrollToSelected,
    onRowSelect,
    wrapperRef,
  });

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
            <LoadingSpinner label="Loading…" />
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
        selected={selectedKey === row.id}
        tabbable={index === tabbableIndex}
        rowIndex={index}
        onSelect={onRowSelect}
        onNavigate={navigateRows}
      />
    ));
  }

  return <tbody ref={bodyRef} aria-busy={loading || refreshing || undefined}>{content}</tbody>;
}
