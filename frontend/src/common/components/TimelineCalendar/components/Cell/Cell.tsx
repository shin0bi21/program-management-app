import type { KeyboardEvent } from 'react';
import type { CalendarCellContext } from '../../types';

interface CellProps<TRow, TItemData> {
  context: CalendarCellContext<TRow, TItemData>;
  rowId: string;
  onCellClick?: (context: CalendarCellContext<TRow, TItemData>) => void;
}

/**
 * Displays a resource/period cell with pointer and Enter/Space activation when an action is available.
 * @param props.context - The resource, period, and items occupying that period.
 * @example Pressing Enter on a writable day invokes its add action.
 */
export default function Cell<TRow, TItemData>({
  context,
  rowId,
  onCellClick,
}: CellProps<TRow, TItemData>) {
  /**
   * Activates the focused cell for Enter or Space.
   * @example Pressing ArrowRight leaves the add action untouched.
   */
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;

    event.preventDefault();
    onCellClick?.(context);
  }

  return (
    <div
      className={`cell${onCellClick ? ' interactive' : ''}`}
      data-period={context.period.key}
      data-row-id={rowId}
      role="gridcell"
      tabIndex={onCellClick ? 0 : undefined}
      onClick={onCellClick ? () => onCellClick(context) : undefined}
      onKeyDown={onCellClick ? handleKeyDown : undefined}
      aria-label={onCellClick ? `Add item for ${context.period.key}` : undefined}
    />
  );
}
