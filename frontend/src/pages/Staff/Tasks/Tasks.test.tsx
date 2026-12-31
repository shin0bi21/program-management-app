import type { ComponentProps } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PageContainer from '../../../common/components/PageContainer/PageContainer';

import {
  getCycleReferences,
  getProgramReferences,
  getStaffReferences,
} from '../../../common/features/referenceData/api/referenceData.api';
import { getPreference, setPreference } from '../../../common/features/Preferences/account/api/preferences.api';
import { makeCycle } from '../../../tests/factories/cycle';
import { makeStaffReference } from '../../../tests/factories/staff';
import { makeTask } from '../../../tests/factories/task';
import { renderWithQueryClient } from '../../../tests/queryClientTestUtils';
import Tasks from './Tasks';
import type TaskCalendar from './components/TaskCalendar/TaskCalendar';
import type TaskTable from './components/TaskTable/TaskTable';
import type TaskOverviewDashboard from './components/TaskDashboard/TaskOverviewDashboard/TaskOverviewDashboard';
import { getTaskReferenceData, setTask } from './api/tasks.api';
import type { PreferenceValue } from '../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';

// Observe the public preferences while retaining the real container's rendering and readiness behavior.
vi.mock('../../../common/components/PageContainer/PageContainer', async importOriginal => {
  const original = await importOriginal<typeof import('../../../common/components/PageContainer/PageContainer')>();
  return { default: vi.fn(original.default) };
});

const children = vi.hoisted(() => ({
  calendar: null as ComponentProps<typeof TaskCalendar> | null,
  table: null as ComponentProps<typeof TaskTable> | null,
  overview: null as ComponentProps<typeof TaskOverviewDashboard> | null,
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
vi.mock('./components/TaskDashboard/TaskOverviewDashboard/TaskOverviewDashboard', () => ({
  default: (props: ComponentProps<typeof TaskOverviewDashboard>) => {
    children.overview = props;
    return null;
  },
}));
vi.mock('./api/tasks.api', () => ({
  getTaskReferenceData: vi.fn(), setTask: vi.fn(),
  setTaskStatus: vi.fn(), deleteTask: vi.fn(),
}));
vi.mock('../../../common/features/Preferences/account/api/preferences.api', () => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
vi.mock('../../../common/features/referenceData/api/referenceData.api', () => ({
  getCycleReferences: vi.fn(), getProgramReferences: vi.fn(), getStaffReferences: vi.fn(),
}));
vi.mock('../../../auth/session', () => ({ useAuth: () => currentAuth }));

const preferenceState: { value: PreferenceValue | null } = { value: null };
const staffMember = makeStaffReference();
const coworker = makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Smith', writable: false });
const task = makeTask();
const auth = {
  user: { id: staffMember.id }, role: 'staff',
  permissions: ['read:tasks', 'write:tasks', 'read:programs'],
};
let currentAuth = auth;

describe('Tasks', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    Object.assign(children, {
      calendar: null, table: null, overview: null,
    });
    preferenceState.value = null;
    localStorage.setItem(`device-preferences:v1:${staffMember.id}:view:task-preferences`, JSON.stringify({ view: 'table' }));
    vi.mocked(getPreference).mockImplementation(async () => preferenceState.value);
    vi.mocked(setPreference).mockImplementation(async (_key, value) => value);
    vi.mocked(getCycleReferences).mockResolvedValue([
      makeCycle({ startsOn: '2025-01-01', endsOn: '2027-12-31' }),
    ]);
    vi.mocked(getStaffReferences).mockResolvedValue([staffMember]);
    vi.mocked(getProgramReferences).mockResolvedValue([]);
    vi.mocked(getTaskReferenceData).mockResolvedValue({
      categories: [{ id: 'planning_prep', name: 'Planning / Prep' }],
      statuses: [{ id: 'open', name: 'Open' }],
      schedules: [{ id: 'upcoming', name: 'Upcoming' }, { id: 'in_progress', name: 'In Progress' }, { id: 'overdue', name: 'Overdue' }],
    });
  });

  // Entry and readiness.
  it('hides write controls for read-only task users', async () => {
    localStorage.setItem(`device-preferences:v1:${staffMember.id}:view:task-preferences`, JSON.stringify({ view: 'calendar' }));
    const restrictedAuth = { ...auth, permissions: ['read:tasks'] };
    renderTasks(restrictedAuth);

    await screen.findByTestId('task-calendar');
    expect(children.calendar?.canWrite).toBe(false);
    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument();
  });

  it.each(['empty', 'failed'])('keeps both views available when cycles are %s', async state => {
    localStorage.setItem(`device-preferences:v1:${staffMember.id}:view:task-preferences`, JSON.stringify({ view: 'calendar' }));
    if (state === 'empty') vi.mocked(getCycleReferences).mockResolvedValue([]);
    else vi.mocked(getCycleReferences).mockRejectedValue(new Error('Cycle request failed'));
    renderTasks();

    await waitFor(() => expect(children.calendar?.ready).toBe(true));
    expect(children.calendar?.dateRange).toBeUndefined();
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to load cycles.');
    act(() => pagePreferences().setView!('table'));
    expect(await screen.findByTestId('task-table')).toBeInTheDocument();
  });

  // Controls and views.
  it('shares applied filters across views', async () => {
    vi.mocked(getStaffReferences).mockResolvedValue([staffMember, coworker]);
    renderTasks();
    await screen.findByTestId('task-table');

    act(() => {
      pagePreferences().filters!.apply({ staffIds: [coworker.id] });
      pagePreferences().search!.apply('workshop');
    });
    const applied = { staffIds: [coworker.id], search: 'workshop' };
    await waitFor(() => expect(children.table?.filters).toMatchObject(applied));
    act(() => pagePreferences().setView!('calendar'));

    await screen.findByTestId('task-calendar');
    expect(children.calendar?.filters).toMatchObject(applied);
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

    expect(screen.getByRole('dialog', { name: 'Add Task' })).toBeInTheDocument();
  });

  it('follows the selected task to its new staff member after it is reassigned', async () => {
    const reassigned = makeTask({ staffId: coworker.id });
    vi.mocked(getStaffReferences).mockResolvedValue([staffMember, coworker]);
    vi.mocked(setTask).mockResolvedValue(reassigned);
    localStorage.setItem(`device-preferences:v1:${staffMember.id}:view:task-preferences`, JSON.stringify({ view: 'calendar' }));
    renderTasks();
    await screen.findByTestId('task-calendar');
    act(() => children.calendar!.selection.selectTask(task));

    await act(() => children.calendar!.actions.setTaskRange(task, { start: task.startDate, end: task.dueDate }, 'move', coworker.id));

    expect(children.overview?.staff?.id).toBe(coworker.id);
  });

  it('clears the selected task after it is deleted', async () => {
    renderTasks();
    await screen.findByTestId('task-table');
    act(() => children.table!.selection.selectTask(task));
    expect(children.table?.selection.selectedTaskId).toBe(task.id);

    act(() => children.table!.actions.delete(task));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(children.table?.selection.selectedTaskId).toBeNull());
  });
});

/** Opens Tasks with real page preferences and an isolated query cache.
 * @param authValue - Account permissions used by the scenario.
 * @example renderTasks() // opens Tasks as the default staff member
 */
function renderTasks(authValue: typeof auth = auth) {
  currentAuth = authValue;
  return renderWithQueryClient(<Tasks />);
}

/** Returns the latest page preferences supplied to the real PageContainer.
 * Requires the route to have rendered its container.
 * @example pagePreferences().search?.appliedValue // current domain search text
 */
function pagePreferences() {
  return vi.mocked(PageContainer).mock.lastCall![0].preferences!;
}
