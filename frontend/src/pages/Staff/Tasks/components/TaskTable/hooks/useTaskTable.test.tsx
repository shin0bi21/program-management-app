import { render, renderHook } from '@testing-library/react';
import type { CellContext, ColumnDef } from '@tanstack/react-table';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Task } from '../../../types';
import { makeTask } from '../../../../../../tests/factories/task';
import type TaskActionsMenu from '../TaskActionsMenu';
import useTaskTable from './useTaskTable';

const taskActionsMenu = vi.hoisted(() => vi.fn());

vi.mock('../TaskActionsMenu', () => ({
  default: (props: ComponentProps<typeof TaskActionsMenu>) => {
    taskActionsMenu(props);
    return <div data-testid="task-actions-menu" />;
  },
}));

function renderTable(canWrite: boolean) {
  const actions = {
    setState: vi.fn().mockResolvedValue(undefined),
    edit: vi.fn(),
    delete: vi.fn(),
  };
  const rendered = renderHook(() => useTaskTable({
    canWrite,
    actions,
  }));
  return { ...rendered, actions };
}

function renderCell(column: ColumnDef<Task>, task: Task) {
  if (typeof column.cell === 'function') {
    return column.cell({ row: { original: task } } as CellContext<Task, unknown>);
  }
  if ('accessorFn' in column && column.accessorFn) return column.accessorFn(task, 0);
  throw new Error(`Column ${column.id} has no value accessor or cell renderer`);
}

describe('useTaskTable', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns data columns only for read-only users', () => {
    const rendered = renderTable(false);
    const task = makeTask();

    expect(rendered.result.current.some(column => column.id === 'actions')).toBe(false);
    expect(renderCell(rendered.result.current.find(column => column.id === 'program')!, task)).toBe('Operations');
    expect(renderCell(rendered.result.current.find(column => column.id === 'startDate')!, task)).toBe('Aug 10, 2026');
    const due = rendered.result.current.find(column => column.id === 'dueDate')!;
    expect(renderCell(due, task)).toBe('Aug 12, 2026');
    const overdue = render(<>{renderCell(due, makeTask({ schedule: 'overdue' }))}</>);
    expect(overdue.getByText('Overdue')).toHaveClass('label--negative');
    expect(overdue.container).toHaveTextContent('Aug 12, 2026');
    expect(renderCell(due, makeTask({ state: 'closed' }))).toBe('Aug 12, 2026');
  });

  it('adds the action column for writers and wires its task and action contract', () => {
    const task = makeTask();
    const rendered = renderTable(true);
    const actionColumn = rendered.result.current.find(column => column.id === 'actions')!;

    render(<>{renderCell(actionColumn, task)}</>);
    expect(taskActionsMenu).toHaveBeenCalledWith({
      task,
      actions: rendered.actions,
    });
  });
});
