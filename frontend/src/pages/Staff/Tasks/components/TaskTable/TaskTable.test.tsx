import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeTask } from '../../../../../tests/factories/task';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { makeTablePreferences } from '../../../../../tests/tableTestUtils';
import type { TaskFilters } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import { deleteTask, setTaskStatus } from '../../api/tasks.api';
import type { TaskModalProps } from '../TaskModal/TaskModal';
import { getTaskTableData } from './api/taskTable.api';
import TaskTable from './TaskTable';

const taskModal = vi.hoisted(() => ({ props: null as TaskModalProps | null }));

// The form and its save belong to TaskModal's own tests.
vi.mock('../TaskModal/TaskModal', () => ({
  default: (props: TaskModalProps) => {
    taskModal.props = props;
    return null;
  },
}));
vi.mock('./api/taskTable.api', () => ({ getTaskTableData: vi.fn() }));
vi.mock('../../api/tasks.api', () => ({ deleteTask: vi.fn(), setTaskStatus: vi.fn() }));

const task = makeTask();
const filters: TaskFilters = {
  search: 'Prepare', cycleIds: ['cycle-1'], staffIds: ['staff-1'], programIds: ['program-1'],
  categories: ['planning_prep'], statuses: ['open'],
};
const tableProps = {
  queryKey: ['tasks'],
  filters,
  today: '2026-08-11',
  preferences: makeTablePreferences('dueDate', true),
  canWrite: true,
  selection: { selectedTaskId: task.id, selectTask: vi.fn(), onTaskSynced: vi.fn(), removeSelectedTask: vi.fn() },
};

describe('TaskTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    taskModal.props = null;
    vi.mocked(getTaskTableData).mockResolvedValue({ rows: [task], nextCursor: null });
  });

  it('waits for restored preferences, then requests tasks with the applied filters and order', async () => {
    const { rerender } = renderWithQueryClient(<TaskTable {...tableProps} ready={false} />);
    expect(getTaskTableData).not.toHaveBeenCalled();

    rerender(<TaskTable {...tableProps} />);

    expect(await screen.findByText('Prepare workshop')).toBeInTheDocument();
    expect(getTaskTableData).toHaveBeenCalledExactlyOnceWith(
      { ...filters, sort: 'dueDate', direction: 'desc' },
      { signal: expect.any(AbortSignal) },
    );
  });

  it('marks the selected task and selects the clicked row', async () => {
    renderWithQueryClient(<TaskTable {...tableProps} />);
    const row = await screen.findByRole('row', { name: /Prepare workshop/, selected: true });

    fireEvent.click(row);

    expect(tableProps.selection.selectTask).toHaveBeenCalledExactlyOnceWith(task);
  });

  it('marks only overdue tasks red', async () => {
    vi.mocked(getTaskTableData).mockResolvedValue({
      rows: [task, makeTask({ id: 'task-2', title: 'Send reminder', schedule: 'overdue', scheduleLabel: 'Overdue' })],
      nextCursor: null,
    });
    renderWithQueryClient(<TaskTable {...tableProps} />);

    expect(await screen.findByRole('row', { name: /Send reminder/ })).toHaveClass('danger');
    expect(screen.getByRole('row', { name: /Prepare workshop/ })).not.toHaveClass('danger');
  });

  it('offers no way to add or change tasks to read-only users', async () => {
    renderWithQueryClient(<TaskTable {...tableProps} canWrite={false} />);

    await screen.findByText('Prepare workshop');
    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions for Prepare workshop' })).not.toBeInTheDocument();
  });

  it('reloads the table and overview after a task is added', async () => {
    const { overviewReloads } = await renderLoadedTable();

    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    act(() => taskModal.props!.onSaved(makeTask({ id: 'task-2' })));

    await waitFor(() => expect(getTaskTableData).toHaveBeenCalledTimes(2));
    expect(overviewReloads()).toBe(true);
  });

  it('updates the row, selection, and overview after an edit without reloading the table', async () => {
    const saved = { ...task, title: 'Updated workshop' };
    const { overviewReloads } = await renderLoadedTable();

    chooseAction('Edit');
    expect(taskModal.props!.task).toEqual(task);
    act(() => taskModal.props!.onSaved(saved));

    expect(await screen.findByRole('row', { name: /Updated workshop/ })).toBeInTheDocument();
    expect(tableProps.selection.onTaskSynced).toHaveBeenCalledExactlyOnceWith(saved);
    expect(overviewReloads()).toBe(true);
    expect(getTaskTableData).toHaveBeenCalledOnce();
  });

  it.each([
    { statuses: ['open' as const], loads: 2 },
    { statuses: [], loads: 1 },
  ])('loads a table filtered by $statuses $loads time(s) when a task closes', async ({ statuses, loads }) => {
    const closed = makeTask({ ...task, status: 'closed' });
    vi.mocked(setTaskStatus).mockResolvedValue(closed);
    const { overviewReloads } = await renderLoadedTable({ ...filters, statuses });

    chooseAction('Close task');

    await waitFor(() => expect(tableProps.selection.onTaskSynced).toHaveBeenCalledExactlyOnceWith(closed));
    expect(setTaskStatus).toHaveBeenCalledExactlyOnceWith(task.id, 'closed');
    expect(overviewReloads()).toBe(true);
    expect(getTaskTableData).toHaveBeenCalledTimes(loads);
  });

  it('reports a failed status change and leaves the task as it was', async () => {
    vi.mocked(setTaskStatus).mockRejectedValue(new Error('offline'));
    await renderLoadedTable();

    chooseAction('Close task');

    expect(await screen.findByText('Unable to update task status.')).toBeInTheDocument();
    expect(tableProps.selection.onTaskSynced).not.toHaveBeenCalled();
  });

  it('removes the row and clears its selection after a confirmed delete', async () => {
    vi.mocked(deleteTask).mockResolvedValue(undefined);
    const { overviewReloads } = await renderLoadedTable();

    chooseAction('Delete');
    expect(deleteTask).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(screen.queryByRole('row', { name: /Prepare workshop/ })).not.toBeInTheDocument());
    expect(deleteTask).toHaveBeenCalledExactlyOnceWith(task.id);
    expect(tableProps.selection.removeSelectedTask).toHaveBeenCalledExactlyOnceWith(task.id);
    expect(overviewReloads()).toBe(true);
  });

  it('keeps the row and selection when a delete fails', async () => {
    vi.mocked(deleteTask).mockRejectedValue(new Error('offline'));
    await renderLoadedTable();

    chooseAction('Delete');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Prepare workshop/ })).toBeInTheDocument();
    expect(tableProps.selection.removeSelectedTask).not.toHaveBeenCalled();
  });
});

/** Shows the loaded task to a writer, with an overview in the cache to watch for reloads. */
async function renderLoadedTable(appliedFilters = filters) {
  const { queryClient } = renderWithQueryClient(<TaskTable {...tableProps} filters={appliedFilters} />);
  queryClient.setQueryData(['tasks', 'overview'], []);
  await screen.findByRole('row', { name: /Prepare workshop/ });

  return { overviewReloads: () => queryClient.getQueryState(['tasks', 'overview'])?.isInvalidated };
}

/** Opens the task's row menu and clicks one of its actions. @example chooseAction('Edit') */
function chooseAction(label: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Actions for Prepare workshop' }));
  fireEvent.click(screen.getByRole('menuitem', { name: label }));
}
