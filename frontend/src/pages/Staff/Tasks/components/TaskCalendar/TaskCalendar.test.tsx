import type { ComponentProps } from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildInitialDayPeriods } from '../../../../../common/components/TimelineCalendar/utils/periods';
import type { TimelineCalendarProps } from '../../../../../common/components/TimelineCalendar/types';
import { getTaskCalendarData } from './api/taskCalendar.api';
import type { StaffReference } from '../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import { makeTask } from '../../../../../tests/factories/task';
import type { Task } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import TaskCalendar from './TaskCalendar';

type CalendarProps = TimelineCalendarProps<StaffReference, Task>;
type RenderCalendarOptions = Partial<Pick<ComponentProps<typeof TaskCalendar>,
  'staff' | 'canWrite'
>> & { statuses?: Task['status'][]; staffIds?: string[]; selectedTaskId?: Task['id'] | null };

const calendarState = vi.hoisted(() => ({ props: null as CalendarProps | null }));

vi.mock('../../../../../common/components/TimelineCalendar/TimelineCalendar', () => ({
  default: (props: CalendarProps) => {
    calendarState.props = props;
    return <div aria-label="Task calendar">{props.rows.map(staffMember => <span key={staffMember.id}>{`${staffMember.firstName} ${staffMember.lastName}`}</span>)}</div>;
  },
}));
vi.mock('./api/taskCalendar.api', () => ({ getTaskCalendarData: vi.fn() }));

const staffMember = makeStaffReference();
const coworker = makeStaffReference({ id: 'staff-2', firstName: 'Alex', lastName: 'Morgan' });
const task = makeTask({ startDate: '2026-08-10', dueDate: '2026-08-12' });
const drop = {
  row: staffMember,
  destinationRow: coworker,
  record: task,
  originalRange: { start: '2026-08-10', end: '2026-08-12' },
  nextRange: { start: '2026-08-12', end: '2026-08-14' },
};

describe('TaskCalendar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calendarState.props = null;
    vi.mocked(getTaskCalendarData).mockResolvedValue([task]);
  });

  it('loads buffered task data and applies the staff member filter', async () => {
    renderCalendar({ staffIds: ['staff-1'] });
    const periods = buildInitialDayPeriods('2026-08-10', 3);
    act(() => calendarState.props?.onInitialPeriods?.(periods));

    await waitFor(() => expect(getTaskCalendarData).toHaveBeenCalledWith(
      { cycleIds: [], search: '', staffIds: ['staff-1'], programIds: [], categories: [], statuses: [] },
      { start: expect.any(String), end: expect.any(String) },
      { signal: expect.any(AbortSignal) },
    ));
    await waitFor(() => expect(calendarState.props?.records['staff-1']).toEqual([task]));
    expect(calendarState.props?.rows).toEqual([staffMember]);
    expect(calendarState.props?.errorTitle).toBe('Task calendar unavailable');
  });

  it('disables dragging, resizing, adding, and task actions in read-only mode', () => {
    renderCalendar({ canWrite: false });
    const props = calendarState.props!;
    const item = props.getItem(task, staffMember);

    expect(props.onCellActivate).toBeUndefined();
    expect(item).toMatchObject({ draggable: false, resizable: false, actions: [] });
    expect(item.onEdit).toBeUndefined();
    expect(item.onDelete).toBeUndefined();
  });

  it('selects the clicked staff row or task', () => {
    const { onStaffSelect, onTaskSelect } = renderCalendar({ selectedTaskId: task.id });
    const props = calendarState.props!;

    expect(props.selectedRowId).toBe('staff-1');
    expect(props.selectedItemId).toBe(task.id);
    props.onRowSelect?.(coworker);
    props.onItemActivate?.({ row: staffMember, record: task, item: props.getItem(task, staffMember) });
    expect(onStaffSelect).toHaveBeenCalledWith('staff-2');
    expect(onTaskSelect).toHaveBeenCalledWith(task);
  });

  it('adds a task for the clicked day only in writable staff rows', () => {
    const readOnlyStaff = { ...coworker, writable: false };
    const { actions } = renderCalendar({ staff: [staffMember, readOnlyStaff] });
    const props = calendarState.props!;
    const [period] = buildInitialDayPeriods('2026-08-10', 3);

    expect(props.canActivateRowCells?.(staffMember)).toBe(true);
    expect(props.canActivateRowCells?.(readOnlyStaff)).toBe(false);
    props.onCellActivate?.({ row: staffMember, period });
    expect(actions.add).toHaveBeenCalledWith({
      startDate: period.key, dueDate: period.key, staffId: 'staff-1',
    });
  });

  it('edits, deletes, closes, and reopens only writable tasks', () => {
    const { actions } = renderCalendar();
    const props = calendarState.props!;
    const closedTask = makeTask({ status: 'closed' });
    const openItem = props.getItem(task, staffMember);
    const closedItem = props.getItem(closedTask, staffMember);

    openItem.onEdit!();
    openItem.onDelete!();
    openItem.actions!.find(action => action.id === 'close')!.onClick();
    closedItem.actions!.find(action => action.id === 'reopen')!.onClick();
    expect(actions.edit).toHaveBeenCalledWith(task);
    expect(actions.delete).toHaveBeenCalledWith(task);
    expect(actions.setStatus).toHaveBeenNthCalledWith(1, task, 'closed');
    expect(actions.setStatus).toHaveBeenNthCalledWith(2, closedTask, 'open');

    const readOnlyItem = props.getItem({ ...task, writable: false }, staffMember);
    expect(readOnlyItem).toMatchObject({ draggable: false, resizable: false, actions: [] });
    expect(readOnlyItem.onEdit).toBeUndefined();
    expect(readOnlyItem.onDelete).toBeUndefined();
  });

  it('moves a task to another writable staff member and selects it', async () => {
    const { actions, onTaskSelect } = renderCalendar();
    const props = calendarState.props!;
    const movedTask = makeTask({
      startDate: '2026-08-12', dueDate: '2026-08-14', staffId: coworker.id,
      firstName: coworker.firstName, lastName: coworker.lastName,
    });
    vi.mocked(actions.setTaskRange).mockResolvedValueOnce(movedTask);

    expect(props.getItem(task, staffMember).draggable).toBe(true);
    expect(props.canItemMove?.(drop)).toBe(true);
    expect(props.canItemMove?.({ ...drop, destinationRow: { ...coworker, writable: false } })).toBe(false);
    await act(async () => props.onItemMove?.(drop));
    expect(actions.setTaskRange).toHaveBeenCalledWith(task, drop.nextRange, 'move', 'staff-2');
    expect(onTaskSelect).toHaveBeenCalledExactlyOnceWith(movedTask);
  });

  it('resizes a task and selects it', async () => {
    const { actions, onTaskSelect } = renderCalendar();
    const props = calendarState.props!;
    const resizedTask = makeTask({ startDate: '2026-08-10', dueDate: '2026-08-13' });
    const nextRange = { start: '2026-08-10', end: '2026-08-13' };
    vi.mocked(actions.setTaskRange).mockResolvedValueOnce(resizedTask);

    expect(props.getItem(task, staffMember).resizable).toBe(true);
    await act(async () => props.onItemResize?.({
      row: staffMember,
      record: task,
      originalRange: drop.originalRange,
      nextRange,
      edge: 'end',
    }));
    expect(actions.setTaskRange).toHaveBeenCalledWith(task, nextRange, 'resize');
    expect(onTaskSelect).toHaveBeenCalledExactlyOnceWith(resizedTask);
  });

  it('keeps the current selection when a move fails', async () => {
    const { actions, onTaskSelect, onStaffSelect } = renderCalendar();
    vi.mocked(actions.setTaskRange).mockResolvedValueOnce(null);

    await act(async () => calendarState.props?.onItemMove?.(drop));

    expect(onTaskSelect).not.toHaveBeenCalled();
    expect(onStaffSelect).not.toHaveBeenCalled();
  });

  it('updates its tasks after saves and deletes', async () => {
    const { calendarCacheRef, unmount } = renderCalendar();
    act(() => calendarState.props!.onInitialPeriods!(buildInitialDayPeriods('2026-08-10', 3)));
    await waitFor(() => expect(calendarState.props!.records['staff-1']).toEqual([task]));

    const saved = makeTask({ title: 'Saved by another consumer' });
    act(() => calendarCacheRef.current!.upsert(saved));
    await waitFor(() => expect(calendarState.props!.records['staff-1']?.[0].title).toBe(saved.title));

    act(() => calendarCacheRef.current!.remove(saved));
    await waitFor(() => expect(calendarState.props!.records['staff-1'] ?? []).toEqual([]));

    unmount();
    expect(calendarCacheRef.current).toBeNull();
  });

  it('removes a newly closed task from an open-only calendar', async () => {
    const { calendarCacheRef } = renderCalendar({ statuses: ['open'] });
    act(() => calendarState.props!.onInitialPeriods!(buildInitialDayPeriods('2026-08-10', 3)));
    await waitFor(() => expect(calendarState.props!.records['staff-1']).toEqual([task]));

    act(() => calendarCacheRef.current!.upsert(makeTask({ status: 'closed' })));

    await waitFor(() => expect(calendarState.props!.records['staff-1'] ?? []).toEqual([]));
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
  const actions = {
    add: vi.fn(),
    edit: vi.fn(),
    delete: vi.fn(),
    setStatus: vi.fn().mockResolvedValue(undefined),
    setTaskRange: vi.fn().mockResolvedValue(null),
  };
  const calendarCacheRef: ComponentProps<typeof TaskCalendar>['calendarCacheRef'] = { current: null };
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
