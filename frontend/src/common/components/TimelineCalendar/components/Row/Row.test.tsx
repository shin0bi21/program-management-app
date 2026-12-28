import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  TimelineCalendarContext,
  type TimelineCalendarContextValue,
} from '../../calendarContext';
import { makeCalendarContext } from '../../calendarTestUtils';
import type { CalendarPeriod } from '../../types';
import Row from './Row';

const period: CalendarPeriod = {
  key: '2026-08-19',
  start: '2026-08-19',
  end: '2026-08-20',
};

type TaskRow = { id: string };
type TaskItem = { id: string; start: string; end: string };

describe('Row', () => {
  it.each([
    ['2026-08-18', '2026-08-19', true, false],
    ['2026-08-19', '2026-08-20', false, true],
    ['2026-08-18', '2026-08-20', true, true],
    ['2026-08-19', '2026-08-19', false, false],
  ] as const)('marks clipped edges for %s through %s', (start, end, before, after) => {
    const row = { id: 'staff-1' };
    const item = { id: 'task-1', start, end };
    const context = makeCalendarContext<TaskRow, TaskItem>({
      periods: [period],
      getItemId: value => value.id,
      getItemRange: value => ({ start: value.start, end: value.end }),
      renderRow: () => 'Staff member',
      getItem: () => ({ ariaLabel: 'Task item', summary: 'Task item', detailTitle: 'Task item', details: [] }),
    });

    render(
      <TimelineCalendarContext.Provider value={context as TimelineCalendarContextValue}>
        <Row row={row} rowId={row.id} rowIndex={0} items={[item]} />
      </TimelineCalendarContext.Provider>,
    );

    const positioned = screen.getByRole('button', { name: 'Task item' }).parentElement!;
    expect(positioned.classList.contains('continues-before')).toBe(before);
    expect(positioned.classList.contains('continues-after')).toBe(after);
  });

  it('binds selection and activation callbacks to the original row and record', () => {
    const onItemActivate = vi.fn();
    const onRowSelect = vi.fn();
    const item = { id: 'task-1', start: period.key, end: period.key };
    const context = makeCalendarContext<TaskRow, TaskItem>({
      periods: [period],
      getItemId: value => value.id,
      getItemRange: value => ({ start: value.start, end: value.end }),
      renderRow: () => 'Staff member',
      rowSelectable: true,
      getItem: () => ({
        ariaLabel: 'Prepare workshop',
        summary: 'Prepare workshop',
        detailTitle: 'Prepare workshop',
        details: [],
      }),
    });
    Object.assign(context.itemState.current, { onRowSelect, onItemActivate });

    render(
      <TimelineCalendarContext.Provider value={context as TimelineCalendarContextValue}>
        <Row row={{ id: 'staff-1' }} rowId="staff-1" rowIndex={0} items={[item]} />
      </TimelineCalendarContext.Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Prepare workshop' }));

    expect(onRowSelect).toHaveBeenCalledWith({ id: 'staff-1' }, 'item');
    expect(onItemActivate).toHaveBeenCalledWith({
      row: { id: 'staff-1' },
      data: item,
      range: { start: period.key, end: period.key },
    });
  });

  it('positions movable items directly inside the row item layer', () => {
    const item = { id: 'task-1', start: period.key, end: period.key };
    const row = { id: 'staff-1' };
    const context = makeCalendarContext<TaskRow, TaskItem>({
      periods: [period],
      getItemId: value => value.id,
      getItemRange: value => ({ start: value.start, end: value.end }),
      renderRow: () => 'Staff member',
      getItem: () => ({ ariaLabel: 'Task item', summary: 'Task item', details: [] }),
      getItemCapabilities: () => ({ draggable: true }),
      itemsMovable: true,
    });

    render(
      <TimelineCalendarContext.Provider value={context as TimelineCalendarContextValue}>
        <Row row={row} rowId={row.id} rowIndex={0} items={[item]} />
      </TimelineCalendarContext.Provider>,
    );

    const positioned = screen.getByRole('button', { name: 'Task item' }).parentElement!;
    expect(positioned).toHaveClass('positioned-item', 'draggable');
    expect(positioned).toHaveAttribute('data-item-row-id', row.id);
    expect(positioned).toHaveStyle({ gridColumn: '3 / 4', gridRow: '1', top: '8px', height: '26px' });
  });
});
