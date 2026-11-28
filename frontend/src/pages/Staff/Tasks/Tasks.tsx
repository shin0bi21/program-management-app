import { useCallback, useMemo, useRef, useState, type ReactElement } from 'react';

import PageContainer from '../../../common/components/PageContainer/PageContainer';
import Button from '../../../common/components/Button/Button';
import ConfirmModal from '../../../common/components/ConfirmModal/ConfirmModal';
import { type PageMessageValue } from '../../../common/components/PageMessageOverlay/PageMessageOverlay';
import HoursModal from '../Hours/components/HoursModal/HoursModal';
import TaskCalendar from './components/TaskCalendar/TaskCalendar';
import TaskOverviewDashboardCard from './components/TaskDashboard/TaskOverviewDashboardCard/TaskOverviewDashboardCard';
import TaskHoursLoggedDashboardCard from './components/TaskDashboard/TaskHoursLoggedDashboardCard/TaskHoursLoggedDashboardCard';
import TaskTable from './components/TaskTable/TaskTable';
import TaskModal from './components/TaskModal/TaskModal';

import { useAuth } from '../../../auth/authContext';
import useTaskTable from './components/TaskTable/hooks/useTaskTable';
import useTaskActions from './hooks/actions/useTaskActions';
import useTaskReferenceData from './hooks/data/useTaskReferenceData';
import useTaskPreferences from './hooks/preferences/useTaskPreferences';
import useTaskSelection from './hooks/selection/useTaskSelection';

import { getDate } from '../../../common/utils/date';
import {
  TASK_TABLE_KEYS,
  type Task,
  type TaskCalendarCache,
} from './types';

// Page-owned cache contracts.
const TASK_QUERY_KEY = ['tasks'] as const;
const TASK_TABLE_QUERY_KEY = [...TASK_QUERY_KEY, 'table'] as const;
const HOURS_QUERY_KEY = ['hours'] as const;

/**
 * Coordinates task controls, selected row context, drafts, and query views.
 * @example <Tasks /> // staff task route
 */
export default function Tasks(): ReactElement {
  const [viewError, setViewError] = useState<PageMessageValue>(null);

  // Permissions.
  const { permissions } = useAuth();
  const canWrite = permissions.includes('write:tasks');
  const today = getDate();

  // Reference data and preferences.
  const referenceData = useTaskReferenceData();
  const { staff, programs, cycles, taskOptions } = referenceData;
  const staffRows = staff.data ?? [];
  const categories = taskOptions.data?.categories ?? [];
  const writableStaff = useMemo(
    () => (staff.data ?? []).filter(staffMember => staffMember.writable),
    [staff.data],
  );
  const preferences = useTaskPreferences(referenceData, TASK_TABLE_KEYS);

  // Selection and actions.
  const selection = useTaskSelection({ staff: staffRows });
  const calendarCacheRef = useRef<TaskCalendarCache | null>(null);
  const { onTaskSynced, removeSelectedTask } = selection;

  const syncTaskViews = useCallback((task: Task) => {
    onTaskSynced(task);
    calendarCacheRef.current?.upsert(task);
  }, [onTaskSynced]);

  const removeTaskFromViews = useCallback((taskId: Task['id']) => {
    calendarCacheRef.current?.remove(taskId);
    removeSelectedTask(taskId);
  }, [removeSelectedTask]);

  const actions = useTaskActions({
    taskQueryKey: TASK_QUERY_KEY,
    taskTableQueryKey: TASK_TABLE_QUERY_KEY,
    hoursQueryKey: HOURS_QUERY_KEY,
    selectedTask: selection.selectedTask,
    onTaskRemoved: removeTaskFromViews,
    onTaskSynced: syncTaskViews,
  });
  const table = useTaskTable({ canWrite, actions });

  // View configuration.
  const taskTable = (
    <TaskTable
      queryKey={TASK_TABLE_QUERY_KEY}
      columns={table.columns}
      filters={preferences.appliedFilters}
      today={today}
      controls={preferences.table}
      selection={selection}
      onMessageChange={setViewError}
    />
  );

  const taskCalendar = (
    <TaskCalendar
      key={JSON.stringify(preferences.appliedFilters)}
      staff={staffRows}
      filters={preferences.appliedFilters}
      dateRange={preferences.dateRange}
      canWrite={canWrite}
      actions={actions}
      selection={selection}
      calendarCacheRef={calendarCacheRef}
      onMessageChange={setViewError}
    />
  );

  const viewUnavailable = cycles.error ? <p>Cycles unavailable.</p> : <p>No cycles available.</p>;
  const hasCycleBounds = Boolean(preferences.dateRange) && !cycles.error;

  // Render.
  return <>
    <PageContainer
      title="Tasks"
      ariaLabel="Task overview and assignments"
      controls={preferences}
      loadingLabel="Loading saved task preferences…"

      actions={canWrite ? <Button
        onClick={() => actions.add({})}
      >+ Add</Button> : undefined}

      search={{ label: 'Search tasks', placeholder: 'Search tasks' }}
      columns={table.columns}
      messages={[
        actions.actionError,
        preferences.error,
        taskOptions.error ? {
          message: 'Unable to load task options.',
          details: 'Staff, programs, and task categories could not be loaded.',
        } : null,
        staff.error ? { message: 'Unable to load task staff.' } : null,
        programs.error ? { message: 'Unable to load task programs.' } : null,
        cycles.error ? {
          message: 'Unable to load cycles.',
          details: 'Cycle date bounds could not be loaded.',
        } : null,
        viewError,
      ]}
      dashboard={<>
        <TaskOverviewDashboardCard
          queryKey={TASK_QUERY_KEY}
          staff={selection.selectedStaff}
        />
        <TaskHoursLoggedDashboardCard
          task={selection.selectedTask}
          canWrite={canWrite}
          onLogHours={actions.hoursModal.open}
        />
      </>}
      table={hasCycleBounds ? taskTable : viewUnavailable}
      calendar={hasCycleBounds ? taskCalendar : viewUnavailable}
    />

    {canWrite && actions.taskModal.target && <TaskModal
      key={actions.taskModal.target.mode === 'edit' ? actions.taskModal.target.task.id : 'new'}
      target={actions.taskModal.target}
      staff={writableStaff}
      programs={programs.data ?? []}
      categories={categories}
      onSaved={actions.taskModal.onSaved}
      onClose={actions.taskModal.close}
    />}

    {actions.hoursModal.target && <HoursModal
      target={{ mode: 'task', task: actions.hoursModal.target }}
      canCompleteTask={canWrite}
      staff={staffRows}
      programs={programs.data ?? []}
      categories={categories}
      onSave={actions.hoursModal.save}
      onClose={actions.hoursModal.close}
    />}

    <ConfirmModal
      action={actions.confirmation.action}
      onClose={actions.confirmation.close}
    />
  </>;
}
