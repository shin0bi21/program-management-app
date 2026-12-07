import { makeItemCalendarProps } from '../../../../../tests/factories/calendarItem';
import type { ComponentProps, MutableRefObject, ReactElement } from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildInitialDayPeriods } from '../../../../../common/components/TimelineCalendar/utils/periods';
import type { TimelineCalendarProps } from '../../../../../common/components/TimelineCalendar/types';
import { getTasksCalendarData } from './api/taskCalendar.api';
import type { StaffReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import type { Task, TaskActions } from '../../types';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import { makeTask } from '../../../../../tests/factories/task';
import type { TaskCalendarCache } from '../../types';
import TaskCalendar from './TaskCalendar';
import type TaskItem from './TaskItem/TaskItem';

type CalendarProps = TimelineCalendarProps<StaffReference, Task>;
type RenderCalendarOptions = Partial<Pick<ComponentProps<typeof TaskCalendar>,
  'staff' | 'canWrite'
>> & { statuses?: Task['status'][]; staffIds?: string[]; selectedTaskId?: Task['id'] | null };

const calendarState = vi.hoisted(() => ({ props: null as CalendarProps | null }));

vi.mock('../../../../../common/components/TimelineCalendar/TimelineCalendar', () => ({
  default: (props: CalendarProps) => {
    calendarState.props = props;
    return <div aria-label="Task calendar">{props.rows.map(staffMember => <span key={staffMember.id}>{staffMember.name}</span>)}</div>;
  },
}));
vi.mock('./api/taskCalendar.api', () => ({ getTasksCalendarData: vi.fn() }));

const staffMember = makeStaffReference();
const coworker = makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' });
const task = { ...makeTask(), startDate: '2026-08-10', dueDate: '2026-08-12' };

describe('TaskCalendar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calendarState.props = null;
    vi.mocked(getTasksCalendarData).mockResolvedValue([task]);
  });

  it('loads buffered task data and applies the staff member filter', async () => {
    renderCalendar({ staffIds: ['staff-1'] });
    const periods = buildInitialDayPeriods('2026-08-10', 3);
    act(() => calendarState.props?.onInitialPeriods?.(periods));

    await waitFor(() => expect(getTasksCalendarData).toHaveBeenCalledWith(
      { cycleIds: [], search: '', staffIds: ['staff-1'], programIds: [], categories: [], statuses: [] },
      { start: expect.any(String), end: expect.any(String) },
      { signal: expect.any(AbortSignal) },
    ));
    await waitFor(() => expect(calendarState.props?.items['staff-1']).toEqual([task]));
    expect(calendarState.props?.rows).toEqual([staffMember]);
  });

  it('updates full buffered rows through mutation callbacks after saves and deletes', async () => {
    const { calendarCacheRef, unmount } = renderCalendar();
    act(() => calendarState.props!.onInitialPeriods!(buildInitialDayPeriods('2026-08-10', 3)));
    await waitFor(() => expect(calendarState.props!.items['staff-1']).toEqual([task]));

    const saved = makeTask({ title: 'Saved by another consumer' });
    act(() => calendarCacheRef.current!.upsert(saved));
    await waitFor(() => expect(calendarState.props!.items['staff-1']?.[0].title).toBe(saved.title));

    act(() => calendarCacheRef.current!.remove(task.id));
    await waitFor(() => expect(calendarState.props!.items['staff-1'] ?? []).toEqual([]));

    unmount();
    expect(calendarCacheRef.current).toBeNull();
  });

  it('removes a newly closed task from an open-only calendar', async () => {
    const { calendarCacheRef } = renderCalendar({ statuses: ['open'] });
    act(() => calendarState.props!.onInitialPeriods!(buildInitialDayPeriods('2026-08-10', 3)));
    await waitFor(() => expect(calendarState.props!.items['staff-1']).toEqual([task]));

    act(() => calendarCacheRef.current!.upsert(makeTask({ state: 'closed' })));

    await waitFor(() => expect(calendarState.props!.items['staff-1'] ?? []).toEqual([]));
  });

  it('emits narrow resize and cross-staff member move commands with selection changes', async () => {
    const rendered = renderCalendar();
    const resizedTask = makeTask({ startDate: '2026-08-11', dueDate: '2026-08-13' });
    const movedTask = makeTask({
      startDate: '2026-08-12', dueDate: '2026-08-14', staffId: coworker.id,
      firstName: coworker.firstName, lastName: coworker.lastName,
    });
    vi.mocked(rendered.actions.setTaskRange)
      .mockResolvedValueOnce(resizedTask)
      .mockResolvedValueOnce(movedTask);

    await act(async () => calendarState.props?.onItemResize?.({
      row: staffMember,
      item: task,
      originalRange: { start: task.startDate, end: task.dueDate },
      nextRange: { start: '2026-08-11', end: '2026-08-13' },
      edge: 'end',
    }));
    await act(async () => calendarState.props?.onItemMove?.({
      row: staffMember,
      destinationRow: coworker,
      item: task,
      originalRange: { start: task.startDate, end: task.dueDate },
      nextRange: { start: '2026-08-12', end: '2026-08-14' },
    }));

    expect(rendered.actions.setTaskRange).toHaveBeenNthCalledWith(
      1, task, { start: '2026-08-11', end: '2026-08-13' }, 'resize',
    );
    expect(rendered.actions.setTaskRange).toHaveBeenNthCalledWith(
      2, task, { start: '2026-08-12', end: '2026-08-14' }, 'move', 'staff-2',
    );
    expect(rendered.onTaskSelect).toHaveBeenNthCalledWith(1, resizedTask);
    expect(rendered.onTaskSelect).toHaveBeenNthCalledWith(2, movedTask);
    expect(rendered.onStaffSelect).not.toHaveBeenCalled();
  });

  it('routes item activation through the shared calendar contract', () => {
    const rendered = renderCalendar();

    calendarState.props?.onItemActivate?.({
      row: staffMember,
      data: task,
      range: { start: task.startDate, end: task.dueDate },
    });

    expect(rendered.onTaskSelect).toHaveBeenCalledWith(task);
  });

  it('marks only the task matching the selected ID as selected', () => {
    const tasks = [task, { ...task, id: 'task-2' }];
    renderCalendar({ selectedTaskId: task.id });

    const selectedFlags = tasks.map(data => {
      const range = { start: data.startDate, end: data.dueDate };
      const element = calendarState.props!.buildItem({
        row: staffMember,
        data,
        range,
        calendar: makeItemCalendarProps<StaffReference, Task>({ row: staffMember, data, range }),
        visibleStart: { key: data.startDate, start: data.startDate, end: data.startDate },
        visibleEnd: { key: data.dueDate, start: data.dueDate, end: data.dueDate },
      }) as ReactElement<ComponentProps<typeof TaskItem>>;

      return element.props.selected;
    });

    expect(selectedFlags).toEqual([true, false]);
  });

  it('keeps the current selection when a range mutation fails', async () => {
    const rendered = renderCalendar();
    vi.mocked(rendered.actions.setTaskRange).mockResolvedValueOnce(null);

    await act(async () => calendarState.props?.onItemMove?.({
      row: staffMember,
      destinationRow: coworker,
      item: task,
      originalRange: { start: task.startDate, end: task.dueDate },
      nextRange: { start: '2026-08-12', end: '2026-08-14' },
    }));

    expect(rendered.onTaskSelect).not.toHaveBeenCalled();
    expect(rendered.onStaffSelect).not.toHaveBeenCalled();
  });

  it('builds lifecycle actions from task state and write capability', () => {
    const rendered = renderCalendar();
    const openTask = task;
    const element = calendarState.props?.buildItem({
      row: staffMember,
      data: openTask,
      range: { start: openTask.startDate, end: openTask.dueDate },
      calendar: makeItemCalendarProps<StaffReference, Task>({ row: staffMember, data: openTask, range: { start: openTask.startDate, end: openTask.dueDate } }),
      visibleStart: { key: openTask.startDate, start: openTask.startDate, end: openTask.dueDate },
      visibleEnd: { key: openTask.dueDate, start: openTask.startDate, end: openTask.dueDate },
    }) as ReactElement<ComponentProps<typeof TaskItem>>;

    act(() => element.props.onCloseTask!());
    act(() => element.props.onEdit!());
    expect(rendered.actions.setState).toHaveBeenCalledWith(openTask, 'closed');
    expect(rendered.actions.edit).toHaveBeenCalledWith(openTask);
  });

  it('allows date changes, editing, and reassignment for both open and closed writable tasks', () => {
    const rendered = renderCalendar();
    const range = { start: task.startDate, end: task.dueDate };
    const closed = { ...task, state: 'closed' as const, status: 'closed' as const, schedule: null };
    const readOnlyRow = makeStaffReference({ id: 'staff-3', writable: false });

    expect(calendarState.props?.getItemCapabilities?.({ row: staffMember, data: task, range })).toEqual({
      draggable: true,
      resizable: true,
    });
    expect(calendarState.props?.getItemCapabilities?.({ row: staffMember, data: closed, range })).toEqual({
      draggable: true,
      resizable: true,
    });
    expect(calendarState.props?.canItemMove?.({
      row: staffMember,
      destinationRow: coworker,
      item: task,
      originalRange: range,
      nextRange: range,
    })).toBe(true);
    expect(calendarState.props?.canItemMove?.({
      row: staffMember,
      destinationRow: coworker,
      item: closed,
      originalRange: range,
      nextRange: range,
    })).toBe(true);
    expect(calendarState.props?.canItemMove?.({
      row: staffMember,
      destinationRow: readOnlyRow,
      item: closed,
      originalRange: range,
      nextRange: range,
    })).toBe(false);

    const closedElement = calendarState.props?.buildItem({
      row: staffMember,
      data: closed,
      range,
      calendar: makeItemCalendarProps<StaffReference, Task>({ row: staffMember, data: closed, range }),
      visibleStart: { key: closed.startDate, start: closed.startDate, end: closed.dueDate },
      visibleEnd: { key: closed.dueDate, start: closed.startDate, end: closed.dueDate },
    }) as ReactElement<ComponentProps<typeof TaskItem>>;

    act(() => closedElement.props.onEdit!());
    act(() => closedElement.props.onReopenTask!());
    expect(rendered.actions.edit).toHaveBeenCalledWith(closed);
    expect(rendered.actions.setState).toHaveBeenCalledWith(closed, 'open');
  });

  it('opens a row-scoped add target for writable staff', () => {
    const rendered = renderCalendar();
    const periods = buildInitialDayPeriods('2026-08-10', 3);
    calendarState.props?.onCellActivate?.({ row: staffMember, rowIndex: 0, period: periods[1], items: [] });
    expect(rendered.actions.add).toHaveBeenCalledWith({
      startDate: periods[1].key, dueDate: periods[1].key, staffId: 'staff-1',
    });
  });

  it('removes mutation callbacks in read-only mode and forwards range load failures to TimelineCalendar', async () => {
    vi.mocked(getTasksCalendarData).mockRejectedValue(new Error('Task request failed'));
    renderCalendar({ canWrite: false });
    const periods = buildInitialDayPeriods('2026-08-10', 3);
    expect(calendarState.props?.onItemResize).toBeUndefined();
    expect(calendarState.props?.onItemMove).toBeUndefined();
    expect(calendarState.props?.onCellActivate).toBeUndefined();

    act(() => calendarState.props?.onInitialPeriods?.(periods));
    await waitFor(() => expect(calendarState.props?.error).toBe('Task request failed'));
    expect(calendarState.props?.errorTitle).toBe('Task calendar unavailable');
    expect(calendarState.props?.onRetry).toEqual(expect.any(Function));
  });
});

/** Renders a calendar with permitted action stubs. @example renderCalendar({ canWrite: false }) */
function renderCalendar({
  staff = [staffMember, coworker],
  staffIds = [],
  statuses = [],
  canWrite = true,
  selectedTaskId = null,
}: RenderCalendarOptions = {}) {
  const actions: Pick<TaskActions, 'add' | 'edit' | 'delete' | 'setState' | 'setTaskRange'> = {
    add: vi.fn(),
    edit: vi.fn(),
    delete: vi.fn(),
    setState: vi.fn().mockResolvedValue(undefined),
    setTaskRange: vi.fn().mockResolvedValue(null),
  };
  const calendarCacheRef: MutableRefObject<TaskCalendarCache | null> = { current: null };
  const onTaskSelect = vi.fn<ComponentProps<typeof TaskCalendar>['selection']['selectTask']>();
  const onStaffSelect = vi.fn<ComponentProps<typeof TaskCalendar>['selection']['selectStaff']>();
  const rendered = render(<TaskCalendar
    staff={staff}
    filters={{ cycleIds: [], search: '', staffIds, programIds: [], categories: [], statuses }}
    dateRange={{ start: '2026-08-01', end: '2026-08-31' }}
    canWrite={canWrite}
    actions={actions}
    selection={{
      selectedStaffId: 'staff-1',
      selectedTaskId,
      selectTask: onTaskSelect,
      selectStaff: onStaffSelect,
    }}
    calendarCacheRef={calendarCacheRef}
  />);
  return { ...rendered, actions, calendarCacheRef, onTaskSelect, onStaffSelect };
}
