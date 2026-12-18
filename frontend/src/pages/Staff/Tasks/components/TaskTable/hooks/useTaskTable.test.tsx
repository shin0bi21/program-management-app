import type { ComponentProps } from 'react';
import { render, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeTask } from '../../../../../../tests/factories/task';
import { renderTableCell } from '../../../../../../tests/tableTestUtils';
import type TaskActionsMenu from '../TaskActionsMenu';
import useTaskTable from './useTaskTable';

const taskActionsMenu = vi.hoisted(() => vi.fn());

vi.mock('../TaskActionsMenu', () => ({
  default: (props: ComponentProps<typeof TaskActionsMenu>) => {
    taskActionsMenu(props);
    return <div data-testid="task-actions-menu" />;
  },
}));

describe('useTaskTable', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns data columns only for read-only users', () => {
    const rendered = renderTable(false);
    const task = makeTask();

    expect(rendered.result.current.some(column => column.id === 'actions')).toBe(false);
    expect(renderTableCell(rendered.result.current.find(column => column.id === 'program')!, task)).toBe('Operations');
    expect(renderTableCell(rendered.result.current.find(column => column.id === 'startDate')!, task)).toBe('Aug 10, 2026');
    const due = rendered.result.current.find(column => column.id === 'dueDate')!;
    expect(renderTableCell(due, task)).toBe('Aug 12, 2026');
    const overdue = render(<>{renderTableCell(due, makeTask({ schedule: 'overdue', scheduleLabel: 'Overdue' }))}</>);
    expect(overdue.getByText('Overdue')).toHaveClass('label--negative');
    expect(overdue.container).toHaveTextContent('Aug 12, 2026');
    expect(renderTableCell(due, makeTask({ status: 'closed' }))).toBe('Aug 12, 2026');
  });

  it('adds the action column for writers and wires its task and action contract', () => {
    const task = makeTask();
    const rendered = renderTable(true);
    const actionColumn = rendered.result.current.find(column => column.id === 'actions')!;

    render(<>{renderTableCell(actionColumn, task)}</>);
    expect(taskActionsMenu).toHaveBeenCalledWith({
      task,
      actions: rendered.actions,
    });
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
