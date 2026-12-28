import type { KeyboardEvent } from 'react';
import type { CalendarCellContext, CalendarRecord } from '../../types';

interface CellProps {
  context: CalendarCellContext<CalendarRecord>;
  onCellActivate?: (context: CalendarCellContext<CalendarRecord>) => void;
}

/**
 * Displays a resource/period cell with pointer and Enter/Space activation when an action is available.
 * @param props.context - The resource and period this cell represents.
 * @example Pressing Enter on a writable day invokes its add action.
 */
export default function Cell({
  context,
  onCellActivate,
}: CellProps) {
  /**
   * Activates the focused cell for Enter or Space.
   * @example Pressing ArrowRight leaves the add action untouched.
   */
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;

    event.preventDefault();
    onCellActivate?.(context);
  }

  return (
    <div
      className={`cell${onCellActivate ? ' interactive' : ''}`}
      data-period={context.period.key}
      data-row-id={context.row.id}
      role="gridcell"
      tabIndex={onCellActivate ? 0 : undefined}
      onClick={onCellActivate ? () => onCellActivate(context) : undefined}
      onKeyDown={onCellActivate ? handleKeyDown : undefined}
      aria-label={onCellActivate ? `Add item for ${context.period.key}` : undefined}
    />
  );
}
