import { useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { useFloatingMenu } from '../../../../../FloatingMenu/hooks/useFloatingMenu';
import type { CalendarCellAction, CalendarCellContext } from '../../../../types';

export const CELL_MENU_WIDTH = 180;

export interface UseCellActionsOptions<TRow, TItemData> {
  context: CalendarCellContext<TRow, TItemData>;

  onCellClick?: (context: CalendarCellContext<TRow, TItemData>) => void;
  getCellActions?: (context: CalendarCellContext<TRow, TItemData>) => readonly CalendarCellAction[];
}

/**
 * Owns cell activation and its optional action-menu lifecycle.
 * @param options.context - The cell's resource row, period, and the items occupying it.
 * @param options.getCellActions - Actions for this cell; a nonempty list opens a menu instead of onCellClick.
 * @example useCellActions({ context, onCellClick }) // Enter calls onCellClick(context) when no actions exist
 */
export default function useCellActions<TRow, TItemData>({
  context, onCellClick, getCellActions,
}: UseCellActionsOptions<TRow, TItemData>) {
  const cellActions = getCellActions?.(context) ?? [];
  const hasCellActions = cellActions.length > 0;
  const interactive = Boolean(onCellClick || hasCellActions);

  const cellRef = useRef<HTMLDivElement>(null);
  const cellMenu = useFloatingMenu(
    cellRef,
    { side: 'bottom', align: 'start' },
    { widthEstimate: CELL_MENU_WIDTH, heightEstimate: 90 },
  );

  /**
   * Invokes the primary action or opens the available cell-action menu.
   * @param point - Pointer position to anchor the menu; omitted for keyboard activation.
   * @example activateCell() // toggles the menu beside the cell when actions exist
   */
  function activateCell(point?: { x: number; y: number }) {
    if (!hasCellActions) {
      onCellClick?.(context);
      return;
    }

    if (point) cellMenu.openAtPoint(point.x, point.y);
    else cellMenu.toggle();
  }

  /**
   * Activates the cell at the clicked pointer position.
   * @example A click at (40, 80) opens the action menu at that point.
   */
  function handleClick(event: MouseEvent<HTMLDivElement>) {
    activateCell({ x: event.clientX, y: event.clientY });
  }

  /**
   * Activates the cell for Enter/Space while ignoring events from nested controls.
   * @example Space on the focused cell activates it; Enter on a nested item does not.
   */
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;

    event.preventDefault();
    activateCell();
  }

  /**
   * Closes the menu before reporting the selected action without bubbling the click.
   * @example Choosing Add task closes the menu, then calls that action's onSelect.
   */
  function selectAction(event: MouseEvent<HTMLButtonElement>, action: CalendarCellAction) {
    event.stopPropagation();
    cellMenu.close();
    action.onSelect();
  }

  return { cellActions, hasCellActions, interactive, cellRef, cellMenu, handleClick, handleKeyDown, selectAction };
}
