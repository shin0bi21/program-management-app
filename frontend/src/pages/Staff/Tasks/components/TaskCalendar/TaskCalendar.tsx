import { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import Button from '../../../../../common/components/Button/Button';
import ConfirmModal from '../../../../../common/components/ConfirmModal/ConfirmModal';
import MessageOverlay from '../../../../../common/components/MessageOverlay/MessageOverlay';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import type { DateRange } from '../../../../../common/utils/dateRange';
import TimelineCalendar from '../../../../../common/components/TimelineCalendar/TimelineCalendar';
import useCalendarPreference from '../../../../../common/features/Preferences/device/calendar/useCalendarPreference';
import type { ItemMoveContext, RenderRowContext } from '../../../../../common/components/TimelineCalendar/types';
import { formatCompactPersonName } from '../../../../../common/utils/name';
import type { StaffReference } from '../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import TaskModal, { type TaskModalProps } from '../TaskModal/TaskModal';
import buildTaskItem from './TaskItem/TaskItem';
import useTaskCalendarData from './hooks/useTaskCalendarData';
import { deleteTask, setTask, setTaskStatus } from '../../api/tasks.api';
import type { Task, TaskFilters } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import type useTaskSelection from '../../hooks/selection/useTaskSelection';

interface TaskCalendarProps {
  queryKey: readonly unknown[];
  ready?: boolean;
  staff: StaffReference[];
  filters: TaskFilters;
  dateRange?: DateRange;
  canWrite: boolean;
  selection: Pick<
    ReturnType<typeof useTaskSelection>,
    'selectedStaffId' | 'selectedTaskId' | 'selectTask' | 'selectStaff' | 'onTaskSynced' | 'removeSelectedTask'
  >;
}

/**
 * Displays tasks by staff member and date, and saves the changes made on the calendar.
 * @param props.queryKey - Page namespace for task queries.
 * @param props.selection - Shared staff and task selection, told about each saved or deleted task.
 * @example <TaskCalendar ready={preferences.ready} filters={filters} {...viewProps} />
 */
export default function TaskCalendar({
  queryKey,
  ready = true,
  staff,
  filters,
  dateRange,
  canWrite,
  selection,
}: TaskCalendarProps) {
  const { onTaskSynced, removeSelectedTask, selectTask } = selection;
  const { staffIds } = filters;
  const queryClient = useQueryClient();
  const openModal = useOpenModal();
  const [actionError, setActionError] = useState<string | null>(null);
  const { position, setPosition } = useCalendarPreference('task-preferences');
  const calendar = useTaskCalendarData(filters, ready, dateRange);
  const { upsertRecord, removeRecord } = calendar;

  const visibleStaff = useMemo(() => {
    if (!dateRange) return [];
    if (!staffIds.length) return staff;

    return staff.filter(staffMember => staffIds.includes(staffMember.id));
  }, [dateRange, staffIds, staff]);

  // Cache synchronization.
  const refreshTaskOverview = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: [...queryKey, 'overview'] });
  }, [queryClient, queryKey]);

  const syncTask = useCallback((task: Task) => {
    upsertRecord(task);
    onTaskSynced(task);
    refreshTaskOverview();
  }, [onTaskSynced, refreshTaskOverview, upsertRecord]);

  // Add and edit workflows.
  const openAddTaskModal = useCallback((context?: TaskModalProps['context']) => {
    openModal(TaskModal, { context, onSaved: syncTask });
  }, [openModal, syncTask]);

  const openEditTaskModal = useCallback((task: Task) => {
    openModal(TaskModal, { task, onSaved: syncTask });
  }, [openModal, syncTask]);

  // Placement and status workflows.
  const setTaskRange = useCallback(async (
    task: Task,
    nextRange: DateRange,
    action: 'move' | 'resize',
    staffId: Task['staffId'] = task.staffId,
  ) => {
    setActionError(null);

    try {
      const updatedTask = await setTask({
        title: task.title,
        details: task.details,
        programId: task.programId,
        category: task.category,
        staffId,
        startDate: nextRange.start,
        dueDate: nextRange.end,
      }, task.id);

      syncTask(updatedTask);
      selectTask(updatedTask);
    } catch {
      setActionError(`Unable to ${action} task.`);
    }
  }, [selectTask, syncTask]);

  const setStatus = useCallback(async (task: Task, status: Task['status']) => {
    setActionError(null);

    try {
      syncTask(await setTaskStatus(task.id, status));
    } catch {
      setActionError('Unable to update task status.');
    }
  }, [syncTask]);

  // Delete workflow (confirmation and removal).
  const requestDelete = useCallback((task: Task) => openModal(ConfirmModal, {
    title: 'Delete Task',
    message: `Delete “${task.title}”?`,
    action: 'delete',
    onConfirm: async () => {
      await deleteTask(task.id);

      removeRecord(task);
      removeSelectedTask(task.id);
      refreshTaskOverview();
    },
  }), [openModal, refreshTaskOverview, removeRecord, removeSelectedTask]);

  const getItem = useCallback((task: Task) => {
    const writable = canWrite && task.writable;

    return {
      ...buildTaskItem(task, {
        onCloseTask: writable && task.status === 'open' ? () => void setStatus(task, 'closed') : undefined,
        onReopenTask: writable && task.status === 'closed' ? () => void setStatus(task, 'open') : undefined,
        onEdit: writable ? () => openEditTaskModal(task) : undefined,
        onDelete: writable ? () => requestDelete(task) : undefined,
      }),
      draggable: writable,
      resizable: writable,
    };
  }, [canWrite, openEditTaskModal, requestDelete, setStatus]);

  return <>
    <MessageOverlay messages={[actionError]} />
    <TimelineCalendar
      ariaLabel="Task calendar"
      actions={canWrite && <Button onClick={() => openAddTaskModal()}>+ Add</Button>}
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

      onItemActivate={({ record: task }) => selectTask(task)}
      onItemMove={({ record, nextRange, destinationRow }) => setTaskRange(record, nextRange, 'move', destinationRow.id)}
      canItemMove={canMoveToStaff}
      onItemResize={({ record, nextRange }) => setTaskRange(record, nextRange, 'resize')}

      onCellActivate={canWrite
        ? ({ row, period }) => openAddTaskModal({ startDate: period.key, dueDate: period.key, staffId: row.id })
        : undefined}
      canActivateRowCells={isWritableStaff}
    />
  </>;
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
