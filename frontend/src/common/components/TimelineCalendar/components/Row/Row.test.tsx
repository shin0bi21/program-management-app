import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TimelineCalendarContext } from '../../calendarContext';
import { makeCalendarContext, makeCalendarItem } from '../../calendarTestUtils';
import type { CalendarPeriod } from '../../types';
import Row from './Row';

const period: CalendarPeriod = {
  key: '2026-08-19',
  start: '2026-08-19',
  end: '2026-08-20',
};

describe('Row', () => {
  it.each([
    ['2026-08-18', '2026-08-19', true, false],
    ['2026-08-19', '2026-08-20', false, true],
    ['2026-08-18', '2026-08-20', true, true],
    ['2026-08-19', '2026-08-19', false, false],
  ] as const)('marks clipped edges for %s through %s', (start, end, before, after) => {
    const row = { id: 'staff-1' };
    const record = { id: 'task-1' };
    const context = makeCalendarContext({
      periods: [period],
      renderRow: () => 'Staff member',
      getItem: ({ id }) => makeCalendarItem({ id, start, end, ariaLabel: 'Task item' }),
    });

    render(
      <TimelineCalendarContext.Provider value={context}>
        <Row row={row} records={[record]} selected={false} selectedItemId={null} />
      </TimelineCalendarContext.Provider>,
    );

    const positioned = screen.getByRole('button', { name: 'Task item' }).parentElement!;
    expect(positioned.classList.contains('continues-before')).toBe(before);
    expect(positioned.classList.contains('continues-after')).toBe(after);
  });

  it('binds selection and activation callbacks to the original row and record', () => {
    const onItemActivate = vi.fn();
    const onRowSelect = vi.fn();
    const record = { id: 'task-1' };
    const item = makeCalendarItem({ id: record.id, start: period.key, end: period.key, ariaLabel: 'Prepare workshop' });
    const context = makeCalendarContext({
      periods: [period],
      renderRow: () => 'Staff member',
      rowSelectable: true,
      getItem: () => item,
    });
    Object.assign(context.stateRef.current, { onRowSelect, onItemActivate });

    render(
      <TimelineCalendarContext.Provider value={context}>
        <Row row={{ id: 'staff-1' }} records={[record]} selected={false} selectedItemId={null} />
      </TimelineCalendarContext.Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Prepare workshop' }));

    expect(onRowSelect).toHaveBeenCalledWith({ id: 'staff-1' }, 'item');
    expect(onItemActivate).toHaveBeenCalledWith({
      row: { id: 'staff-1' },
      record,
      item,
    });
  });

  it('positions draggable items directly inside the row item layer', () => {
    const record = { id: 'task-1' };
    const row = { id: 'staff-1' };
    const context = makeCalendarContext({
      periods: [period],
      renderRow: () => 'Staff member',
      getItem: ({ id }) => makeCalendarItem({ id, start: period.key, end: period.key, ariaLabel: 'Task item', draggable: true }),
    });

    render(
      <TimelineCalendarContext.Provider value={context}>
        <Row row={row} records={[record]} selected={false} selectedItemId={null} />
      </TimelineCalendarContext.Provider>,
    );

    const positioned = screen.getByRole('button', { name: 'Task item' }).parentElement!;
    expect(positioned).toHaveClass('positioned-item', 'draggable');
    expect(positioned).toHaveAttribute('data-item-row-id', row.id);
    expect(positioned).toHaveStyle({ gridColumn: '3 / 4', gridRow: '1', top: '8px', height: '26px' });
  });
});
