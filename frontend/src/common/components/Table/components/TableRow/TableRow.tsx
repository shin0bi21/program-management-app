import { flexRender, type Cell, type Row, type RowData } from '@tanstack/react-table';
import { memo, type KeyboardEvent, type MouseEvent } from 'react';
import type { TABLE_FEATURES } from '../../table.utils';

interface TableRowProps<T extends RowData> {
  row: Row<typeof TABLE_FEATURES, T>;
  cells: Cell<typeof TABLE_FEATURES, T, unknown>[];
  selected: boolean;
  tone?: 'danger';
  tabbable: boolean;
  onSelect?: (item: T) => void;
  onNavigate: (rowIndex: number, event: KeyboardEvent<HTMLTableRowElement>) => void;
}

/**
 * Displays one record's visible cells and supports selecting or navigating its row.
 * @param props.row - Table row containing the original record and its zero-based position.
 * @param props.cells - Cells for columns that are currently visible.
 * @param props.tone - Colors the row's background; 'danger' is red.
 * @param props.onNavigate - Receives this row's index and every key press that does not select the row.
 * @example Pressing Enter on the row selects its record; Enter on its Edit button does not.
 */
function TableRowComponent<T extends RowData>({
  row,
  cells,
  selected,
  tone,
  tabbable,
  onSelect,
  onNavigate,
}: TableRowProps<T>) {
  const item = row.original;

  /**
   * Reports the original typed record when application selection is enabled.
   * @example Selecting row task-1 passes that Task object to onSelect.
   */
  const select = () => onSelect?.(item);

  /**
   * Selects row clicks outside nested native controls and menu items.
   * @example Clicking a cell label selects; clicking an input leaves selection unchanged.
   */
  const handleClick = (event: MouseEvent<HTMLTableRowElement>) => {
    if (!isInteractiveTarget(event.target as HTMLElement)) select();
  };

  /**
   * Selects on Enter or Space and passes other keys to the navigation callback.
   * Keys from nested native controls and menu items are left untouched.
   * @example ArrowDown reports this row's index so the table can move to the next row.
   */
  const handleKeyDown = (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (isInteractiveTarget(event.target as HTMLElement)) return;

    if (onSelect && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      select();
      return;
    }

    onNavigate(row.index, event);
  };

  return (
    <tr
      className={[
        selected ? 'selected' : '',
        onSelect ? 'selectable' : '',
        tone ?? '',
      ].filter(Boolean).join(' ') || undefined}
      aria-selected={onSelect ? selected : undefined}
      tabIndex={tabbable ? 0 : -1}
      onClick={onSelect ? handleClick : undefined}
      onKeyDown={handleKeyDown}
    >
      {cells.map(cell => (
        <td
          key={cell.id}
          data-column-id={cell.column.id}
        >
          {flexRender(cell.column.columnDef.cell, cell.getContext())}
        </td>
      ))}
    </tr>
  );
}

const TableRow = memo(TableRowComponent) as typeof TableRowComponent;

export default TableRow;

/**
 * Detects whether an event target is inside a native button, link, form control, or menu item.
 * @param target - Originating element, which may be a child of the control itself.
 * @example A span inside a button is interactive; plain cell text is not.
 */
function isInteractiveTarget(target: HTMLElement) {
  return Boolean(target.closest('button, a, input, select, textarea, [role="menuitem"]'));
}
