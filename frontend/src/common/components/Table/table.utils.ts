import {
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  rowSortingFeature,
  tableFeatures,
  type ColumnDef,
  type RowData,
} from '@tanstack/react-table';
import type {
  AppTableFeatures,
  TableColumnDef,
  TableColumnInstance,
} from './Table.types';

/** Shared TanStack Table features supported by Table. */
export const TABLE_FEATURES = tableFeatures({
  columnSizingFeature,
  columnResizingFeature,
  columnVisibilityFeature,
  rowSortingFeature,
});

export const MIN_COLUMN_WIDTH = 100;
export const MAX_COLUMN_WIDTH = 500;
export const DEFAULT_COLUMN_WIDTH = 150;
export const RESIZE_KEYBOARD_STEP = 10;
export const INFINITE_SCROLL_ROOT_MARGIN = '300px 0px';

const FIXED_COLUMN_WIDTH = 40;

/**
 * Returns literal header text for column controls; empty text is allowed.
 * Throws if a runtime column header is not a string.
 * @example getTableColumnHeader(column) // 'Name'
 */
export function getTableColumnHeader<T extends RowData>(column: TableColumnInstance<T>) {
  if (typeof column.columnDef.header === 'string') return column.columnDef.header;
  throw new Error(`Table column ${column.id} must define a string header`);
}

export function clampColumnWidth(width: number, min = MIN_COLUMN_WIDTH, max = MAX_COLUMN_WIDTH) {
  return Math.min(MAX_COLUMN_WIDTH, max, Math.max(MIN_COLUMN_WIDTH, min, width));
}

function getColumnMaxWidth<T extends RowData>(column: TableColumnInstance<T>) {
  return Math.min(MAX_COLUMN_WIDTH, column.columnDef.maxSize ?? MAX_COLUMN_WIDTH);
}

/**
 * Resolves the stable ID of a flat column; rejects grouped or unidentified columns.
 */
function resolveColumnId<T extends RowData>(column: ColumnDef<AppTableFeatures, T, unknown>) {
  if ('columns' in column && column.columns !== undefined) {
    throw new Error('Table columns must be flat; grouped columns are not supported');
  }
  if (column.id) return column.id;
  if ('accessorKey' in column && column.accessorKey) return String(column.accessorKey);
  throw new Error('Table columns must define a stable id or accessorKey');
}

/**
 * Applies app-specific sorting and fixed-column rules to flat Table column definitions.
 * Shared width defaults come from TanStack's defaultColumn option.
 * @example normalizeTableColumns(columns, ['name'])
 */
export function normalizeTableColumns<T extends RowData>(
  columns: TableColumnDef<T, unknown>[],
  sortableColumns: readonly string[],
): ColumnDef<AppTableFeatures, T>[] {
  return columns.map(column => {
    const id = resolveColumnId(column);
    const fixedWidth = column.enableResizing === false;

    if (fixedWidth) {
      const size = column.size ?? FIXED_COLUMN_WIDTH;
      return {
        ...column,
        id,
        enableSorting: sortableColumns.includes(id),
        enableResizing: false,
        size,
        minSize: size,
        maxSize: size,
      };
    }

    return {
      ...column,
      id,
      enableSorting: sortableColumns.includes(id),
      enableResizing: true,
    };
  });
}

/**
 * Distributes spare viewport width across visible resizable columns within their maxSize limits
 * so fixed action columns do not stretch under table-layout: fixed.
 * @example resolveColumnWidths(table.getAllLeafColumns(), 640)
 */
export function resolveColumnWidths<T extends RowData>(
  leafColumns: TableColumnInstance<T>[],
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
      const limit = getColumnMaxWidth(column);
      const capacity = Math.max(0, limit - widths[column.id]);
      const extra = Math.min(capacity, spare * widths[column.id] / weight);
      widths[column.id] += extra;
      distributed += extra;
    }
    spare -= distributed;
    growing = growing.filter(column => widths[column.id] < getColumnMaxWidth(column));
  }

  const totalWidth = visible.reduce((sum, column) => sum + widths[column.id], 0);
  return { widths, totalWidth };
}
