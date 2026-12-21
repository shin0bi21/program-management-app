import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { TableCellPosition, TableNavigationKey } from '../../Table.types';

interface UseTableNavigationOptions<T> {
  data: T[];
  visibleColumnIds?: readonly string[];
  selectedKey?: string | null;
  scrollToSelected: boolean;
  onRowSelect?: (item: T) => void;
  wrapperRef: RefObject<HTMLDivElement>;
}

/**
 * Coordinates keyboard selection, row focus, and cell focus in the loaded rows using their record IDs.
 * @example ArrowDown selects and focuses the next loaded row; ArrowRight moves focus to the next cell.
 */
export default function useTableNavigation<T extends { id: string }>({
  data,
  visibleColumnIds,
  selectedKey,
  scrollToSelected,
  onRowSelect,
  wrapperRef,
}: UseTableNavigationOptions<T>) {
  const lastScrolledSelectionRef = useRef<string | null>(null);
  const [focusedCell, setFocusedCell] = useState<TableCellPosition | null>(null);
  const focusedCellRef = useRef<TableCellPosition | null>(null);
  focusedCellRef.current = focusedCell;
  const dataRef = useRef(data);
  dataRef.current = data;
  const selectedIndex = selectedKey == null
    ? -1
    : data.findIndex(item => item.id === selectedKey);
  const tabbableIndex = selectedIndex >= 0 ? selectedIndex : 0;

  useEffect(() => {
    if (!focusedCell) return;
    const columnVisible = !visibleColumnIds || visibleColumnIds.includes(focusedCell.columnId);
    const rowExists = data.some(item => item.id === focusedCell.rowId);
    if (!columnVisible || !rowExists) setFocusedCell(null);
  }, [data, focusedCell, visibleColumnIds]);

  useEffect(() => {
    if (!scrollToSelected || selectedKey == null) {
      lastScrolledSelectionRef.current = null;
      return;
    }
    if (selectedIndex < 0) {
      if (data.length === 0) lastScrolledSelectionRef.current = null;
      return;
    }
    if (lastScrolledSelectionRef.current === selectedKey) return;

    wrapperRef.current
      ?.querySelector<HTMLTableRowElement>('.selected')
      ?.scrollIntoView?.({ block: 'nearest' });
    lastScrolledSelectionRef.current = selectedKey;
  }, [data.length, scrollToSelected, selectedIndex, selectedKey, wrapperRef]);

  const navigateRows = useCallback((currentIndex: number, key: TableNavigationKey) => {
    const rows = dataRef.current;
    if (rows.length === 0) return;

    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      if (!visibleColumnIds || visibleColumnIds.length === 0) return;
      const row = rows[currentIndex];
      if (!row) return;

      const currentFocus = focusedCellRef.current;
      const currentColumnIndex = currentFocus?.rowId === row.id
        ? visibleColumnIds.indexOf(currentFocus.columnId)
        : -1;
      let nextColumnIndex = 0;
      if (key === 'ArrowRight') {
        nextColumnIndex = Math.min(visibleColumnIds.length - 1, currentColumnIndex + 1);
      } else if (currentColumnIndex > 0) {
        nextColumnIndex = currentColumnIndex - 1;
      }
      setFocusedCell({ rowId: row.id, columnId: visibleColumnIds[nextColumnIndex] });
      return;
    }

    let nextIndex = currentIndex;
    if (key === 'ArrowUp') nextIndex = Math.max(0, currentIndex - 1);
    if (key === 'ArrowDown') nextIndex = Math.min(rows.length - 1, currentIndex + 1);
    if (key === 'Home') nextIndex = 0;
    if (key === 'End') nextIndex = rows.length - 1;

    const nextRow = rows[nextIndex];
    onRowSelect?.(nextRow);
    setFocusedCell(current => current && (!visibleColumnIds || visibleColumnIds.includes(current.columnId))
      ? { rowId: nextRow.id, columnId: current.columnId }
      : current);
    wrapperRef.current
      ?.querySelector<HTMLTableRowElement>(`tr[data-table-row-index="${nextIndex}"]`)
      ?.focus();
  }, [onRowSelect, visibleColumnIds, wrapperRef]);

  return { navigateRows, tabbableIndex, focusedCell, setFocusedCell };
}
