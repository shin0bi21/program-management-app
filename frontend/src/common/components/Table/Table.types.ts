import type {
  Cell,
  CellContext,
  Column,
  ColumnDef,
  ColumnSizingState,
  ColumnVisibilityState,
  Header,
  Row,
  RowData,
  SortingState,
} from '@tanstack/react-table';
import type { TABLE_FEATURES } from './table.utils';

export type AppTableFeatures = typeof TABLE_FEATURES;
export type TableColumnInstance<T extends RowData, TValue = unknown> = Column<AppTableFeatures, T, TValue>;
export type TableHeaderInstance<T extends RowData, TValue = unknown> = Header<AppTableFeatures, T, TValue>;
export type TableRowInstance<T extends RowData> = Row<AppTableFeatures, T>;
export type TableCellInstance<T extends RowData, TValue = unknown> = Cell<AppTableFeatures, T, TValue>;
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
  /** Visibility map; omitted keys are visible and false hides a column. */
  columnVisibility?: ColumnVisibilityState;
  /** Opt-in; shows the table toolbar's Columns menu and receives updated visibility maps. */
  onColumnVisibilityChange?: (visibility: ColumnVisibilityState) => void;

  // Layout
  /** Optional height cap when the parent does not constrain the table. */
  maxHeight?: string;
}

export type TableNavigationKey = 'ArrowUp' | 'ArrowDown' | 'Home' | 'End';
