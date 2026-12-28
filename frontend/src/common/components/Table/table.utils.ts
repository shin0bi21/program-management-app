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
export type AppTableFeatures = typeof TABLE_FEATURES;

export const MIN_COLUMN_WIDTH = 100;
export const MAX_COLUMN_WIDTH = 500;
export const DEFAULT_COLUMN_WIDTH = 150;
export const RESIZE_KEYBOARD_STEP = 10;

/** Size limits TanStack applies to every column that does not set its own. */
export const DEFAULT_COLUMN = {
  size: DEFAULT_COLUMN_WIDTH,
  minSize: MIN_COLUMN_WIDTH,
  maxSize: MAX_COLUMN_WIDTH,
} satisfies Partial<ColumnDef<AppTableFeatures, RowData>>;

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

export function clampColumnWidth(width: number, min = MIN_COLUMN_WIDTH, max = MAX_COLUMN_WIDTH) {
  return Math.min(MAX_COLUMN_WIDTH, max, Math.max(MIN_COLUMN_WIDTH, min, width));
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
