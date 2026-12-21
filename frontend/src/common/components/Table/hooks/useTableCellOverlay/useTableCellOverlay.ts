import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Row } from '@tanstack/react-table';
import { ApiError, NetworkError } from '../../../../../http/errors';
import {
  getTableColumnId,
  type TableCellHandlers,
  type TableCellInteraction,
  type TableCellOverlayMode,
  type TableCellPosition,
  type TableColumnDef,
  type TableNavigationKey,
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
  onNavigate: (rowIndex: number, key: TableNavigationKey) => void;
}

/**
 * Coordinates the table's single anchored cell overlay, saving/error state, and stable cell handlers.
 * Uses a session token per open overlay so late responses from earlier edits cannot close or mutate a newer editor.
 * Double-click and Enter share one activation path: open an allowed editor, else open an available preview.
 * @example const { cellHandlers, overlay } = useTableCellOverlay({ data, columns, visibleColumnIds, refreshing, setFocusedCell });
 */
export default function useTableCellOverlay<T extends { id: string }>({
  data,
  columns,
  visibleColumnIds,
  refreshing,
  setFocusedCell,
  onNavigate,
}: UseTableCellOverlayOptions<T>) {
  const [activeOverlay, setActiveOverlay] = useState<ActiveOverlay | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeOverlayRef = useRef<ActiveOverlay | null>(null);
  const savingRef = useRef(false);
  const sessionIdRef = useRef(0);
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
    sessionIdRef.current += 1;
    setActiveOverlay(null);
    resetFeedback();
    if (options?.restoreFocus && current) {
      current.anchorEl.closest('tr')?.focus();
    }
  }, [resetFeedback]);

  const cancelEdit = useCallback((options?: { restoreFocus?: boolean }) => {
    closeOverlay({ restoreFocus: options?.restoreFocus ?? true });
  }, [closeOverlay]);

  const saveEdit = useCallback(async (
    save: () => Promise<void>,
    options?: { restoreFocus?: boolean },
  ): Promise<boolean> => {
    if (savingRef.current) return false;

    const sessionId = sessionIdRef.current;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await save();
      if (sessionIdRef.current === sessionId) {
        closeOverlay({ restoreFocus: options?.restoreFocus ?? false });
      }
      return true;
    } catch (err) {
      if (sessionIdRef.current === sessionId) {
        setError(formatCellSaveError(err));
      }
      return false;
    } finally {
      if (sessionIdRef.current === sessionId) {
        savingRef.current = false;
        setSaving(false);
      }
    }
  }, [closeOverlay]);

  useEffect(() => {
    if (!activeOverlay) return;
    if (refreshing) {
      closeOverlay();
      return;
    }

    const isColumnVisible = visibleColumnIds.includes(activeOverlay.columnId);
    const hasRow = data.some(item => item.id === activeOverlay.rowId);
    if (!isColumnVisible || !hasRow) closeOverlay();
  }, [activeOverlay, closeOverlay, data, refreshing, visibleColumnIds]);

  const openEditor = useCallback((row: Row<T>, columnId: string, cellEl: HTMLTableCellElement) => {
    const interaction = interactionsByColumnId.get(columnId);
    if (!canEditCell(interaction, row.original)) return false;

    sessionIdRef.current += 1;
    resetFeedback();
    setFocusedCell({ rowId: row.id, columnId });
    setActiveOverlay({ rowId: row.id, columnId, mode: 'edit', anchorEl: cellEl });
    return true;
  }, [interactionsByColumnId, resetFeedback, setFocusedCell]);

  const activateCell = useCallback((row: Row<T>, columnId: string, cellEl: HTMLTableCellElement) => {
    if (activeOverlayRef.current?.mode === 'edit') return false;
    if (openEditor(row, columnId, cellEl)) return true;

    const interaction = interactionsByColumnId.get(columnId);
    if (!interaction?.renderPreview) return false;

    sessionIdRef.current += 1;
    resetFeedback();
    setFocusedCell({ rowId: row.id, columnId });
    setActiveOverlay({ rowId: row.id, columnId, mode: 'view', anchorEl: cellEl });
    return true;
  }, [interactionsByColumnId, openEditor, resetFeedback, setFocusedCell]);

  const onClick = useCallback((row: Row<T>, columnId: string, cellEl: HTMLTableCellElement) => {
    // Let an open editor finish its blur auto-save before switching overlays.
    if (activeOverlayRef.current?.mode === 'edit') return;

    sessionIdRef.current += 1;
    resetFeedback();
    setFocusedCell({ rowId: row.id, columnId });
    const interaction = interactionsByColumnId.get(columnId);
    if (interaction?.renderPreview) {
      setActiveOverlay({ rowId: row.id, columnId, mode: 'view', anchorEl: cellEl });
    } else {
      setActiveOverlay(null);
    }
  }, [interactionsByColumnId, resetFeedback, setFocusedCell]);

  const cellHandlers = useMemo<TableCellHandlers<T>>(
    () => ({ onClick, onDoubleClick: activateCell, onActivate: activateCell }),
    [activateCell, onClick],
  );

  const switchToEditMode = useCallback(() => {
    sessionIdRef.current += 1;
    resetFeedback();
    setActiveOverlay(current => current ? { ...current, mode: 'edit' } : current);
  }, [resetFeedback]);

  const navigateFromOverlay = useCallback((key: TableNavigationKey) => {
    const current = activeOverlayRef.current;
    if (!current) return;
    const rowIndex = data.findIndex(item => item.id === current.rowId);
    const isHorizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    closeOverlay({ restoreFocus: isHorizontal });
    if (rowIndex >= 0) onNavigate(rowIndex, key);
  }, [closeOverlay, data, onNavigate]);

  const activeRow = activeOverlay ? data.find(item => item.id === activeOverlay.rowId) ?? null : null;
  const activeInteraction = activeOverlay ? interactionsByColumnId.get(activeOverlay.columnId) ?? null : null;

  let content: ReactNode = null;
  if (activeOverlay && activeRow && activeInteraction) {
    if (activeOverlay.mode === 'edit') {
      content = activeInteraction.renderEditor?.({
        row: activeRow,
        disabled: saving,
        save: saveEdit,
        cancel: cancelEdit,
        setError,
      });
    } else {
      content = activeInteraction.renderPreview?.({ row: activeRow, close: closeOverlay });
    }
  }
  const canPromoteToEdit = Boolean(
    activeOverlay?.mode === 'view'
    && activeRow
    && canEditCell(activeInteraction, activeRow),
  );

  const overlay = activeOverlay && content != null ? {
    anchorEl: activeOverlay.anchorEl,
    mode: activeOverlay.mode,
    placement: activeInteraction?.overlayPlacement ?? 'cover',
    ariaLabel: activeInteraction?.overlayLabel,
    saving,
    error,
    content,
    onClose: closeOverlay,
    onSwitchToEditMode: canPromoteToEdit ? switchToEditMode : undefined,
    onNavigate: navigateFromOverlay,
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
