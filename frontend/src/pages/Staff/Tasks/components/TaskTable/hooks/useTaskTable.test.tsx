import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeTask } from '../../../../../../tests/factories/task';
import { renderTableCell } from '../../../../../../tests/tableTestUtils';
import useTaskTable from './useTaskTable';

describe('useTaskTable', () => {
  it('returns data columns only for read-only users', () => {
    const rendered = renderTable(false);
    const task = makeTask();

    expect(rendered.result.current.some(column => column.id === 'actions')).toBe(false);
    expect(renderTableCell(rendered.result.current.find(column => column.id === 'program')!, task)).toBe('Operations');
    expect(renderTableCell(rendered.result.current.find(column => column.id === 'startDate')!, task)).toBe('Aug 10, 2026');
    const due = rendered.result.current.find(column => column.id === 'dueDate')!;
    expect(renderTableCell(due, task)).toBe('Aug 12, 2026');
    const overdue = render(<>{renderTableCell(due, makeTask({ schedule: 'overdue', scheduleLabel: 'Overdue' }))}</>);
    expect(overdue.getByText('Overdue')).toHaveClass('text-danger');
    expect(overdue.container).toHaveTextContent('Aug 12, 2026');
    expect(renderTableCell(due, makeTask({ status: 'closed' }))).toBe('Aug 12, 2026');
  });

  it('adds the row actions for writers', () => {
    const task = makeTask();
    const rendered = renderTable(true);
    const actionColumn = rendered.result.current.find(column => column.id === 'actions')!;

    render(<>{renderTableCell(actionColumn, task)}</>);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Prepare workshop' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    expect(rendered.actions.edit).toHaveBeenCalledWith(task);
  });
});

function renderTable(canWrite: boolean) {
  const actions = {
    setStatus: vi.fn().mockResolvedValue(undefined),
    edit: vi.fn(),
    delete: vi.fn(),
  };
  const rendered = renderHook(() => useTaskTable({
    canWrite,
    actions,
  }));
  return { ...rendered, actions };
}
