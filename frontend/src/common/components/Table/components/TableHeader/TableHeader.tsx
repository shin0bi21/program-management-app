import { flexRender, type RowData } from '@tanstack/react-table';
import type { KeyboardEvent } from 'react';
import { getTableColumnHeader, type TableHeaderItem } from '../../Table.types';
import type { ResizeEvent } from '../../hooks/useTableResize/useTableResize';

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const;

interface TableHeaderProps<T extends RowData> {
  headers: TableHeaderItem<T>[];
  onResizeDrag: (header: TableHeaderItem<T>, event: ResizeEvent) => void;
  onResizeKeyDown: (header: TableHeaderItem<T>, event: KeyboardEvent<HTMLButtonElement>) => void;
}

interface TableHeaderCellProps<T extends RowData> extends Omit<TableHeaderProps<T>, 'headers'> {
  header: TableHeaderItem<T>;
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
          aria-label={`Resize ${getTableColumnHeader(column)} column`}
          onMouseDown={event => onResizeDrag(header, event)}
          onTouchStart={event => onResizeDrag(header, event)}
          onDoubleClick={() => header.column.resetSize()}
          onKeyDown={event => onResizeKeyDown(header, event)}
        />
      )}
    </th>
  );
}
