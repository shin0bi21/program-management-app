import type { ReactNode } from 'react';
import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';
import type { CellContext, ColumnDef, RowData } from '@tanstack/react-table';
import type { TABLE_FEATURES } from '../common/components/Table/table.utils';
import type { CursorPage } from '../../../backend/src/common/contracts/validation/queryParams';
import type useTablePreferences from '../common/features/Preferences/device/table/useTablePreferences';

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

/**
 * Loads a table's rows into the cache as one complete page, as if the table had already fetched them.
 * @param queryKey - Table query key read by the actions under test.
 * @example seedTableRows(client, ['tasks', 'table'], [task])
 */
export function seedTableRows<Row>(client: QueryClient, queryKey: QueryKey, rows: Row[]) {
  client.setQueryData<InfiniteData<CursorPage<Row>>>(queryKey, {
    pages: [{ rows, nextCursor: null }],
    pageParams: [null],
  });
}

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
 * Reads the rows a table would show and whether they are due to reload.
 * @param queryKey - Table query key previously loaded with seedTableRows.
 * @example readTable(client, ['tasks', 'table']) // { rows: [savedTask], reloading: false }
 */
export function readTable(client: QueryClient, queryKey: QueryKey) {
  return {
    rows: client.getQueryData<InfiniteData<CursorPage<unknown>>>(queryKey)?.pages.flatMap(page => page.rows),
    reloading: client.getQueryState(queryKey)?.isInvalidated,
  };
}
