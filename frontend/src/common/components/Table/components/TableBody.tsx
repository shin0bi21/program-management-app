import { useEffect, useRef } from 'react';
import type { Row } from '@tanstack/react-table';
import TableRow from './TableRow';
import type { TableNavigationKey } from '../Table.types';
import UnavailableState from '../../UnavailableState/UnavailableState';
import LoadingSpinner from '../../LoadingSpinner/LoadingSpinner';

interface TableBodyProps<T> {
  rows: Row<T>[];
  visibleColumnCount: number;
  loading: boolean;
  refreshing: boolean;
  unavailable?: {
    title: string;
    onRetry?: () => void;
  };
  emptyMessage: string;
  selectedKey?: string | null;
  tabbableIndex: number;
  onRowSelect?: (item: T) => void;
  onNavigate: (rowIndex: number, key: TableNavigationKey) => void;
}

/**
 * Displays every supplied row, or a loading, failure, or empty message in that order of precedence.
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
  tabbableIndex,
  onRowSelect,
  onNavigate,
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
    content = (
      <tr className="table-error-row">
        <td colSpan={visibleColumnCount} className="table-state-cell">
          <UnavailableState {...unavailable} />
        </td>
      </tr>
    );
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
        onNavigate={onNavigate}
      />
    ));
  }

  return <tbody ref={bodyRef} aria-busy={loading || refreshing || undefined}>{content}</tbody>;
}
