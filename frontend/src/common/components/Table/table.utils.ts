import {
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  rowSortingFeature,
  tableFeatures,
  type Column,
  type ColumnDef,
  type ColumnVisibilityState,
  type RowData,
} from '@tanstack/react-table';
import type { TableColumnDef } from './Table';

/** TanStack features Table uses; anything not listed here has no API or bundle cost. */
export const TABLE_FEATURES = tableFeatures({
  columnSizingFeature,
  columnResizingFeature,
  columnVisibilityFeature,
  rowSortingFeature,
});
export type AppTableFeatures = typeof TABLE_FEATURES;

export const MIN_COLUMN_WIDTH = 100;
export const MAX_COLUMN_WIDTH = 500;
export const DEFAULT_COLUMN_WIDTH = 150;
export const FIXED_COLUMN_WIDTH = 40;
export const RESIZE_KEYBOARD_STEP = 10;

/** Size limits TanStack applies to every column that does not set its own. */
export const DEFAULT_COLUMN = {
  size: DEFAULT_COLUMN_WIDTH,
  minSize: MIN_COLUMN_WIDTH,
  maxSize: MAX_COLUMN_WIDTH,
} satisfies Partial<ColumnDef<AppTableFeatures, RowData>>;

export function clampColumnWidth(width: number, min = MIN_COLUMN_WIDTH, max = MAX_COLUMN_WIDTH) {
  return Math.min(MAX_COLUMN_WIDTH, max, Math.max(MIN_COLUMN_WIDTH, min, width));
}

/**
 * Resolves the stable ID of a flat column; rejects grouped or unidentified columns.
 * @returns The nonempty explicit ID, otherwise the accessor key without rewriting dotted paths.
 * @example getTableColumnId({ id: 'name', header: 'Name' }) returns 'name'.
 */
export function getTableColumnId<T extends RowData>(column: ColumnDef<AppTableFeatures, T, unknown>) {
  if ('columns' in column && column.columns !== undefined) {
    throw new Error('Table columns must be flat; grouped columns are not supported');
  }
  if (column.id) return column.id;
  if ('accessorKey' in column && column.accessorKey) return String(column.accessorKey);
  throw new Error('Table columns must define a stable id or accessorKey');
}

/**
 * Adds what TanStack cannot infer from a column: its stable ID, whether the server sorts by it, and a locked width
 * when it cannot resize. Other size limits come from DEFAULT_COLUMN.
 * @example normalizeTableColumns(columns, ['name'])
 */
export function normalizeTableColumns<T extends RowData>(
  columns: TableColumnDef<T, unknown>[],
  sortKeys: readonly string[],
): ColumnDef<AppTableFeatures, T>[] {
  return columns.map(column => {
    const id = getTableColumnId(column);
    const normalized = { ...column, id, enableSorting: sortKeys.includes(id) };
    if (column.enableResizing !== false) return normalized;

    const size = column.size ?? FIXED_COLUMN_WIDTH;
    return { ...normalized, size, minSize: size, maxSize: size };
  });
}

/**
 * Computes the effective TanStack visibility map while keeping non-hideable columns visible.
 * @example getEffectiveColumnVisibility(columns, { status: false, actions: false }) // { name: true, status: false, actions: true }
 */
export function getEffectiveColumnVisibility<T extends RowData>(
  columns: TableColumnDef<T, unknown>[],
  columnVisibility: ColumnVisibilityState,
): ColumnVisibilityState {
  return Object.fromEntries(columns.map(column => {
    const id = getTableColumnId(column);
    const visible = column.enableHiding !== false ? columnVisibility[id] !== false : true;
    return [id, visible];
  }));
}

/**
 * Distributes spare viewport width across visible resizable columns within their maxSize limits
 * so fixed action columns do not stretch under table-layout: fixed.
 * @example resolveColumnWidths(table.getAllLeafColumns(), 640)
 */
export function resolveColumnWidths<T extends RowData>(
  leafColumns: Column<AppTableFeatures, T, unknown>[],
  viewportWidth: number,
): { widths: Record<string, number>; totalWidth: number } {
  const widths = Object.fromEntries(leafColumns.map(column => [column.id, column.getSize()]));
  const visible = leafColumns.filter(column => column.getIsVisible());
  const resizable = visible.filter(column => column.columnDef.enableResizing !== false);

  let spare = viewportWidth - visible.reduce((sum, column) => sum + widths[column.id], 0);
  let growing = resizable;
  while (spare > 0.5 && growing.length > 0) {
    const weight = growing.reduce((sum, column) => sum + widths[column.id], 0);
    let distributed = 0;
    for (const column of growing) {
      const limit = Math.min(MAX_COLUMN_WIDTH, column.columnDef.maxSize ?? MAX_COLUMN_WIDTH);
      const capacity = Math.max(0, limit - widths[column.id]);
      const extra = Math.min(capacity, spare * widths[column.id] / weight);
      widths[column.id] += extra;
      distributed += extra;
    }
    spare -= distributed;
    growing = growing.filter(column => (
      widths[column.id] < Math.min(MAX_COLUMN_WIDTH, column.columnDef.maxSize ?? MAX_COLUMN_WIDTH)
    ));
  }

  const totalWidth = visible.reduce((sum, column) => sum + widths[column.id], 0);
  return { widths, totalWidth };
}
