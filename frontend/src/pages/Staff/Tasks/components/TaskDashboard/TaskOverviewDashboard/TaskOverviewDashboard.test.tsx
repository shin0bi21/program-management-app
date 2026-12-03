import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeTask } from '../../../../../../tests/factories/task';
import type { Task } from '../../../types';
import TaskOverviewDashboard from './TaskOverviewDashboard';
import useTaskOverviewData from './hooks/useTaskOverviewData';

vi.mock('./hooks/useTaskOverviewData', () => ({ default: vi.fn() }));
const overviewData = { tasks: [] as Task[], loading: false, error: null as string | null, retry: vi.fn() };
const staff = { id: 'staff-1', firstName: 'Zoe', lastName: 'Wilson', name: 'Zoe Wilson', role: 'staff', writable: true };
const cardProps = { queryKey: ['tasks'], staff };
const baseTask = makeTask();

describe('TaskOverviewDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useTaskOverviewData).mockReturnValue({ ...overviewData });
  });

  it('keeps an unselected shell and disables the report without staff context', () => {
    render(<TaskOverviewDashboard
      {...cardProps}
      staff={null}
    />);

    expect(useTaskOverviewData).toHaveBeenCalledWith(cardProps.queryKey, null);
    expect(screen.getByText('Select a staff member to view their tasks.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See Breakdown' })).toBeDisabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows open task counts and preserves server order for tasks with the same due date', () => {
    const tasks = [
      { ...baseTask, id: 'overdue', title: 'Overdue', dueDate: '2026-08-09', status: 'overdue' as const, statusLabel: 'Overdue' },
      { ...baseTask, id: 'workshop', title: 'Prepare workshop', dueDate: '2026-08-12' },
      {
        ...baseTask, id: 'upcoming', title: 'Future workshop', startDate: '2026-08-13', dueDate: '2026-08-14',
        status: 'upcoming' as const, statusLabel: 'Upcoming',
      },
      { ...baseTask, id: 'follow-up', title: 'follow up with staff', dueDate: '2026-08-12' },
      {
        ...baseTask, id: 'closed', title: 'Closed', dueDate: '2026-08-01',
        state: 'completed' as const, status: 'completed' as const, statusLabel: 'Completed',
      },
    ];
    vi.mocked(useTaskOverviewData).mockReturnValue({ ...overviewData, tasks });
    render(<TaskOverviewDashboard {...cardProps} />);
    expect(useTaskOverviewData).toHaveBeenCalledWith(cardProps.queryKey, staff.id);

    expect(screen.getByText('Assigned').nextSibling).toHaveTextContent('4');
    expect(screen.getByText('Upcoming').nextSibling).toHaveTextContent('1');
    expect(screen.getByText('In Progress').nextSibling).toHaveTextContent('2');
    expect(screen.getByText('Overdue').nextSibling).toHaveTextContent('1');
    fireEvent.click(screen.getByRole('button', { name: 'See Breakdown' }));

    const dialog = screen.getByRole('dialog', { name: 'Zoe Wilson' });
    expect(within(dialog).getByText('Assigned').nextSibling).toHaveTextContent('4');
    expect(within(dialog).queryByText('Closed')).not.toBeInTheDocument();
    const inProgressSection = within(dialog).getByRole('heading', { name: 'In Progress' }).closest('section')!;
    const overdueSection = within(dialog).getByRole('heading', { name: 'Overdue' }).closest('section')!;
    const upcomingSection = within(dialog).getByRole('heading', { name: 'Upcoming' }).closest('section')!;
    expect(within(inProgressSection).getAllByRole('listitem').map(item => item.textContent)).toEqual([
      'Prepare workshopAug 12', 'follow up with staffAug 12',
    ]);
    expect(within(overdueSection).getAllByRole('listitem').map(item => item.textContent)).toEqual(['OverdueAug 9']);
    expect(within(upcomingSection).getAllByRole('listitem').map(item => item.textContent)).toEqual(['Future workshopAug 14']);
  });

  it('disables the report when its query fails and retries the overview', () => {
    const { rerender } = render(<TaskOverviewDashboard {...cardProps} />);

    vi.mocked(useTaskOverviewData).mockReturnValue({ ...overviewData, error: 'Unable to load task overview.' });
    rerender(<TaskOverviewDashboard {...cardProps} />);

    expect(screen.getByText('Task overview unavailable')).toBeInTheDocument();
    expect(screen.getByText('Assigned')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See Breakdown' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(overviewData.retry).toHaveBeenCalledOnce();
  });

  it('disables the old report and closes it while the staff member changes', () => {
    vi.mocked(useTaskOverviewData).mockReturnValue({ ...overviewData, tasks: [baseTask] });
    const { rerender } = render(<TaskOverviewDashboard {...cardProps} />);
    fireEvent.click(screen.getByRole('button', { name: 'See Breakdown' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    vi.mocked(useTaskOverviewData).mockReturnValue({ ...overviewData, loading: true });
    rerender(<TaskOverviewDashboard
      {...cardProps}
      staff={{ ...staff, id: 'staff-2', name: 'Alex Smith' }}
    />);
    for (const label of ['Assigned', 'Upcoming', 'In Progress', 'Overdue']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'See Breakdown' })).toBeDisabled();
    expect(screen.queryByText('Prepare workshop')).not.toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    vi.mocked(useTaskOverviewData).mockReturnValue({ ...overviewData });
    rerender(<TaskOverviewDashboard
      {...cardProps}
      staff={{ ...staff, id: 'staff-2', name: 'Alex Smith' }}
    />);
    expect(screen.getByRole('button', { name: 'See Breakdown' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
