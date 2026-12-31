import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeTask } from '../../../../../tests/factories/task';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { makeTablePreferences } from '../../../../../tests/tableTestUtils';
import type { TaskFilters } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import { getTaskTableData } from './api/taskTable.api';
import TaskTable from './TaskTable';

vi.mock('./api/taskTable.api', () => ({ getTaskTableData: vi.fn() }));

const task = makeTask();
const filters: TaskFilters = {
  search: 'Prepare', cycleIds: ['cycle-1'], staffIds: ['staff-1'], programIds: ['program-1'],
  categories: ['planning_prep'], statuses: ['open'],
};
const tableProps = {
  queryKey: ['tasks', 'table'],
  filters,
  today: '2026-08-11',
  preferences: makeTablePreferences('dueDate', true),
  canWrite: false,
  actions: { setStatus: vi.fn(), edit: vi.fn(), delete: vi.fn() },
  selection: { selectedTaskId: task.id, selectTask: vi.fn() },
};

describe('TaskTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
});
