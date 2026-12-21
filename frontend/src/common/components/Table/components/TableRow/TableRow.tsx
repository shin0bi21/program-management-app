import { flexRender, type Cell, type Row } from '@tanstack/react-table';
import { memo, type KeyboardEvent, type MouseEvent } from 'react';
import type { TableCellHandlers, TableNavigationKey } from '../../Table.types';

interface TableRowProps<T> {
  // Row data
  row: Row<T>;
  cells: Cell<T, unknown>[];
  rowIndex: number;

  // Selection & focus
  selected: boolean;
  tabbable: boolean;
  focusedColumnId: string | null;
  onSelect?: (item: T) => void;

  // Navigation & cell interactions
  onNavigate: (rowIndex: number, key: TableNavigationKey) => void;
  cellHandlers: TableCellHandlers<T>;
}

/**
 * Displays one record's visible cells and supports selecting, focusing cells, or navigating its row.
 * @param props.row - Table row containing the original record.
 * @param props.cells - Cells for columns that are currently visible.
 * @param props.focusedColumnId - Column ID with the subtle cell focus border in this row, if any.
 * @param props.rowIndex - Zero-based position in the displayed records, used by the navigation callback.
 * @param props.onNavigate - Handles focus and optional selection after a row or cell navigation key is pressed.
 * @param props.cellHandlers - Stable click, double-click, and Enter-activation handlers for cells.
 * @example Pressing Enter on the row selects its record or edits a focused editable cell; Enter on its Edit button does not.
 */
function TableRowComponent<T>({
  row,
  cells,
  rowIndex,
  selected,
  tabbable,
  focusedColumnId,
  onSelect,
  onNavigate,
  cellHandlers,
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
   * Handles row selection, cell editing activation on Enter, and arrow/Home/End navigation.
   * Keys from nested native controls and menu items are left untouched.
   * @example ArrowDown requests navigation from this rowIndex to the next row.
   */
  const handleKeyDown = (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (isInteractiveTarget(event.target as HTMLElement)) return;

    if (event.key === 'Enter' && focusedColumnId) {
      const cellEl = event.currentTarget.querySelector<HTMLTableCellElement>(
        `td[data-column-id="${escapeSelectorValue(focusedColumnId)}"]`,
      );
      if (cellEl && cellHandlers.onActivate(row, focusedColumnId, cellEl)) {
        event.preventDefault();
        return;
      }
    }

    if (onSelect && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      select();
      return;
    }

    if (
      event.key === 'ArrowUp'
      || event.key === 'ArrowDown'
      || event.key === 'ArrowLeft'
      || event.key === 'ArrowRight'
      || event.key === 'Home'
      || event.key === 'End'
    ) {
      event.preventDefault();
      onNavigate(rowIndex, event.key);
    }
  };

  return (
    <tr
      className={[
        selected ? 'selected' : '',
        onSelect ? 'selectable' : '',
      ].filter(Boolean).join(' ') || undefined}
      aria-selected={onSelect ? selected : undefined}
      data-table-row-index={rowIndex}
      tabIndex={tabbable ? 0 : -1}
      onClick={onSelect ? handleClick : undefined}
      onKeyDown={handleKeyDown}
    >
      {cells.map(cell => {
        const isFocused = focusedColumnId === cell.column.id;
        return (
          <td
            key={cell.id}
            data-column-id={cell.column.id}
            className={isFocused ? 'focused' : undefined}
            onClick={event => {
              if (!isInteractiveTarget(event.target as HTMLElement)) {
                cellHandlers.onClick(row, cell.column.id, event.currentTarget);
              }
            }}
            onDoubleClick={event => {
              if (!isInteractiveTarget(event.target as HTMLElement)) {
                cellHandlers.onDoubleClick(row, cell.column.id, event.currentTarget);
              }
            }}
          >
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </td>
        );
      })}
    </tr>
  );
}

const TableRow = memo(TableRowComponent, (prev, next) => (
  prev.row.original === next.row.original
  && prev.rowIndex === next.rowIndex
  && prev.selected === next.selected
  && prev.tabbable === next.tabbable
  && prev.focusedColumnId === next.focusedColumnId
  && prev.onSelect === next.onSelect
  && prev.onNavigate === next.onNavigate
  && prev.cellHandlers === next.cellHandlers
  && prev.cells.length === next.cells.length
  && prev.cells.every((cell, index) => (
    cell.column.id === next.cells[index].column.id
    && cell.column.columnDef === next.cells[index].column.columnDef
  ))
)) as typeof TableRowComponent;

export default TableRow;

/**
 * Detects whether an event target is inside a native button, link, form control, or menu item.
 * @param target - Originating element, which may be a child of the control itself.
 * @example A span inside a button is interactive; plain cell text is not.
 */
function isInteractiveTarget(target: HTMLElement) {
  return Boolean(target.closest('button, a, input, select, textarea, [role="menuitem"]'));
}

/**
 * Escapes an attribute value for CSS selector lookup when CSS.escape is available.
 * @example escapeSelectorValue('note')
 */
function escapeSelectorValue(value: string) {
  return typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
    ? CSS.escape(value)
    : value;
}
