import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Row } from '@tanstack/react-table';
import {
  getTableColumnId,
  type TableCellHandlers,
  type TableCellInteraction,
  type TableCellOverlayMode,
  type TableCellPosition,
  type TableColumnDef,
} from '../../Table.types';

interface ActiveOverlay extends TableCellPosition {
  mode: TableCellOverlayMode;
  anchorEl: HTMLTableCellElement;
}

interface UseTableCellOverlayOptions<T extends { id: string }> {
  data: T[];
  columns: TableColumnDef<T, unknown>[];
  visibleColumnIds: string[];
  refreshing: boolean;
  setFocusedCell: (position: TableCellPosition | null) => void;
}

/**
 * Coordinates the table's single anchored cell overlay and returns stable cell interaction handlers.
 * Closes the overlay when refreshing starts or when its row or column disappears.
 * Leaves an open edit overlay mounted on clicks elsewhere so blur auto-save and errors are preserved.
 * @example const { cellHandlers, overlay } = useTableCellOverlay({ data, columns, visibleColumnIds, refreshing, setFocusedCell });
 */
export default function useTableCellOverlay<T extends { id: string }>({
  data,
  columns,
  visibleColumnIds,
  refreshing,
  setFocusedCell,
}: UseTableCellOverlayOptions<T>) {
  const [activeOverlay, setActiveOverlay] = useState<ActiveOverlay | null>(null);
  const activeOverlayRef = useRef<ActiveOverlay | null>(null);
  activeOverlayRef.current = activeOverlay;

  const interactionsByColumnId = useMemo(() => {
    const map = new Map<string, TableCellInteraction<T>>();
    for (const column of columns) {
      if (column.cellInteraction) map.set(getTableColumnId(column), column.cellInteraction);
    }
    return map;
  }, [columns]);

  useEffect(() => {
    if (!activeOverlay) return;
    if (refreshing) {
      setActiveOverlay(null);
      return;
    }
    const columnVisible = visibleColumnIds.includes(activeOverlay.columnId);
    const rowExists = data.some(item => item.id === activeOverlay.rowId);
    if (!columnVisible || !rowExists) setActiveOverlay(null);
  }, [activeOverlay, data, refreshing, visibleColumnIds]);

  const closeOverlay = useCallback((options?: { restoreFocus?: boolean }) => {
    const current = activeOverlayRef.current;
    setActiveOverlay(null);
    if (options?.restoreFocus && current) {
      current.anchorEl.closest('tr')?.focus();
    }
  }, []);

  const openEditor = useCallback((row: Row<T>, columnId: string, cellEl: HTMLTableCellElement) => {
    const interaction = interactionsByColumnId.get(columnId);
    if (!canEditCell(interaction, row.original)) return false;

    setFocusedCell({ rowId: row.id, columnId });
    setActiveOverlay({ rowId: row.id, columnId, mode: 'edit', anchorEl: cellEl });
    return true;
  }, [interactionsByColumnId, setFocusedCell]);

  const onClick = useCallback((row: Row<T>, columnId: string, cellEl: HTMLTableCellElement) => {
    // Let an open editor finish its blur auto-save before switching overlays.
    if (activeOverlayRef.current?.mode === 'edit') return;

    setFocusedCell({ rowId: row.id, columnId });
    const interaction = interactionsByColumnId.get(columnId);
    const preview = interaction?.renderPreview?.({ row: row.original, close: closeOverlay });
    if (preview != null) {
      setActiveOverlay({ rowId: row.id, columnId, mode: 'view', anchorEl: cellEl });
    } else {
      setActiveOverlay(null);
    }
  }, [closeOverlay, interactionsByColumnId, setFocusedCell]);

  const onDoubleClick = useCallback((row: Row<T>, columnId: string, cellEl: HTMLTableCellElement) => {
    const current = activeOverlayRef.current;
    if (current?.mode === 'edit') return;
    openEditor(row, columnId, cellEl);
  }, [openEditor]);

  const onActivate = useCallback((row: Row<T>, columnId: string, cellEl: HTMLTableCellElement) => {
    if (activeOverlayRef.current?.mode === 'edit') return false;
    return openEditor(row, columnId, cellEl);
  }, [openEditor]);

  const cellHandlers = useMemo<TableCellHandlers<T>>(
    () => ({ onClick, onDoubleClick, onActivate }),
    [onActivate, onClick, onDoubleClick],
  );

  const promoteToEdit = useCallback(() => {
    setActiveOverlay(current => current ? { ...current, mode: 'edit' } : current);
  }, []);

  const activeRow = activeOverlay ? data.find(item => item.id === activeOverlay.rowId) ?? null : null;
  const activeInteraction = activeOverlay ? interactionsByColumnId.get(activeOverlay.columnId) ?? null : null;
  const content = activeOverlay && activeRow && activeInteraction
    ? activeOverlay.mode === 'edit'
      ? activeInteraction.renderEditor?.({ row: activeRow, close: closeOverlay })
      : activeInteraction.renderPreview?.({ row: activeRow, close: closeOverlay })
    : null;
  const canPromoteToEdit = Boolean(
    activeOverlay?.mode === 'view'
    && activeRow
    && canEditCell(activeInteraction, activeRow),
  );

  const overlay = activeOverlay && content != null ? {
    anchorEl: activeOverlay.anchorEl,
    mode: activeOverlay.mode,
    ariaLabel: activeInteraction?.overlayLabel,
    content,
    onClose: closeOverlay,
    onPromoteToEdit: canPromoteToEdit ? promoteToEdit : undefined,
  } : null;

  return { cellHandlers, overlay };
}

/**
 * Checks whether a cell's interaction allows editing for the given row without rendering the editor.
 * @example canEditCell(interaction, row)
 */
function canEditCell<T>(interaction: TableCellInteraction<T> | null | undefined, row: T) {
  if (!interaction?.renderEditor) return false;
  return interaction.canEdit ? interaction.canEdit(row) : true;
}
