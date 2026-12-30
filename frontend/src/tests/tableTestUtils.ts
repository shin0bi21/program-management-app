import type { ReactNode } from 'react';
import type { CellContext, ColumnDef, RowData } from '@tanstack/react-table';
import type { TABLE_FEATURES } from '../common/components/Table/table.utils';
import type useTablePreferences from '../common/features/Preferences/device/table/useTablePreferences';

/**
 * Evaluates one table column's cell renderer or `accessorFn` for a row fixture.
 * Throws when the column defines neither a function cell renderer nor an `accessorFn`.
 *
 * @param column - Column definition returned by a domain table hook.
 * @param row - Row record supplied as `row.original` or passed to `accessorFn`.
 * @returns Rendered cell output or accessed value.
 * @example renderTableCell(actionsColumn, task) // renders the row's action cell
 */
export function renderTableCell<T extends RowData>(column: ColumnDef<typeof TABLE_FEATURES, T, unknown>, row: T): ReactNode {
  if (typeof column.cell === 'function') {
    return column.cell({ row: { original: row } } as CellContext<typeof TABLE_FEATURES, T, unknown>);
  }
  if ('accessorFn' in column && typeof column.accessorFn === 'function') {
    return column.accessorFn(row, 0) as ReactNode;
  }
  throw new Error(`Column ${column.id} has no value accessor or cell renderer`);
}

/**
 * Builds table preferences sorted by one column, with every column visible at its default width.
 * @param key - Sorted column.
 * @param desc - Whether the column sorts in descending order.
 * @example makeTablePreferences('title', true) // sorted by title, Z to A
 */
export function makeTablePreferences<SortKey extends string>(
  key: SortKey,
  desc: boolean,
): ReturnType<typeof useTablePreferences<SortKey>> {
  return {
    sortKeys: [key],
    sorting: [{ id: key, desc }],
    onSortingChange: () => undefined,
    columnSizing: {},
    onColumnSizingChange: () => undefined,
    columnVisibility: {},
    onColumnVisibilityChange: () => undefined,
  };
}
