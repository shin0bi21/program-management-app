import type {
  ColumnDef,
  ColumnSizingState,
  ColumnVisibilityState,
  RowData,
} from '@tanstack/react-table';
import {
  getTableColumnCanHide,
  getTableColumnId,
  type AppTableFeatures,
  type TableColumn,
  type TableColumnDef,
} from './Table.types';

export const MIN_COLUMN_WIDTH = 100;
export const MAX_COLUMN_WIDTH = 500;
export const DEFAULT_COLUMN_WIDTH = 150;
export const FIXED_COLUMN_WIDTH = 40;
export const RESIZE_KEYBOARD_STEP = 10;
export const INFINITE_SCROLL_ROOT_MARGIN = '300px 0px';

export function clampColumnWidth(width: number, min = MIN_COLUMN_WIDTH, max = MAX_COLUMN_WIDTH) {
  return Math.min(MAX_COLUMN_WIDTH, max, Math.max(MIN_COLUMN_WIDTH, min, width));
}

/**
 * Applies shared sorting and sizing defaults to flat Table column definitions.
 * @example normalizeTableColumns(columns, ['name'])
 */
export function normalizeTableColumns<T extends RowData>(
  columns: TableColumnDef<T, unknown>[],
  sortableColumns: readonly string[],
): ColumnDef<AppTableFeatures, T>[] {
  return columns.map(column => {
    const id = getTableColumnId(column);
    const fixedWidth = column.enableResizing === false;
    const fixedSize = column.size ?? FIXED_COLUMN_WIDTH;

    return {
      ...column,
      id,
      enableSorting: sortableColumns.includes(id),
      enableResizing: !fixedWidth,
      size: fixedWidth ? fixedSize : column.size ?? DEFAULT_COLUMN_WIDTH,
      minSize: fixedWidth ? fixedSize : column.minSize ?? MIN_COLUMN_WIDTH,
      maxSize: fixedWidth ? fixedSize : column.maxSize ?? MAX_COLUMN_WIDTH,
    };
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
    const visible = getTableColumnCanHide(column) ? columnVisibility[id] !== false : true;
    return [id, visible];
  }));
}

/**
 * Calculates the smallest width a column can shrink to while keeping visible columns filling the viewport.
 * @example getMinimumResizeWidth(columns, {}, 400, 'name', { name: 180 }) // 360
 */
export function getMinimumResizeWidth<T extends RowData>(
  columns: TableColumnDef<T, unknown>[],
  columnVisibility: ColumnVisibilityState,
  viewportWidth: number,
  columnId: string,
  columnSizing: ColumnSizingState,
): number {
  const column = columns.find(item => getTableColumnId(item) === columnId);
  const siblingWidth = columns.reduce((sum, sibling) => {
    const id = getTableColumnId(sibling);
    const isHidden = getTableColumnCanHide(sibling) && columnVisibility[id] === false;
    if (id === columnId || isHidden) return sum;

    const width = sibling.enableResizing === false
      ? sibling.size ?? FIXED_COLUMN_WIDTH
      : columnSizing[id] ?? sibling.size ?? DEFAULT_COLUMN_WIDTH;
    return sum + width;
  }, 0);

  return Math.max(column?.minSize ?? MIN_COLUMN_WIDTH, viewportWidth - siblingWidth);
}

/**
 * Distributes spare viewport width across visible resizable columns within their maxSize limits
 * so fixed action columns do not stretch under table-layout: fixed.
 * @example resolveColumnWidths(table.getAllLeafColumns(), 640)
 */
export function resolveColumnWidths<T extends RowData>(
  leafColumns: TableColumn<T>[],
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
