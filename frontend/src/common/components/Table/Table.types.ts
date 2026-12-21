import type { ReactNode } from 'react';
import type { ColumnDef, ColumnSizingState, Row } from '@tanstack/react-table';

type SortDirection = 'asc' | 'desc';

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

/** One server-supported ordering used by list queries and saved preferences. */
export interface ListSort<TKey extends string = string> {
  key: TKey;
  direction: SortDirection;
}

/** Identifies one cell in the loaded table rows. */
export interface TableCellPosition {
  rowId: string;
  columnId: string;
}

export type TableCellOverlayMode = 'view' | 'edit';
export type TableCellOverlayPlacement = 'cover' | 'below';

/** Cell pointer and keyboard activation handlers shared by TableBody and TableRow. */
export interface TableCellHandlers<T> {
  onClick: (row: Row<T>, columnId: string, cellEl: HTMLTableCellElement) => void;
  onDoubleClick: (row: Row<T>, columnId: string, cellEl: HTMLTableCellElement) => void;
  onActivate: (row: Row<T>, columnId: string, cellEl: HTMLTableCellElement) => boolean;
}

/** Context passed to a column's read-only cell preview overlay. */
export interface TableCellPreviewContext<T> {
  row: T;
  close: (options?: { restoreFocus?: boolean }) => void;
}

/** Context passed to a column's inline cell editor; saving and errors are owned by the overlay. */
export interface TableCellEditorContext<T> {
  row: T;
  disabled: boolean;
  /** Runs the save request inside the overlay lifecycle; resolves true on success and false on error. */
  save: (save: () => Promise<void>, options?: { restoreFocus?: boolean }) => Promise<boolean>;
  cancel: (options?: { restoreFocus?: boolean }) => void;
  setError: (message: string | null) => void;
}

/**
 * Optional click-to-preview and double-click-to-edit overlays anchored to a cell.
 * Use canEdit to disable editing per row (e.g. read-only records) without calling renderEditor speculatively.
 */
export interface TableCellInteraction<T> {
  /** Accessible name for the portalled overlay dialog. */
  overlayLabel?: string;
  /** Places the overlay directly over the cell (default) or below it like a dropdown menu. */
  overlayPlacement?: TableCellOverlayPlacement;
  /** Returns false to keep the cell read-only for a row; defaults to true when renderEditor is provided. */
  canEdit?: (row: T) => boolean;
  /** Renders the read-only preview overlay on single click. */
  renderPreview?: (context: TableCellPreviewContext<T>) => ReactNode;
  /** Renders the inline editor overlay on click-in-preview, double-click, or Enter. */
  renderEditor?: (context: TableCellEditorContext<T>) => ReactNode;
}

/**
 * Flat columns use unique, nonempty IDs shared by sorting, visibility, and saved widths.
 * Sortable IDs must match server sort keys; headers also label visibility and resize controls.
 * Column size/minSize/maxSize values are CSS pixels.
 */
export type TableColumnDef<T, TValue = unknown> = ColumnDef<T, TValue> & {
  columns?: never;
  header: string;
  cellInteraction?: TableCellInteraction<T>;
} & (
  | { id: string }
  | { accessorKey: string; id?: string }
);

/**
 * Resolves the stable ID of a flat column; rejects grouped or unidentified columns.
 * @returns The nonempty explicit ID, otherwise the accessor key without rewriting dotted paths.
 * @example getTableColumnId({ id: 'name', header: 'Name' }) returns 'name'.
 */
export function getTableColumnId<T>(column: ColumnDef<T, unknown>) {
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
export function getTableColumnHeader<T>(column: ColumnDef<T, unknown>) {
  if (typeof column.header === 'string') return column.header;
  throw new Error(`Table column ${getTableColumnId(column)} must define a string header`);
}

/**
 * Allows column hiding unless explicitly disabled by its owner.
 * @example getTableColumnCanHide({ id: 'actions', enableHiding: false }) returns false.
 */
export function getTableColumnCanHide<T>(column: ColumnDef<T, unknown>) {
  return column.enableHiding !== false;
}

export interface TableProps<T extends { id: string }, TSortKey extends string = string> {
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

  // Sorting
  /** Current server order; Table never reorders the loaded rows. */
  sorting?: ListSort<TSortKey>;
  /** Column IDs allowed to request server sorting, independent of ColumnDef.enableSorting. */
  sortableColumns?: readonly TSortKey[];
  /** Requests ascending first, then toggles directions; the caller updates sorting and data. */
  onSortingChange?: (sorting: ListSort<TSortKey>) => void;

  // Column sizing and visibility
  /** Opt-in; also requires controlled columnWidths and onColumnWidthsChange. */
  enableColumnResizing?: boolean;
  /**
   * Saved widths in CSS pixels for resizable column IDs; omitted entries use column defaults.
   * Rendering clamps each to its column's limits.
   */
  columnWidths?: ColumnSizingState;
  /** Receives a replacement width map, including retained hidden-column widths. */
  onColumnWidthsChange?: (widths: ColumnSizingState) => void;
  /** Column IDs to omit; enableHiding: false keeps a column visible regardless. */
  hiddenColumnKeys?: string[];

  // Layout
  /** Optional height cap when the parent does not constrain the table. */
  maxHeight?: string;
}

export type TableNavigationKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End';

const TABLE_NAVIGATION_KEYS: ReadonlySet<string> = new Set<TableNavigationKey>([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
]);

/**
 * Checks whether a DOM keyboard event key navigates table rows or cells.
 * @example isTableNavigationKey('ArrowDown') // true
 */
export function isTableNavigationKey(key: string): key is TableNavigationKey {
  return TABLE_NAVIGATION_KEYS.has(key);
}
