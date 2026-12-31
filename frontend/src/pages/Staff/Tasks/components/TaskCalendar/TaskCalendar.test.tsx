import type { ComponentProps } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildInitialDayPeriods } from '../../../../../common/components/TimelineCalendar/utils/periods';
import type { TimelineCalendarProps } from '../../../../../common/components/TimelineCalendar/types';
import { deleteTask, setTask, setTaskStatus } from '../../api/tasks.api';
import type { TaskModalProps } from '../TaskModal/TaskModal';
import { getTaskCalendarData } from './api/taskCalendar.api';
import type { StaffReference } from '../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import { makeTask } from '../../../../../tests/factories/task';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import type { Task } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import TaskCalendar from './TaskCalendar';

type CalendarProps = TimelineCalendarProps<StaffReference, Task>;
type CalendarSelection = ComponentProps<typeof TaskCalendar>['selection'];
type RenderCalendarOptions = Partial<Pick<ComponentProps<typeof TaskCalendar>,
  'staff' | 'canWrite'
>> & { statuses?: Task['status'][]; staffIds?: string[]; selectedTaskId?: Task['id'] | null };

const calendarState = vi.hoisted(() => ({ props: null as CalendarProps | null }));
const taskModal = vi.hoisted(() => ({ props: null as TaskModalProps | null }));

vi.mock('../../../../../common/components/TimelineCalendar/TimelineCalendar', () => ({
  default: (props: CalendarProps) => {
    calendarState.props = props;
    return <div aria-label="Task calendar">{props.actions}{props.rows.map(staffMember => <span key={staffMember.id}>{`${staffMember.firstName} ${staffMember.lastName}`}</span>)}</div>;
  },
}));
// The form and its save belong to TaskModal's own tests.
vi.mock('../TaskModal/TaskModal', () => ({
  default: (props: TaskModalProps) => {
    taskModal.props = props;
    return null;
  },
}));
vi.mock('./api/taskCalendar.api', () => ({ getTaskCalendarData: vi.fn() }));
vi.mock('../../api/tasks.api', () => ({ deleteTask: vi.fn(), setTask: vi.fn(), setTaskStatus: vi.fn() }));

const staffMember = makeStaffReference();
const coworker = makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' });
const task = makeTask();
const drop = {
  row: staffMember,
  destinationRow: coworker,
  record: task,
  originalRange: { start: '2026-08-10', end: '2026-08-12' },
  nextRange: { start: '2026-08-12', end: '2026-08-14' },
};
const resize = {
  row: staffMember,
  record: task,
  originalRange: drop.originalRange,
  nextRange: { start: '2026-08-10', end: '2026-08-13' },
  edge: 'end' as const,
};

describe('TaskCalendar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calendarState.props = null;
    taskModal.props = null;
    vi.mocked(getTaskCalendarData).mockResolvedValue([task]);
  });

  it('loads buffered task data and applies the staff member filter', async () => {
    renderCalendar({ staffIds: [staffMember.id] });
    const periods = buildInitialDayPeriods('2026-08-10', 3);
    act(() => calendarState.props?.onInitialPeriods?.(periods));

    await waitFor(() => expect(getTaskCalendarData).toHaveBeenCalledWith(
      { cycleIds: [], search: '', staffIds: [staffMember.id], programIds: [], categories: [], statuses: [] },
      { start: expect.any(String), end: expect.any(String) },
      { signal: expect.any(AbortSignal) },
    ));
    await waitFor(() => expect(shownTasks(staffMember)).toEqual([task]));
    expect(calendarState.props?.rows).toEqual([staffMember]);
    expect(calendarState.props?.errorTitle).toBe('Task calendar unavailable');
  });

  it('disables dragging, resizing, adding, and task actions in read-only mode', () => {
    renderCalendar({ canWrite: false });

    expect(calendarState.props!.onCellActivate).toBeUndefined();
    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument();
    expectReadOnly(task);
  });

  it('disables dragging, resizing, and actions for a read-only task', () => {
    renderCalendar();

    expect(calendarState.props!.getItem(task, staffMember)).toMatchObject({ draggable: true, resizable: true });
    expectReadOnly({ ...task, writable: false });
  });

  it('selects the clicked staff row or task', () => {
    const { selection } = renderCalendar({ selectedTaskId: task.id });
    const props = calendarState.props!;

    expect(props.selectedRowId).toBe(staffMember.id);
    expect(props.selectedItemId).toBe(task.id);
    props.onRowSelect?.(coworker);
    props.onItemActivate?.({ row: staffMember, record: task, item: props.getItem(task, staffMember) });
    expect(selection.selectStaff).toHaveBeenCalledWith(coworker.id);
    expect(selection.selectTask).toHaveBeenCalledWith(task);
  });

  it('adds a task for the clicked day, only in writable staff rows', async () => {
    const readOnlyStaff = { ...coworker, writable: false };
    const { overviewReloads } = await renderLoadedCalendar({ staff: [staffMember, readOnlyStaff] });
    const [period] = buildInitialDayPeriods('2026-08-10', 3);
    const saved = { ...task, id: 'task-2', title: 'New workshop' };

    expect(calendarState.props!.canActivateRowCells?.(staffMember)).toBe(true);
    expect(calendarState.props!.canActivateRowCells?.(readOnlyStaff)).toBe(false);
    act(() => calendarState.props!.onCellActivate!({ row: staffMember, period }));
    expect(taskModal.props!.context).toEqual({ staffId: staffMember.id, startDate: period.key, dueDate: period.key });
    act(() => taskModal.props!.onSaved(saved));

    expect(shownTasks(staffMember)).toEqual([task, saved]);
    expect(overviewReloads()).toBe(true);
  });

  it('opens a blank task from the toolbar', () => {
    renderCalendar();

    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));

    expect(taskModal.props).toEqual({ onSaved: expect.any(Function) });
  });

  it('shows an edited task and updates the selection and overview', async () => {
    const saved = { ...task, title: 'Updated workshop' };
    const { selection, overviewReloads } = await renderLoadedCalendar();

    act(() => calendarState.props!.getItem(task, staffMember).onEdit!());
    expect(taskModal.props!.task).toEqual(task);
    act(() => taskModal.props!.onSaved(saved));

    expect(shownTasks(staffMember)).toEqual([saved]);
    expect(selection.onTaskSynced).toHaveBeenCalledExactlyOnceWith(saved);
    expect(overviewReloads()).toBe(true);
  });

  it('closes and reopens a task', async () => {
    const closed = makeTask({ ...task, status: 'closed' });
    vi.mocked(setTaskStatus).mockResolvedValueOnce(closed).mockResolvedValueOnce(task);
    const { selection } = await renderLoadedCalendar();

    await runAction(task, 'close');
    expect(setTaskStatus).toHaveBeenLastCalledWith(task.id, 'closed');
    expect(shownTasks(staffMember)).toEqual([closed]);
    expect(selection.onTaskSynced).toHaveBeenLastCalledWith(closed);

    await runAction(closed, 'reopen');
    expect(setTaskStatus).toHaveBeenLastCalledWith(task.id, 'open');
    expect(shownTasks(staffMember)).toEqual([task]);
  });

  it('removes a newly closed task from an open-only calendar', async () => {
    vi.mocked(setTaskStatus).mockResolvedValue(makeTask({ ...task, status: 'closed' }));
    await renderLoadedCalendar({ statuses: ['open'] });

    await runAction(task, 'close');

    expect(shownTasks(staffMember)).toEqual([]);
  });

  it('removes a task and clears its selection after a confirmed delete', async () => {
    vi.mocked(deleteTask).mockResolvedValue(undefined);
    const { selection, overviewReloads } = await renderLoadedCalendar();

    act(() => calendarState.props!.getItem(task, staffMember).onDelete!());
    expect(deleteTask).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(shownTasks(staffMember)).toEqual([]));
    expect(deleteTask).toHaveBeenCalledExactlyOnceWith(task.id);
    expect(selection.removeSelectedTask).toHaveBeenCalledExactlyOnceWith(task.id);
    expect(overviewReloads()).toBe(true);
  });

  it('moves a task to another writable staff member and selects it', async () => {
    const moved = {
      ...task, startDate: '2026-08-12', dueDate: '2026-08-14',
      staffId: coworker.id, firstName: coworker.firstName, lastName: coworker.lastName,
    };
    vi.mocked(setTask).mockResolvedValue(moved);
    const { selection, overviewReloads } = await renderLoadedCalendar();

    expect(calendarState.props!.canItemMove?.(drop)).toBe(true);
    expect(calendarState.props!.canItemMove?.({ ...drop, destinationRow: { ...coworker, writable: false } })).toBe(false);
    await act(async () => calendarState.props!.onItemMove?.(drop));

    expect(setTask).toHaveBeenCalledExactlyOnceWith({
      title: task.title, details: task.details, programId: task.programId, category: task.category,
      staffId: coworker.id, startDate: '2026-08-12', dueDate: '2026-08-14',
    }, task.id);
    expect(shownTasks(staffMember)).toEqual([]);
    expect(shownTasks(coworker)).toEqual([moved]);
    expect(selection.selectTask).toHaveBeenCalledExactlyOnceWith(moved);
    expect(overviewReloads()).toBe(true);
  });

  it('resizes a task and selects it', async () => {
    const resized = { ...task, dueDate: '2026-08-13' };
    vi.mocked(setTask).mockResolvedValue(resized);
    const { selection } = await renderLoadedCalendar();

    await act(async () => calendarState.props!.onItemResize?.(resize));

    expect(setTask).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ staffId: staffMember.id, startDate: '2026-08-10', dueDate: '2026-08-13' }),
      task.id,
    );
    expect(shownTasks(staffMember)).toEqual([resized]);
    expect(selection.selectTask).toHaveBeenCalledExactlyOnceWith(resized);
  });

  it.each([
    { message: 'Unable to move task.', change: () => calendarState.props!.onItemMove?.(drop) },
    { message: 'Unable to resize task.', change: () => calendarState.props!.onItemResize?.(resize) },
    { message: 'Unable to update task status.', change: () => runAction(task, 'close') },
  ])('reports "$message" and keeps the task and selection as they were', async ({ message, change }) => {
    vi.mocked(setTask).mockRejectedValue(new Error('offline'));
    vi.mocked(setTaskStatus).mockRejectedValue(new Error('offline'));
    const { selection } = await renderLoadedCalendar();

    await act(async () => change());

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(shownTasks(staffMember)).toEqual([task]);
    expect(selection.selectTask).not.toHaveBeenCalled();
    expect(selection.onTaskSynced).not.toHaveBeenCalled();
  });
});

/** Renders a calendar beside a cached overview to watch for reloads. @example renderCalendar({ canWrite: false }) */
function renderCalendar({
  staff = [staffMember, coworker],
  staffIds = [],
  statuses = [],
  canWrite = true,
  selectedTaskId = null,
}: RenderCalendarOptions = {}) {
  const selection = {
    selectedStaffId: staffMember.id,
    selectedTaskId,
    selectTask: vi.fn<CalendarSelection['selectTask']>(),
    selectStaff: vi.fn<CalendarSelection['selectStaff']>(),
    onTaskSynced: vi.fn<CalendarSelection['onTaskSynced']>(),
    removeSelectedTask: vi.fn<CalendarSelection['removeSelectedTask']>(),
  };
  const { queryClient } = renderWithQueryClient(<TaskCalendar
    queryKey={['tasks']}
    staff={staff}
    filters={{ cycleIds: [], search: '', staffIds, programIds: [], categories: [], statuses }}
    dateRange={{ start: '2026-08-01', end: '2026-08-31' }}
    canWrite={canWrite}
    selection={selection}
  />);
  queryClient.setQueryData(['tasks', 'overview'], []);

  return {
    selection,
    overviewReloads: () => queryClient.getQueryState(['tasks', 'overview'])?.isInvalidated,
  };
}

/** Renders a calendar and waits until it shows the saved task. */
async function renderLoadedCalendar(options?: RenderCalendarOptions) {
  const rendered = renderCalendar(options);
  act(() => calendarState.props!.onInitialPeriods!(buildInitialDayPeriods('2026-08-10', 3)));
  await waitFor(() => expect(shownTasks(staffMember)).toEqual([task]));
  return rendered;
}

/** Reads the tasks in one staff member's row. @example shownTasks(staffMember) // [task] */
function shownTasks(row: StaffReference) {
  return calendarState.props!.records[row.id] ?? [];
}

/** Checks that a task offers no gestures or menu actions. */
function expectReadOnly(record: Task) {
  const item = calendarState.props!.getItem(record, staffMember);
  expect(item).toMatchObject({ draggable: false, resizable: false, actions: [] });
  expect(item.onEdit).toBeUndefined();
  expect(item.onDelete).toBeUndefined();
}

/** Runs one of a task's menu actions and waits for its save. @example runAction(task, 'close') */
function runAction(record: Task, id: 'close' | 'reopen') {
  return act(async () => calendarState.props!.getItem(record, staffMember).actions!.find(action => action.id === id)!.onClick());
}
