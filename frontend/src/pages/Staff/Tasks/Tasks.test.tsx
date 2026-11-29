import type { ComponentProps } from 'react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PageContainer from '../../../common/components/PageContainer/PageContainer';

import { AuthContext, type AuthContextValue } from '../../../auth/authContext';
import {
  getCycleReferences,
  getProgramReferences,
  getStaffReferences,
  type StaffReference,
} from '../../../common/features/referenceData/referenceData.api';
import { getPreference, setPreference } from '../../../common/features/Preferences/api/preferences.api';
import { makeTask } from '../../../tests/factories/task';
import { makeHoursItem } from '../../../tests/factories/hours';
import { renderWithQueryClient } from '../../../tests/queryClientTestUtils';
import { setHours } from '../Hours/api/hours.api';
import type HoursModal from '../Hours/components/HoursModal/HoursModal';
import Tasks from './Tasks';
import type TaskCalendar from './components/TaskCalendar/TaskCalendar';
import type TaskTable from './components/TaskTable/TaskTable';
import type TaskModal from './components/TaskModal/TaskModal';
import type TaskOverviewDashboardCard from './components/TaskDashboard/TaskOverviewDashboardCard/TaskOverviewDashboardCard';
import type TaskHoursLoggedDashboardCard from './components/TaskDashboard/TaskHoursLoggedDashboardCard/TaskHoursLoggedDashboardCard';
import { deleteTask, getTaskReferenceData, updateTaskState } from './api/tasks.api';
import type { SavedTaskPreferences } from './hooks/preferences/useTaskPreferences';

// Observe the public controls while retaining the real container's rendering and readiness behavior.
vi.mock('../../../common/components/PageContainer/PageContainer', async importOriginal => {
  const original = await importOriginal<typeof import('../../../common/components/PageContainer/PageContainer')>();
  return { default: vi.fn(original.default) };
});

const children = vi.hoisted(() => ({
  calendar: null as ComponentProps<typeof TaskCalendar> | null,
  table: null as ComponentProps<typeof TaskTable> | null,
  taskModal: null as ComponentProps<typeof TaskModal> | null,
  overview: null as ComponentProps<typeof TaskOverviewDashboardCard> | null,
  hoursCard: null as ComponentProps<typeof TaskHoursLoggedDashboardCard> | null,
  hoursModal: null as ComponentProps<typeof HoursModal> | null,
}));

// Observe route inputs and invoke child events without implementing child behavior.
vi.mock('./components/TaskCalendar/TaskCalendar', () => ({
  default: (props: ComponentProps<typeof TaskCalendar>) => {
    children.calendar = props;
    return <div data-testid="task-calendar" />;
  },
}));
vi.mock('./components/TaskTable/TaskTable', () => ({
  default: (props: ComponentProps<typeof TaskTable>) => {
    children.table = props;
    return <div data-testid="task-table" />;
  },
}));
vi.mock('./components/TaskModal/TaskModal', () => ({
  default: (props: ComponentProps<typeof TaskModal>) => {
    children.taskModal = props;
    return <div role="dialog" aria-label="Task editor" />;
  },
}));
vi.mock('./components/TaskDashboard/TaskOverviewDashboardCard/TaskOverviewDashboardCard', () => ({
  default: (props: ComponentProps<typeof TaskOverviewDashboardCard>) => {
    children.overview = props;
    return null;
  },
}));
vi.mock('./components/TaskDashboard/TaskHoursLoggedDashboardCard/TaskHoursLoggedDashboardCard', () => ({
  default: (props: ComponentProps<typeof TaskHoursLoggedDashboardCard>) => {
    children.hoursCard = props;
    return null;
  },
}));
vi.mock('../Hours/components/HoursModal/HoursModal', () => ({
  default: (props: ComponentProps<typeof HoursModal>) => {
    children.hoursModal = props;
    return <div role="dialog" aria-label="Log Hours" />;
  },
}));
vi.mock('./components/TaskTable/hooks/useTaskTable', () => ({
  default: () => ({ columns: [] }),
}));
vi.mock('./api/tasks.api', () => ({
  getOpenTasks: vi.fn(), getTaskReferenceData: vi.fn(), setTask: vi.fn(),
  updateTaskPlacement: vi.fn(), updateTaskState: vi.fn(), deleteTask: vi.fn(),
}));
vi.mock('../Hours/api/hours.api', () => ({ setHours: vi.fn() }));
vi.mock('../../../common/features/Preferences/api/preferences.api', () => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
vi.mock('../../../common/features/referenceData/referenceData.api', () => ({
  getCycleReferences: vi.fn(), getProgramReferences: vi.fn(), getStaffReferences: vi.fn(),
}));

const preferenceState: { value: Partial<SavedTaskPreferences> } = { value: {} };
const staffMember: StaffReference = {
  id: 'staff-1', firstName: 'Zoe', lastName: 'Wilson', name: 'Zoe Wilson', role: 'staff', writable: true,
};
const coworker: StaffReference = {
  id: 'staff-2', firstName: 'Alex', lastName: 'Smith', name: 'Alex Smith', role: 'staff', writable: false,
};
const task = makeTask();
const auth: AuthContextValue = {
  isAuthenticated: true, loading: false, role: 'staff',
  permissions: ['read:tasks', 'write:tasks', 'read:programs'], login: vi.fn(), logout: vi.fn(),
};

describe('Tasks', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    Object.assign(children, {
      calendar: null, table: null, taskModal: null, overview: null,
      hoursCard: null, hoursModal: null,
    });
    preferenceState.value = { view: 'table' };
    vi.mocked(getPreference).mockImplementation(async () => preferenceState.value);
    vi.mocked(setPreference).mockImplementation(async (_key, value) => value);
    vi.mocked(getCycleReferences).mockResolvedValue([{
      id: 'cycle-1', title: 'Long cycle', startsOn: '2025-01-01', endsOn: '2027-12-31', state: 'active',
    }]);
    vi.mocked(getStaffReferences).mockResolvedValue([staffMember]);
    vi.mocked(getProgramReferences).mockResolvedValue([]);
    vi.mocked(getTaskReferenceData).mockResolvedValue({
      categories: [{ id: 'planning_prep', name: 'Planning / Prep' }],
      statuses: [{ id: 'in_progress', name: 'In Progress' }],
    });
    vi.mocked(deleteTask).mockResolvedValue();
  });

  // Entry and readiness.
  it('loads shared references for task-only readers without program permissions', async () => {
    preferenceState.value.view = 'calendar';
    const restrictedAuth: AuthContextValue = { ...auth, permissions: ['read:tasks'] };
    renderTasks(restrictedAuth);

    await screen.findByTestId('task-calendar');
    expect(children.calendar?.canWrite).toBe(false);
    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument();
  });

  it.each(['empty', 'failed'])('does not mount unbounded views when cycles are %s', async state => {
    if (state === 'empty') vi.mocked(getCycleReferences).mockResolvedValue([]);
    else vi.mocked(getCycleReferences).mockRejectedValue(new Error('Cycle request failed'));
    renderTasks();

    expect(await screen.findByText(state === 'empty' ? 'No cycles available.' : 'Cycles unavailable.')).toBeInTheDocument();
    if (state === 'failed') expect(screen.getByText('Unable to load cycles.')).toBeInTheDocument();
    expect(screen.queryByTestId('task-table')).not.toBeInTheDocument();
    expect(screen.queryByTestId('task-calendar')).not.toBeInTheDocument();
  });

  // Controls and views.
  it('shares applied filters across views and updates search on the active calendar', async () => {
    vi.mocked(getStaffReferences).mockResolvedValue([staffMember, coworker]);
    renderTasks();
    await screen.findByTestId('task-table');

    act(() => {
      pageControls().filters!.apply({ staffIds: [coworker.id] });
      pageControls().search!.apply('workshop');
    });
    const applied = { staffIds: [coworker.id], search: 'workshop' };
    await waitFor(() => expect(children.table?.filters).toMatchObject(applied));
    act(() => pageControls().setView!('calendar'));

    await screen.findByTestId('task-calendar');
    expect(children.calendar?.filters).toMatchObject(applied);

    act(() => pageControls().search!.apply('missing'));

    await waitFor(() => expect(children.calendar?.filters).toMatchObject({
      ...applied, search: 'missing',
    }));
  });

  // Selection and coordination.
  it('supplies the clicked coworker as shared staff context', async () => {
    vi.mocked(getStaffReferences).mockResolvedValue([staffMember, coworker]);
    renderTasks();
    await screen.findByTestId('task-table');

    act(() => children.table!.selection.selectTask(makeTask({ staffId: coworker.id, writable: false })));

    expect(children.overview?.staff?.id).toBe(coworker.id);
  });

  // Commands and dialogs.
  it('opens Add when staff and task options are unavailable', async () => {
    vi.mocked(getStaffReferences).mockResolvedValue([]);
    vi.mocked(getTaskReferenceData).mockRejectedValue(new Error('Options unavailable'));
    renderTasks();

    fireEvent.click(await screen.findByRole('button', { name: '+ Add' }));

    expect(screen.getByRole('dialog', { name: 'Task editor' })).toBeInTheDocument();
    expect(children.taskModal?.target).toEqual({ mode: 'add', context: {} });
  });

  it('updates the mounted calendar after a task is saved or deleted', async () => {
    preferenceState.value.view = 'calendar';
    const completedTask = makeTask({ state: 'completed' });
    vi.mocked(updateTaskState).mockResolvedValue(completedTask);
    renderTasks();
    await screen.findByTestId('task-calendar');
    const calendar = children.calendar!;
    const upsert = vi.fn();
    const remove = vi.fn();
    calendar.calendarCacheRef.current = { upsert, remove };

    await act(async () => calendar.actions.setState(task, 'completed'));
    expect(upsert).toHaveBeenCalledWith(completedTask);

    act(() => calendar.actions.delete(completedTask));
    const confirmation = screen.getByRole('dialog', { name: 'Delete Task' });
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(remove).toHaveBeenCalledWith(task.id));
  });

  it('keeps the hours target current after completion and preserves selection when closed', async () => {
    const completedTask = makeTask({ state: 'completed', status: 'completed' });
    vi.mocked(setHours).mockResolvedValue({ ...makeHoursItem(), updatedTasks: [completedTask] });
    renderTasks();
    await screen.findByTestId('task-table');
    act(() => children.table!.selection.selectTask(task));
    act(() => children.hoursCard!.onLogHours!());
    const input = { type: 'task' as const, staffId: task.staffId, taskId: task.id,
      date: task.startDate, hours: 1, note: 'Done' };

    await act(async () => children.hoursModal!.onSave(input, true));

    expect(children.hoursModal?.target).toEqual({ mode: 'task', task: completedTask });
    expect(screen.getByRole('dialog', { name: 'Log Hours' })).toBeInTheDocument();

    act(() => children.hoursModal!.onClose());
    expect(children.table?.selection.selectedTaskId).toBe(task.id);
    expect(screen.queryByRole('dialog', { name: 'Log Hours' })).not.toBeInTheDocument();

    act(() => children.table!.selection.selectTask(makeTask({ id: 'task-2', title: 'Next task' })));
    expect(screen.queryByRole('dialog', { name: 'Log Hours' })).not.toBeInTheDocument();
  });
});

/** Opens Tasks with real page controls and an isolated query cache.
 * @param authValue - Account permissions used by the scenario.
 * @example renderTasks() // opens Tasks as the default staff member
 */
function renderTasks(authValue: AuthContextValue = auth) {
  return renderWithQueryClient(
    <MemoryRouter><AuthContext.Provider value={authValue}><Tasks /></AuthContext.Provider></MemoryRouter>,
  );
}

/** Returns the latest page controls supplied to the real PageContainer.
 * Requires the route to have rendered its container.
 * @example pageControls().search?.appliedValue // current domain search text
 */
function pageControls() {
  return vi.mocked(PageContainer).mock.lastCall![0].controls!;
}
