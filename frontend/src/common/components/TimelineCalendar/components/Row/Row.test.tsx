import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CalendarItem, CalendarPeriod } from '../../types';
import Row from './Row';

const period: CalendarPeriod = {
  key: '2026-08-19',
  start: '2026-08-19',
  end: '2026-08-20',
};

const item: CalendarItem = {
  id: 'task-1',
  start: period.key,
  end: period.key,
  ariaLabel: 'Task item',
  summary: 'Task item',
  details: [],
};

const periodProps = {
  periods: [period],
  gridColumns: '150px 0px 150px',
  leadingPeriodWidth: 0,
  rowSelectable: false,
  cellsActivatable: false,
  renderRow: () => 'Staff member',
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

    render(
      <Row
        {...periodProps}
        row={row}
        records={[record]}
        selected={false}
        selectedItemId={null}
        getItem={() => ({ ...item, start, end })}
      />,
    );

    const positioned = screen.getByRole('button', { name: 'Task item' }).parentElement!;
    expect(positioned.classList.contains('continues-before')).toBe(before);
    expect(positioned.classList.contains('continues-after')).toBe(after);
  });

  it('binds selection and activation callbacks to the original row and record', () => {
    const onItemActivate = vi.fn();
    const onRowSelect = vi.fn();
    const record = { id: 'task-1' };

    render(
      <Row
        {...periodProps}
        row={{ id: 'staff-1' }}
        records={[record]}
        selected={false}
        selectedItemId={null}
        getItem={() => item}
        onRowSelect={onRowSelect}
        onItemActivate={onItemActivate}
        rowSelectable
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Task item' }));

    expect(onRowSelect).toHaveBeenCalledWith({ id: 'staff-1' }, 'item');
    expect(onItemActivate).toHaveBeenCalledWith({
      row: { id: 'staff-1' },
      record,
      item,
    });
  });

  it('activates an item without selecting its row again when the row is already selected', () => {
    const onItemActivate = vi.fn();
    const onRowSelect = vi.fn();

    render(
      <Row
        {...periodProps}
        row={{ id: 'staff-1' }}
        records={[{ id: 'task-1' }]}
        selected
        selectedItemId={null}
        getItem={() => item}
        onRowSelect={onRowSelect}
        onItemActivate={onItemActivate}
        rowSelectable
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Task item' }));

    expect(onRowSelect).not.toHaveBeenCalled();
    expect(onItemActivate).toHaveBeenCalledOnce();
  });

  it('positions draggable items directly inside the row item layer', () => {
    const record = { id: 'task-1' };
    const row = { id: 'staff-1' };

    render(
      <Row
        {...periodProps}
        row={row}
        records={[record]}
        selected={false}
        selectedItemId={null}
        getItem={() => ({ ...item, draggable: true })}
      />,
    );

    const positioned = screen.getByRole('button', { name: 'Task item' }).parentElement!;
    expect(positioned).toHaveClass('positioned-item', 'draggable');
    expect(positioned).toHaveAttribute('data-item-id', record.id);
    expect(positioned).toHaveStyle({ gridColumn: '3 / 4', gridRow: '1', top: '8px', height: '26px' });
  });
});
