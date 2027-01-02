import { renderWithQueryClient as render } from '../../../../../../tests/queryClientTestUtils';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeStaffReference } from '../../../../../../tests/factories/staff';
import { makeTask } from '../../../../../../tests/factories/task';
import TaskOverviewDashboard from './TaskOverviewDashboard';
import { getAssignedTasks } from '../../../api/tasks.api';
import type { TaskReferenceData } from '../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

vi.mock('../../../api/tasks.api', () => ({ getAssignedTasks: vi.fn() }));

const staff = makeStaffReference();
const schedules: TaskReferenceData['schedules'] = [
  { id: 'upcoming', name: 'Upcoming' },
  { id: 'in_progress', name: 'In Progress' },
  { id: 'overdue', name: 'Overdue' },
];
const taskData = { data: { categories: [], statuses: [], schedules }, isLoading: false, error: null, refetch: vi.fn() };
const cardProps = { queryKey: ['tasks'], staff, taskData };
const baseTask = makeTask();

describe('TaskOverviewDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAssignedTasks).mockResolvedValue([]);
  });

  it('asks for a staff member before loading tasks', () => {
    render(<TaskOverviewDashboard {...cardProps} staff={null} />);

    expect(screen.getByText('Select a staff member to view their tasks.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See Breakdown' })).toBeDisabled();
    expect(getAssignedTasks).not.toHaveBeenCalled();
  });

  it('recovers from a failed task request', async () => {
    vi.mocked(getAssignedTasks).mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce([baseTask]);
    render(<TaskOverviewDashboard {...cardProps} />);
    expect(await screen.findByText('Task overview unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(screen.getByText('Open').nextSibling).toHaveTextContent('1'));
    expect(screen.queryByText('Task overview unavailable')).not.toBeInTheDocument();
    expect(taskData.refetch).not.toHaveBeenCalled();
  });

  it('retries schedule options and enables the breakdown after recovery', async () => {
    const { rerender } = render(<TaskOverviewDashboard
      {...cardProps}
      taskData={{ ...taskData, data: undefined, error: new Error('Offline') }}
    />);

    const retry = await screen.findByRole('button', { name: 'Retry' });
    const breakdown = screen.getByRole('button', { name: 'See Breakdown' });
    expect(breakdown).toBeDisabled();
    fireEvent.click(retry);
    expect(taskData.refetch).toHaveBeenCalledOnce();
    expect(getAssignedTasks).toHaveBeenCalledOnce();

    rerender(<TaskOverviewDashboard {...cardProps} />);

    expect(breakdown).toBeEnabled();
  });

  it('shows an empty schedule for a staff member with no open tasks', async () => {
    render(<TaskOverviewDashboard {...cardProps} />);
    await screen.findByText('Open');

    fireEvent.click(screen.getByRole('button', { name: 'See Breakdown' }));

    expect(screen.getByText('No upcoming tasks.')).toBeInTheDocument();
    expect(screen.getByText('No tasks in progress.')).toBeInTheDocument();
    expect(screen.getByText('No overdue tasks.')).toBeInTheDocument();
  });

  it('counts the selected staff member’s open tasks and groups them under served schedule labels', async () => {
    const upcomingTask = makeTask({
      id: 'upcoming', title: 'Staff support', schedule: 'upcoming', scheduleLabel: 'Upcoming',
      startDate: '2026-08-13', dueDate: '2026-08-14',
    });
    const overdueTask = makeTask({
      id: 'overdue', title: 'Send reminder', schedule: 'overdue', scheduleLabel: 'Overdue',
      startDate: '2026-08-05', dueDate: '2026-08-06',
    });
    vi.mocked(getAssignedTasks).mockResolvedValue([overdueTask, baseTask, upcomingTask]);
    render(<TaskOverviewDashboard {...cardProps} />);

    expect((await screen.findByText('Open')).nextSibling).toHaveTextContent('3');
    expect(getAssignedTasks).toHaveBeenCalledWith('staff-1', { signal: expect.any(AbortSignal) });
    expect(screen.getByText('Upcoming').nextSibling).toHaveTextContent('1');
    expect(screen.getByText('In Progress').nextSibling).toHaveTextContent('1');
    expect(screen.getByText('Overdue').nextSibling).toHaveTextContent('1');

    fireEvent.click(screen.getByRole('button', { name: 'See Breakdown' }));

    const dialog = screen.getByRole('dialog', { name: 'Zoe Wilson' });
    const summary = within(dialog).getByLabelText('Task summary');
    expect(within(summary).getByText('Open').nextSibling).toHaveTextContent('3');
    for (const [task, name] of [[overdueTask, 'Overdue'], [baseTask, 'In Progress'], [upcomingTask, 'Upcoming']] as const) {
      const group = within(dialog).getByRole('region', { name });
      const item = within(group).getByRole('listitem');
      expect(item).toHaveTextContent(task.title);
      expect(item).toHaveTextContent(task.categoryLabel);
    }
    expect(within(dialog).getByText('Aug 5 – 6')).toBeInTheDocument();
  });

  it('closes the breakdown and disables its action when staff selection is cleared', async () => {
    const { rerender } = render(<TaskOverviewDashboard {...cardProps} />);
    await screen.findByText('Open');
    fireEvent.click(screen.getByRole('button', { name: 'See Breakdown' }));

    rerender(<TaskOverviewDashboard {...cardProps} staff={null} />);

    expect(screen.getByRole('button', { name: 'See Breakdown' })).toBeDisabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getAssignedTasks).toHaveBeenCalledOnce();
  });
});
