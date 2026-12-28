// This suite owns calendar-cell activation.
import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildDayPeriod } from '../../utils/periods';
import type { CalendarCellContext } from '../../types';
import Cell from './Cell';

interface TestRow { id: string }
interface TestItem { id: string }

const row: TestRow = { id: 'staff-1' };
const items: TestItem[] = [{ id: 'entry-1' }, { id: 'entry-2' }];
const context: CalendarCellContext<TestRow, TestItem> = {
  row,
  rowIndex: 0,
  period: buildDayPeriod('2026-08-10'),
  items,
};

describe('Cell', () => {
  it('keeps a non-interactive body cell in the grid without adding it to the tab order', () => {
    render(<Cell<TestRow, TestItem> context={context} rowId={row.id} />);

    const cell = screen.getByRole('gridcell');
    expect(cell).not.toHaveAttribute('tabindex');
  });

  it('activates an interactive cell with pointer and keyboard input', () => {
    const onCellActivate = vi.fn<NonNullable<ComponentProps<typeof Cell>['onCellActivate']>>();
    render(<Cell<TestRow, TestItem>
      context={{ ...context, items: [] }}
      rowId={row.id}
      onCellActivate={onCellActivate}
    />);

    const cell = screen.getByRole('gridcell', { name: 'Add item for 2026-08-10' });
    fireEvent.keyDown(cell, { key: 'ArrowRight' });
    expect(onCellActivate).not.toHaveBeenCalled();

    fireEvent.click(cell);
    fireEvent.keyDown(cell, { key: 'Enter' });
    fireEvent.keyDown(cell, { key: ' ' });

    expect(onCellActivate).toHaveBeenCalledTimes(3);
    expect(onCellActivate).toHaveBeenLastCalledWith(expect.objectContaining({ period: context.period }));
  });
});
