import { useMemo, type MutableRefObject } from 'react';
import type { DateRange } from '../../../../../common/utils/dateRange';
import TimelineCalendar from '../../../../../common/components/TimelineCalendar/TimelineCalendar';
import type {
  BuildItemContext,
  CalendarCellContext,
  ItemCapabilityContext,
  ItemMoveContext,
  ItemResizeContext,
  RenderRowContext,
} from '../../../../../common/components/TimelineCalendar/types';
import { formatCompactPersonName } from '../../../../../common/utils/name';
import type { StaffReference } from '../../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';
import type { TaskCalendarCache } from '../../types';
import TaskItem from './TaskItem/TaskItem';
import useTaskCalendarData from './hooks/useTaskCalendarData';
import { getTaskId, getTaskRange } from './taskCalendarRecords';
import type { Task, TaskFilters } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import type useTaskActions from '../../hooks/actions/useTaskActions';
import type useTaskSelection from '../../hooks/selection/useTaskSelection';

const TASK_CALENDAR_POSITION_KEY = 'resource-calendar:tasks:position';

interface TaskCalendarProps {
  ready?: boolean;
  staff: StaffReference[];
  filters: TaskFilters;
  dateRange?: DateRange | null;
  canWrite: boolean;
  actions: Pick<ReturnType<typeof useTaskActions>, 'add' | 'edit' | 'delete' | 'setStatus' | 'setTaskRange'>;
  selection: Pick<ReturnType<typeof useTaskSelection>, 'selectedStaffId' | 'selectedTaskId' | 'selectTask' | 'selectStaff'>;
  calendarCacheRef: MutableRefObject<TaskCalendarCache | null>;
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
  const calendar = useTaskCalendarData(filters, calendarCacheRef, ready, dateRange);

  const visibleStaff = useMemo(() => {
    if (!staffIds.length) return staff;

    return staff.filter(staffMember => staffIds.includes(staffMember.id));
  }, [staffIds, staff]);

  /**
   * Displays a buffered task with actions allowed by its permissions and status.
   * @example buildItem(context) // task item with permitted actions
   */
  function buildItem({ data: task, calendar: itemCalendar }: BuildItemContext<StaffReference, Task>) {
    const actionsAvailable = canWrite && task.writable;

    return (
      <TaskItem
        calendar={itemCalendar}
        task={task}
        selected={task.id === selection.selectedTaskId}
        onCloseTask={actionsAvailable && task.status === 'open' ? () => void setStatus(task, 'closed') : undefined}
        onReopenTask={actionsAvailable && task.status === 'closed' ? () => void setStatus(task, 'open') : undefined}
        onEdit={actionsAvailable ? () => edit(task) : undefined}
        onDelete={actionsAvailable ? () => deleteTask(task) : undefined}
      />
    );
  }

  /**
   * Enables date interactions according to task write permissions.
   * @example getItemCapabilities(context) // draggable and resizable flags
   */
  function getItemCapabilities({ data: task }: ItemCapabilityContext<StaffReference, Task>) {
    const canAdjustDates = canWrite && task.writable;

    return { draggable: canAdjustDates, resizable: canAdjustDates };
  }

  /**
   * Checks destination write access and task reassignment eligibility.
   * @example canMoveTask(context) // false for a read-only task or destination
   */
  function canMoveTask({ item: task, destinationRow }: ItemMoveContext<StaffReference, Task>) {
    return canWrite && task.writable && destinationRow.writable;
  }

  /**
   * Saves the requested task dates and assignee, then selects a successful result.
   * @example moveTask(context) // reports a move to the page action owner
   */
  async function moveTask({ item: task, nextRange, destinationRow }: ItemMoveContext<StaffReference, Task>) {
    const updatedTask = await setTaskRange(task, nextRange, 'move', destinationRow.id);

    if (updatedTask) selection.selectTask(updatedTask);
  }

  /**
   * Saves a changed task range and selects the successful result.
   * @example resizeTask(context) // reports a resize to the page action owner
   */
  async function resizeTask({ item: task, nextRange }: ItemResizeContext<StaffReference, Task>) {
    const updatedTask = await setTaskRange(task, nextRange, 'resize');

    if (updatedTask) selection.selectTask(updatedTask);
  }

  /**
   * Opens task creation for a writable staff row and selected day.
   * @example addTask(context) // adds a task scoped to this staff member
   */
  function addTask({ row, period }: CalendarCellContext<StaffReference, Task>) {
    if (!row.writable) return;

    add({ startDate: period.key, dueDate: period.key, staffId: row.id });
  }

  return (
    <TimelineCalendar
      ariaLabel="Task calendar"
      dateRange={dateRange ?? undefined}
      positionStorageKey={TASK_CALENDAR_POSITION_KEY}
      onPeriodsBuilt={calendar.onPeriodsBuilt}
      onInitialPeriods={calendar.initialize}
      onPeriodsReset={calendar.reset}
      loading={calendar.loading}
      error={calendar.error}
      errorTitle="Task calendar unavailable"
      onRetry={calendar.retry}

      rows={visibleStaff}
      rowHeader="Staff"
      getRowId={getStaffId}
      renderRow={renderStaffRow}
      selectedRowId={selection.selectedStaffId}
      onRowSelect={row => selection.selectStaff(row.id)}

      items={calendar.items}
      getItemId={getTaskId}
      getItemRange={getTaskRange}
      buildItem={buildItem}

      getItemCapabilities={getItemCapabilities}
      onItemActivate={({ data: task }) => selection.selectTask(task)}
      onItemMove={canWrite ? moveTask : undefined}
      canItemMove={canMoveTask}
      onItemResize={canWrite ? resizeTask : undefined}

      onCellActivate={canWrite ? addTask : undefined}
    />
  );
}

/** Identifies a staff row. @example getStaffId(staffMember) // staffMember.id */
function getStaffId(staffMember: StaffReference) {
  return staffMember.id;
}
/**
 * Displays a compact staff name in the staff member header.
 * @example renderStaffRow(context) // staff display name
 */
function renderStaffRow({ row }: RenderRowContext<StaffReference>) {
  return <span aria-label={`${row.firstName} ${row.lastName}`}>{formatCompactPersonName(row.firstName, row.lastName)}</span>;
}
