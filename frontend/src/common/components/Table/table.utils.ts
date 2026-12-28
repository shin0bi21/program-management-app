import {
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  rowSortingFeature,
  tableFeatures,
  type Column,
  type ColumnDef,
  type RowData,
} from '@tanstack/react-table';

/** TanStack features Table uses; a feature left out has no API and stays out of the bundle. */
export const TABLE_FEATURES = tableFeatures({
  columnSizingFeature,
  columnResizingFeature,
  columnVisibilityFeature,
  rowSortingFeature,
});

export const MIN_COLUMN_WIDTH = 100;
export const MAX_COLUMN_WIDTH = 500;
export const RESIZE_KEYBOARD_STEP = 10;

/** Size limits TanStack applies to every column that does not set its own. */
export const DEFAULT_COLUMN = {
  minSize: MIN_COLUMN_WIDTH,
  maxSize: MAX_COLUMN_WIDTH,
} satisfies Partial<ColumnDef<typeof TABLE_FEATURES, RowData>>;

/** Settings every row-actions column shares: untitled, always visible, and fixed at the menu button's width. */
export const ACTIONS_COLUMN = {
  id: 'actions',
  header: '',
  size: 40,
  minSize: 40,
  maxSize: 40,
  enableResizing: false,
  enableHiding: false,
} as const;

/**
 * Distributes spare viewport width across visible resizable columns within their maxSize limits
 * so fixed action columns do not stretch under table-layout: fixed.
 * @param visibleColumns - Visible leaf columns from TanStack Table.
 * @example resolveColumnWidths(table.getVisibleLeafColumns(), 640)
 */
export function resolveColumnWidths<T extends RowData>(
  visibleColumns: Column<typeof TABLE_FEATURES, T, unknown>[],
  viewportWidth: number,
): { widths: Record<string, number>; totalWidth: number } {
  const widths = Object.fromEntries(visibleColumns.map(column => [column.id, column.getSize()]));

  let spare = viewportWidth - visibleColumns.reduce((sum, column) => sum + widths[column.id], 0);
  let growing = visibleColumns.filter(column => column.columnDef.enableResizing !== false);
  while (spare > 0.5 && growing.length > 0) {
    const weight = growing.reduce((sum, column) => sum + widths[column.id], 0);
    let distributed = 0;
    for (const column of growing) {
      const { maxSize = MAX_COLUMN_WIDTH } = column.columnDef;
      const extra = Math.min(maxSize - widths[column.id], spare * widths[column.id] / weight);
      widths[column.id] += extra;
      distributed += extra;
    }
    spare -= distributed;
    growing = growing.filter(column => widths[column.id] < (column.columnDef.maxSize ?? MAX_COLUMN_WIDTH));
  }

  const totalWidth = visibleColumns.reduce((sum, column) => sum + widths[column.id], 0);
  return { widths, totalWidth };
}
