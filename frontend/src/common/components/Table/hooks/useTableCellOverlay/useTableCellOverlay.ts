import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Row } from '@tanstack/react-table';
import { ApiError, NetworkError } from '../../../../../http/errors';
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
 * Coordinates the table's single anchored cell overlay, its saving/error state, and stable cell handlers.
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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeOverlayRef = useRef<ActiveOverlay | null>(null);
  const savingRef = useRef(false);
  const cancelledRef = useRef(false);
  activeOverlayRef.current = activeOverlay;

  const interactionsByColumnId = useMemo(() => {
    const map = new Map<string, TableCellInteraction<T>>();
    for (const column of columns) {
      if (column.cellInteraction) map.set(getTableColumnId(column), column.cellInteraction);
    }
    return map;
  }, [columns]);

  const resetFeedback = useCallback(() => {
    savingRef.current = false;
    setSaving(false);
    setError(null);
  }, []);

  const closeOverlay = useCallback((options?: { restoreFocus?: boolean }) => {
    const current = activeOverlayRef.current;
    setActiveOverlay(null);
    resetFeedback();
    if (options?.restoreFocus && current) {
      current.anchorEl.closest('tr')?.focus();
    }
  }, [resetFeedback]);

  const cancelEdit = useCallback(() => {
    cancelledRef.current = true;
    closeOverlay({ restoreFocus: true });
  }, [closeOverlay]);

  const commitEdit = useCallback(async (
    save: () => Promise<void>,
    options?: { restoreFocus?: boolean },
  ): Promise<boolean> => {
    if (savingRef.current || cancelledRef.current) return false;

    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await save();
      if (!cancelledRef.current) closeOverlay({ restoreFocus: options?.restoreFocus ?? false });
      return true;
    } catch (err) {
      if (!cancelledRef.current) {
        setError(formatCellSaveError(err));
      }
      return false;
    } finally {
      savingRef.current = false;
      if (!cancelledRef.current) setSaving(false);
    }
  }, [closeOverlay]);

  useEffect(() => {
    if (!activeOverlay) return;
    if (refreshing) {
      closeOverlay();
      return;
    }
    const columnVisible = visibleColumnIds.includes(activeOverlay.columnId);
    const rowExists = data.some(item => item.id === activeOverlay.rowId);
    if (!columnVisible || !rowExists) closeOverlay();
  }, [activeOverlay, closeOverlay, data, refreshing, visibleColumnIds]);

  const openEditor = useCallback((row: Row<T>, columnId: string, cellEl: HTMLTableCellElement) => {
    const interaction = interactionsByColumnId.get(columnId);
    if (!canEditCell(interaction, row.original)) return false;

    cancelledRef.current = false;
    resetFeedback();
    setFocusedCell({ rowId: row.id, columnId });
    setActiveOverlay({ rowId: row.id, columnId, mode: 'edit', anchorEl: cellEl });
    return true;
  }, [interactionsByColumnId, resetFeedback, setFocusedCell]);

  const onClick = useCallback((row: Row<T>, columnId: string, cellEl: HTMLTableCellElement) => {
    // Let an open editor finish its blur auto-save before switching overlays.
    if (activeOverlayRef.current?.mode === 'edit') return;

    resetFeedback();
    setFocusedCell({ rowId: row.id, columnId });
    const interaction = interactionsByColumnId.get(columnId);
    if (interaction?.renderPreview) {
      setActiveOverlay({ rowId: row.id, columnId, mode: 'view', anchorEl: cellEl });
    } else {
      setActiveOverlay(null);
    }
  }, [interactionsByColumnId, resetFeedback, setFocusedCell]);

  const onDoubleClick = useCallback((row: Row<T>, columnId: string, cellEl: HTMLTableCellElement) => {
    if (activeOverlayRef.current?.mode === 'edit') return;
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
    cancelledRef.current = false;
    resetFeedback();
    setActiveOverlay(current => current ? { ...current, mode: 'edit' } : current);
  }, [resetFeedback]);

  const activeRow = activeOverlay ? data.find(item => item.id === activeOverlay.rowId) ?? null : null;
  const activeInteraction = activeOverlay ? interactionsByColumnId.get(activeOverlay.columnId) ?? null : null;
  const content = activeOverlay && activeRow && activeInteraction
    ? activeOverlay.mode === 'edit'
      ? activeInteraction.renderEditor?.({
        row: activeRow,
        disabled: saving,
        commit: commitEdit,
        cancel: cancelEdit,
        setError,
      })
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
    saving,
    error,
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

/**
 * Chooses safe user-facing inline error wording from HTTP status, typed details, or network failures.
 * Never surfaces raw backend diagnostics from 5xx or unexpected errors.
 * @example formatCellSaveError(new ApiError(400, 'Invalid', [{ field: 'hours', message: 'Hours must be greater than zero' }]))
 */
function formatCellSaveError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      return error.details?.[0]?.message ?? 'Please check this value and try again.';
    }
    if (error.status === 403) return 'You do not have permission to edit this entry.';
    if (error.status === 404) return 'This entry is no longer available.';
    return 'Unable to save changes. Please try again.';
  }
  if (error instanceof NetworkError) return error.message;
  return 'Unable to save changes. Please try again.';
}
