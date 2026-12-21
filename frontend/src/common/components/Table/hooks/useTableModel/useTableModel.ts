import { useCallback, useMemo, type RefObject } from 'react';
import useTableResize from '../useTableResize/useTableResize';
import {
  functionalUpdate,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type Updater,
  type VisibilityState,
  type ColumnSizingState,
  type SortingState,
} from '@tanstack/react-table';
import {
  getTableColumnCanHide,
  getTableColumnId,
  type ListSort,
  type TableColumnDef,
} from '../../Table.types';
import {
  DEFAULT_COLUMN_WIDTH,
  FIXED_COLUMN_WIDTH,
  MAX_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
} from '../../table.utils';

interface UseTableModelOptions<T, TSortKey extends string> {
  /** Scroll container that positions the resize guide. */
  wrapperRef: RefObject<HTMLDivElement>;
  viewportWidth?: number;
  enableColumnResizing?: boolean;
  data: T[];
  columns: TableColumnDef<T, unknown>[];
  hiddenColumnKeys: string[];
  sorting?: ListSort<TSortKey>;
  sortableColumns: readonly TSortKey[];
  onSortingChange?: (sorting: ListSort<TSortKey>) => void;
  columnWidths: ColumnSizingState;
  onColumnWidthsChange?: (widths: ColumnSizingState) => void;
}

/**
 * Builds the controlled table model for server sorting, column visibility, and column widths.
 * Resize gestures belong to useTableResize; a double-click reset removes one saved width.
 * @example A click on an unsorted Name header requests ascending order from the page.
 */
export default function useTableModel<T extends { id: string }, TSortKey extends string = string>({
  wrapperRef,
  viewportWidth = 0,
  enableColumnResizing = false,
  data,
  columns,
  hiddenColumnKeys,
  sorting,
  sortableColumns,
  onSortingChange,
  columnWidths,
  onColumnWidthsChange,
}: UseTableModelOptions<T, TSortKey>) {

  // Apply shared controlled sorting and sizing policy to native TanStack columns.
  const tanstackColumns = useMemo<ColumnDef<T>[]>(() => columns.map(column => {
    const key = getTableColumnId(column);
    const fixedWidth = column.enableResizing === false;
    const configuredSize = column.size;
    const fixedSize = configuredSize ?? FIXED_COLUMN_WIDTH;

    return {
      ...column,
      id: key,
      enableSorting: sortableColumns.some(sortKey => sortKey === key),
      enableResizing: !fixedWidth,
      size: fixedWidth ? fixedSize : configuredSize ?? DEFAULT_COLUMN_WIDTH,
      minSize: fixedWidth ? fixedSize : column.minSize ?? MIN_COLUMN_WIDTH,
      maxSize: fixedWidth ? fixedSize : column.maxSize ?? MAX_COLUMN_WIDTH,
    };
  }), [columns, sortableColumns]);

  const columnVisibility = useMemo<VisibilityState>(() => Object.fromEntries(
    columns.map(column => {
      const key = getTableColumnId(column);
      return [key, getTableColumnCanHide(column) ? !hiddenColumnKeys.includes(key) : true];
    }),
  ), [columns, hiddenColumnKeys]);

  // Adapt controlled sorting state. TanStack represents ascending as desc: false.
  const sortingState = useMemo<SortingState>(() => {
    if (!sorting) return [];
    return [{ id: sorting.key, desc: sorting.direction === 'desc' }];
  }, [sorting]);

  const getMinimumResizeWidth = useCallback((columnId: string, widths: ColumnSizingState) => {
    const column = columns.find(column => getTableColumnId(column) === columnId);
    const siblingWidth = columns.reduce((sum, sibling) => {
      const id = getTableColumnId(sibling);
      if (id === columnId || (getTableColumnCanHide(sibling) && hiddenColumnKeys.includes(id))) return sum;
      const width = sibling.enableResizing === false
        ? sibling.size ?? FIXED_COLUMN_WIDTH
        : widths[id] ?? sibling.size ?? DEFAULT_COLUMN_WIDTH;
      return sum + width;
    }, 0);

    return Math.max(column?.minSize ?? MIN_COLUMN_WIDTH, viewportWidth - siblingWidth);
  }, [columns, hiddenColumnKeys, viewportWidth]);

  const canResize = enableColumnResizing && Boolean(onColumnWidthsChange);
  const resize = useTableResize({
    viewportRef: wrapperRef,
    widths: columnWidths,
    onCommit: onColumnWidthsChange,
    getMinimumWidth: getMinimumResizeWidth,
    enabled: canResize,
  });

  // A drag release commits its previewed width; otherwise TanStack is resetting a column's size.
  const handleColumnSizingChange = useCallback((updater: Updater<ColumnSizingState>) => {
    if (!canResize || resize.commitResize()) return;
    onColumnWidthsChange?.(functionalUpdate(updater, columnWidths));
  }, [canResize, columnWidths, onColumnWidthsChange, resize]);

  // Report a header's sort request; the caller updates sorting and reloads ordered rows.
  const handleSortingChange = useCallback((updater: Updater<SortingState>) => {
    const [next] = functionalUpdate(updater, sortingState);
    const key = sortableColumns.find(sortKey => sortKey === next?.id);
    if (key !== undefined) onSortingChange?.({ key, direction: next.desc ? 'desc' : 'asc' });
  }, [onSortingChange, sortableColumns, sortingState]);

  // Build the TanStack model after adapting its controlled inputs.
  const table = useReactTable({
    data,
    columns: tanstackColumns,
    state: { sorting: sortingState, columnSizing: columnWidths, columnVisibility, columnSizingInfo: resize.info },
    manualSorting: true,
    autoResetPageIndex: false,
    enableMultiSort: false,
    // Headers request ascending first, then toggle; a sorted column never returns to unsorted.
    sortDescFirst: false,
    enableSortingRemoval: false,
    onSortingChange: handleSortingChange,
    columnResizeMode: 'onEnd',
    enableColumnResizing: canResize,
    onColumnSizingInfoChange: resize.onSizingInfoChange,
    onColumnSizingChange: handleColumnSizingChange,
    getCoreRowModel: getCoreRowModel(),
    getRowId: row => row.id,
  });

  const leafColumns = table.getAllLeafColumns();
  // TanStack columns retain identity while their controlled sizing and visibility change.
  const resolvedColumnWidths = useMemo(() => {
    const widths = Object.fromEntries(leafColumns.map(column => [column.id, column.getSize()]));
    const visible = leafColumns.filter(column => column.getIsVisible());
    const resizable = visible.filter(column => column.columnDef.enableResizing !== false);

    // Distribute spare viewport space only among data columns, within their limits.
    // Native fixed-table layout distributes it to action columns too and ignores maxSize.
    let spare = viewportWidth - visible.reduce((sum, column) => sum + widths[column.id], 0);
    let growing = resizable;
    while (spare > 0.5 && growing.length) {
      const weight = growing.reduce((sum, column) => sum + widths[column.id], 0);
      let distributed = 0;
      for (const column of growing) {
        const capacity = Math.max(0, Math.min(MAX_COLUMN_WIDTH, column.columnDef.maxSize ?? MAX_COLUMN_WIDTH) - widths[column.id]);
        const extra = Math.min(capacity, spare * widths[column.id] / weight);
        widths[column.id] += extra;
        distributed += extra;
      }
      spare -= distributed;
      growing = growing.filter(column => widths[column.id] < Math.min(MAX_COLUMN_WIDTH, column.columnDef.maxSize ?? MAX_COLUMN_WIDTH));
    }
    return widths;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leafColumns, columnWidths, columnVisibility, viewportWidth]);

  const totalWidth = table.getVisibleLeafColumns().reduce((sum, column) => sum + resolvedColumnWidths[column.id], 0);

  return {
    headers: table.getHeaderGroups()[0].headers,
    rows: table.getRowModel().rows,
    isResizing: Boolean(table.getState().columnSizingInfo.isResizingColumn),
    resizeGuide: resize.guide,
    startResize: resize.startResize,
    resizeByStep: resize.resizeByStep,
    resolvedColumnWidths,
    totalWidth,
  };
}
