import { flexRender, type Header, type RowData } from '@tanstack/react-table';
import type { KeyboardEvent, PointerEvent } from 'react';
import type { TABLE_FEATURES } from '../../table.utils';

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const;

interface TableHeaderProps<T extends RowData> {
  headers: Header<typeof TABLE_FEATURES, T, unknown>[];
  onResizeDrag: (header: Header<typeof TABLE_FEATURES, T, unknown>, event: PointerEvent<HTMLButtonElement>) => void;
  onResizeKeyDown: (header: Header<typeof TABLE_FEATURES, T, unknown>, event: KeyboardEvent<HTMLButtonElement>) => void;
}

interface TableHeaderCellProps<T extends RowData> extends Omit<TableHeaderProps<T>, 'headers'> {
  header: Header<typeof TABLE_FEATURES, T, unknown>;
}

/**
 * Displays titles and controls for visible, flat table columns in the supplied order.
 * Sort buttons use the table's sorting handler; resize handles forward drags and key presses.
 * @example Hiding Notes removes its header along with its matching body cells.
 */
export default function TableHeader<T extends RowData>({
  headers,
  onResizeDrag,
  onResizeKeyDown,
}: TableHeaderProps<T>) {
  return (
    <thead>
      <tr>
        {headers.map(header => (
          <TableHeaderCell
            key={header.id}
            header={header}
            onResizeDrag={onResizeDrag}
            onResizeKeyDown={onResizeKeyDown}
          />
        ))}
      </tr>
    </thead>
  );
}

/**
 * Displays one column's title and its available sort and resize controls.
 * Resize drags and key presses go to the caller; double-clicking restores the column's default size.
 * @example A fixed Actions column has neither a resize handle nor server sort control.
 */
function TableHeaderCell<T extends RowData>({
  header,
  onResizeDrag,
  onResizeKeyDown,
}: TableHeaderCellProps<T>) {
  const column = header.column.columnDef;
  const sortDirection = header.column.getIsSorted();
  const headerLabel = flexRender(header.column.columnDef.header, header.getContext());

  return (
    <th
      data-column-id={header.column.id}
      aria-sort={sortDirection ? ARIA_SORT[sortDirection] : undefined}
    >
      {header.column.getCanSort() ? (
        <button type="button" className="table-sort-trigger" onClick={header.column.getToggleSortingHandler()}>
          {headerLabel}
          <span aria-hidden="true" className="table-sort-indicator" data-direction={sortDirection || 'none'} />
        </button>
      ) : headerLabel}
      {header.column.getCanResize() && (
        <button
          type="button"
          className="table-resize-handle"
          aria-label={`Resize ${typeof column.header === 'string' ? column.header : header.column.id} column`}
          onPointerDown={event => onResizeDrag(header, event)}
          onDoubleClick={() => header.column.resetSize()}
          onKeyDown={event => onResizeKeyDown(header, event)}
        />
      )}
    </th>
  );
}
