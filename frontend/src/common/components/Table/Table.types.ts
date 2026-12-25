import {
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  rowSortingFeature,
  tableFeatures,
  type Cell,
  type CellContext,
  type Column,
  type ColumnDef,
  type ColumnSizingState,
  type ColumnVisibilityState,
  type Header,
  type Row,
  type RowData,
  type SortingState,
} from '@tanstack/react-table';

/** Shared TanStack Table features supported by Table. */
export const TABLE_FEATURES = tableFeatures({
  columnSizingFeature,
  columnResizingFeature,
  columnVisibilityFeature,
  rowSortingFeature,
});

export type AppTableFeatures = typeof TABLE_FEATURES;
export type TableColumn<T extends RowData, TValue = unknown> = Column<AppTableFeatures, T, TValue>;
export type TableHeaderItem<T extends RowData, TValue = unknown> = Header<AppTableFeatures, T, TValue>;
export type TableRowData<T extends RowData> = Row<AppTableFeatures, T>;
export type TableCell<T extends RowData, TValue = unknown> = Cell<AppTableFeatures, T, TValue>;
export type TableCellContext<T extends RowData, TValue = unknown> = CellContext<AppTableFeatures, T, TValue>;

/** The cursor-list state Table reads, as useInfiniteListQuery returns it. */
export interface TableQuery<T> {
  rows: T[];
  loading: boolean;
  refreshing: boolean;
  loadingNextPage: boolean;
  hasNextPage: boolean;
  loadNextPage: () => void;
  retryNextPage: () => void;
  nextPageError: string;
  retry: () => void;
  error: string;
  /** Offers a first-page refresh when an edited row no longer fits its position. */
  refreshNotice?: { refreshing: boolean; onRefresh: () => void };
}

/**
 * Flat columns use unique, nonempty IDs shared by sorting, visibility, and saved widths.
 * Sortable IDs must match server sort keys; headers also label visibility and resize controls.
 * Column size/minSize/maxSize values are CSS pixels.
 */
export type TableColumnDef<T extends RowData, TValue = unknown> = ColumnDef<AppTableFeatures, T, TValue> & {
  columns?: never;
  header: string;
} & (
  | { id: string }
  | { accessorKey: string; id?: string }
);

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
 * Returns literal header text for column controls; empty text is allowed.
 * Throws for a non-string header (or an invalid column ID while constructing that error).
 * @example getTableColumnHeader({ id: 'actions', header: '' }) returns ''.
 */
export function getTableColumnHeader<T extends RowData>(column: ColumnDef<AppTableFeatures, T, unknown>) {
  if (typeof column.header === 'string') return column.header;
  throw new Error(`Table column ${getTableColumnId(column)} must define a string header`);
}

/**
 * Allows column hiding unless explicitly disabled by its owner.
 * @example getTableColumnCanHide({ id: 'actions', enableHiding: false }) returns false.
 */
export function getTableColumnCanHide<T extends RowData>(column: ColumnDef<AppTableFeatures, T, unknown>) {
  return column.enableHiding !== false;
}

export interface TableProps<T extends { id: string }> {
  /** Plural record name, such as "Hours"; names the table and its empty and unavailable messages. */
  label: string;
  columns: TableColumnDef<T, unknown>[];

  // Rows, loading, and failure
  /**
   * The cursor list from useInfiniteListQuery. Table shows its rows, loading states, and next
   * page, and reports its errors and out-of-order notice to the page messages.
   */
  query: TableQuery<T>;
  /** Search or filters are applied, so an empty list says no records match them. */
  filtered?: boolean;

  // Selection
  /** Selected row ID. */
  selectedKey?: string | null;
  scrollToSelected?: boolean;
  /** Reports the original record from row activation or navigation; the caller updates selectedKey. */
  onRowSelect?: (item: T) => void;

  // Sorting (TanStack SortingState)
  /** Current server order; Table never reorders the loaded rows. */
  sorting?: SortingState;
  /** Column IDs allowed to request server sorting, independent of ColumnDef.enableSorting. */
  sortableColumns?: readonly string[];
  /** Requests ascending first, then toggles directions; the caller updates sorting and data. */
  onSortingChange?: (sorting: SortingState) => void;

  // Column sizing and visibility (TanStack state)
  /** Opt-in; also requires controlled columnSizing and onColumnSizingChange. */
  enableColumnResizing?: boolean;
  /**
   * Saved widths in CSS pixels for resizable column IDs; omitted entries use column defaults.
   * Rendering clamps each to its column's limits.
   */
  columnSizing?: ColumnSizingState;
  /** Receives a replacement width map, including retained hidden-column widths. */
  onColumnSizingChange?: (sizing: ColumnSizingState) => void;
  /** Visibility map; omitted keys are visible, false hides a column, and enableHiding: false keeps it visible. */
  columnVisibility?: ColumnVisibilityState;

  // Layout
  /** Optional height cap when the parent does not constrain the table. */
  maxHeight?: string;
}

export type TableNavigationKey = 'ArrowUp' | 'ArrowDown' | 'Home' | 'End';
