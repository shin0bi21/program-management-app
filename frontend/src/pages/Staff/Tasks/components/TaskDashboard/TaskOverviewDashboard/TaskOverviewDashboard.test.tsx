import { renderWithQueryClient as render } from '../../../../../../tests/queryClientTestUtils';
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeStaffReference } from '../../../../../../tests/factories/staff';
import { makeTask } from '../../../../../../tests/factories/task';
import TaskOverviewDashboard from './TaskOverviewDashboard';
import useTaskOverviewData from './hooks/useTaskOverviewData';
import type { Task, TaskReferenceData } from '../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

vi.mock('./hooks/useTaskOverviewData', () => ({ default: vi.fn() }));
const overviewData = { tasks: [] as Task[], loading: false, error: null as string | null, retry: vi.fn() };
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
    vi.mocked(useTaskOverviewData).mockReturnValue({ ...overviewData });
  });

  it('counts open tasks and shows their categories grouped under served schedule labels', () => {
    const upcomingTask = makeTask({
      id: 'upcoming', title: 'Staff support', schedule: 'upcoming', scheduleLabel: 'Upcoming',
      startDate: '2026-08-13', dueDate: '2026-08-14',
    });
    const overdueTask = makeTask({
      id: 'overdue', title: 'Send reminder', schedule: 'overdue', scheduleLabel: 'Overdue',
      startDate: '2026-08-05', dueDate: '2026-08-06',
    });
    vi.mocked(useTaskOverviewData).mockReturnValue({ ...overviewData, tasks: [overdueTask, baseTask, upcomingTask] });
    render(<TaskOverviewDashboard {...cardProps} />);

    expect(screen.getByText('Open').nextSibling).toHaveTextContent('3');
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
    expect(within(dialog).getByText('Aug 5 – 6, 2026')).toBeInTheDocument();
  });

  it('shows an empty schedule for a staff member with no open tasks', () => {
    render(<TaskOverviewDashboard {...cardProps} />);

    fireEvent.click(screen.getByRole('button', { name: 'See Breakdown' }));

    expect(screen.getByText('No upcoming tasks.')).toBeInTheDocument();
    expect(screen.getByText('No tasks in progress.')).toBeInTheDocument();
    expect(screen.getByText('No overdue tasks.')).toBeInTheDocument();
  });

  it('retries schedule options and enables the breakdown after recovery', () => {
    const { rerender } = render(<TaskOverviewDashboard
      {...cardProps}
      taskData={{ ...taskData, data: undefined, error: new Error('Offline') }}
    />);

    const breakdown = screen.getByRole('button', { name: 'See Breakdown' });
    expect(breakdown).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(taskData.refetch).toHaveBeenCalledOnce();
    expect(overviewData.retry).not.toHaveBeenCalled();

    rerender(<TaskOverviewDashboard {...cardProps} />);

    expect(breakdown).toBeEnabled();
  });

  it('closes the breakdown and disables its action when staff selection is cleared', () => {
    const { rerender } = render(<TaskOverviewDashboard {...cardProps} />);
    fireEvent.click(screen.getByRole('button', { name: 'See Breakdown' }));

    rerender(<TaskOverviewDashboard {...cardProps} staff={null} />);

    expect(screen.getByRole('button', { name: 'See Breakdown' })).toBeDisabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
