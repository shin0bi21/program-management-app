import { useCallback, useMemo } from 'react';
import type { DateRange } from '../../../../../common/utils/dateRange';
import TimelineCalendar from '../../../../../common/components/TimelineCalendar/TimelineCalendar';
import useCalendarPreference from '../../../../../common/features/Preferences/device/calendar/useCalendarPreference';
import type {
  CalendarCellContext,
  ItemMoveContext,
  ItemResizeContext,
  RenderRowContext,
} from '../../../../../common/components/TimelineCalendar/types';
import { formatCompactPersonName } from '../../../../../common/utils/name';
import type { StaffReference } from '../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import buildTaskItem from './TaskItem/TaskItem';
import useTaskCalendarData from './hooks/useTaskCalendarData';
import type { Task, TaskFilters } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import type useTaskActions from '../../hooks/actions/useTaskActions';
import type useTaskSelection from '../../hooks/selection/useTaskSelection';

interface TaskCalendarProps {
  ready?: boolean;
  staff: StaffReference[];
  filters: TaskFilters;
  dateRange?: DateRange;
  canWrite: boolean;
  actions: Pick<ReturnType<typeof useTaskActions>, 'add' | 'edit' | 'delete' | 'setStatus' | 'setTaskRange'>;
  selection: Pick<ReturnType<typeof useTaskSelection>, 'selectedStaffId' | 'selectedTaskId' | 'selectTask' | 'selectStaff'>;
  calendarCacheRef: ReturnType<typeof useTaskActions>['calendarCacheRef'];
}

/**
 * Displays buffered task records and inclusive date placement.
 * @example <TaskCalendar ready={preferences.ready} filters={filters} {...viewProps} />
 */
export default function TaskCalendar({
  ready = true,
  staff,
  filters,
  dateRange,
  canWrite,
  actions,
  selection,
  calendarCacheRef,
}: TaskCalendarProps) {
  const { add, edit, delete: deleteTask, setStatus, setTaskRange } = actions;
  const { staffIds } = filters;
  const { position, setPosition } = useCalendarPreference('task-preferences');
  const calendar = useTaskCalendarData(filters, calendarCacheRef, ready, dateRange);

  const visibleStaff = useMemo(() => {
    if (!dateRange) return [];
    if (!staffIds.length) return staff;

    return staff.filter(staffMember => staffIds.includes(staffMember.id));
  }, [dateRange, staffIds, staff]);

  const getItem = useCallback((task: Task) => {
    const writable = canWrite && task.writable;

    return {
      ...buildTaskItem(task, {
        onCloseTask: writable && task.status === 'open' ? () => void setStatus(task, 'closed') : undefined,
        onReopenTask: writable && task.status === 'closed' ? () => void setStatus(task, 'open') : undefined,
        onEdit: writable ? () => edit(task) : undefined,
        onDelete: writable ? () => deleteTask(task) : undefined,
      }),
      draggable: writable,
      resizable: writable,
    };
  }, [canWrite, deleteTask, edit, setStatus]);

  /**
   * Saves the requested task dates and assignee, then selects a successful result.
   * @example moveTask(context) // reports a move to the page action owner
   */
  async function moveTask({ record: task, nextRange, destinationRow }: ItemMoveContext<StaffReference, Task>) {
    const updatedTask = await setTaskRange(task, nextRange, 'move', destinationRow.id);

    if (updatedTask) selection.selectTask(updatedTask);
  }

  /**
   * Saves a changed task range and selects the successful result.
   * @example resizeTask(context) // reports a resize to the page action owner
   */
  async function resizeTask({ record: task, nextRange }: ItemResizeContext<StaffReference, Task>) {
    const updatedTask = await setTaskRange(task, nextRange, 'resize');

    if (updatedTask) selection.selectTask(updatedTask);
  }

  /**
   * Opens task creation for the selected staff row and day.
   * @example addTask(context) // adds a task scoped to this staff member
   */
  function addTask({ row, period }: CalendarCellContext<StaffReference>) {
    add({ startDate: period.key, dueDate: period.key, staffId: row.id });
  }

  return (
    <TimelineCalendar
      ariaLabel="Task calendar"
      dateRange={dateRange}
      position={position}
      onPositionChange={setPosition}
      onPeriodsBuilt={calendar.onPeriodsBuilt}
      onInitialPeriods={calendar.initialize}
      onPeriodsReset={calendar.reset}
      loading={calendar.loading}
      error={calendar.error}
      errorTitle="Task calendar unavailable"
      onRetry={calendar.retry}

      rows={visibleStaff}
      rowHeader="Staff"
      renderRow={renderStaffRow}
      selectedRowId={selection.selectedStaffId}
      onRowSelect={row => selection.selectStaff(row.id)}

      records={calendar.records}
      getItem={getItem}
      selectedItemId={selection.selectedTaskId}

      onItemActivate={({ record: task }) => selection.selectTask(task)}
      onItemMove={moveTask}
      canItemMove={canMoveToStaff}
      onItemResize={resizeTask}

      onCellActivate={canWrite ? addTask : undefined}
      canActivateRowCells={isWritableStaff}
    />
  );
}

/**
 * Displays a compact staff name in the staff member header.
 * @example renderStaffRow(context) // staff display name
 */
function renderStaffRow({ row }: RenderRowContext<StaffReference>) {
  return <span aria-label={`${row.firstName} ${row.lastName}`}>{formatCompactPersonName(row.firstName, row.lastName)}</span>;
}

/**
 * Allows a task to move only to a staff member whose tasks the user can write.
 * @example canMoveToStaff(context) // false for a read-only destination
 */
function canMoveToStaff({ destinationRow }: ItemMoveContext<StaffReference, Task>) {
  return destinationRow.writable;
}

/** Reports whether tasks can be added in a staff row. @example isWritableStaff(staffMember) // staffMember.writable */
function isWritableStaff(staffMember: StaffReference) {
  return staffMember.writable;
}
