import { useMemo, type ReactElement } from 'react';

import PageContainer from '../../../common/components/PageContainer/PageContainer';
import type { PageMessageValue } from '../../../common/components/PageMessageOverlay/PageMessageOverlay';
import Button from '../../../common/components/Button/Button';
import ConfirmModal from '../../../common/components/ConfirmModal/ConfirmModal';
import HoursModal from '../Hours/components/HoursModal/HoursModal';
import TaskCalendar from './components/TaskCalendar/TaskCalendar';
import TaskOverviewDashboardCard from './components/TaskDashboard/TaskOverviewDashboardCard/TaskOverviewDashboardCard';
import TaskHoursLoggedDashboardCard from './components/TaskDashboard/TaskHoursLoggedDashboardCard/TaskHoursLoggedDashboardCard';
import TaskTable from './components/TaskTable/TaskTable';
import TaskModal from './components/TaskModal/TaskModal';

import { useAuth } from '../../../auth/authContext';
import useTablePreferences from '../../../common/features/Preferences/device/table/useTablePreferences';
import useTaskTable from './components/TaskTable/hooks/useTaskTable';
import useTaskActions from './hooks/actions/useTaskActions';
import useTaskReferenceData from './hooks/data/useTaskReferenceData';
import useTaskPreferences from './hooks/preferences/useTaskPreferences';
import useTaskSelection from './hooks/selection/useTaskSelection';

import { getDate } from '../../../common/utils/date';
import { TASK_TABLE_KEYS } from './types';

// Page-owned cache contracts.
const TASK_QUERY_KEY = ['tasks'] as const;
const TASK_TABLE_QUERY_KEY = [...TASK_QUERY_KEY, 'table'] as const;
const HOURS_QUERY_KEY = ['hours'] as const;

/**
 * Coordinates task preferences, selected row context, drafts, and query views.
 * @example <Tasks /> // staff task route
 */
export default function Tasks(): ReactElement {
  // Permissions.
  const { permissions } = useAuth();
  const canWrite = permissions.includes('write:tasks');
  const today = getDate();

  // Reference data and preferences.
  const { taskData, staffData, programData, cycleData } = useTaskReferenceData();
  const staffRows = staffData.data ?? [];
  const categories = taskData.data?.categories ?? [];
  const writableStaff = useMemo(
    () => (staffData.data ?? []).filter(staffMember => staffMember.writable),
    [staffData.data],
  );
  const preferences = useTaskPreferences({ taskData, staffData, programData, cycleData });
  const tablePreferences = useTablePreferences({
    key: 'task-preferences',
    tableKeys: TASK_TABLE_KEYS,
    defaultSorting: { key: 'startDate', direction: 'asc' },
  });

  // Selection and actions.
  const selection = useTaskSelection({
    staff: staffRows,
    staffReady: !staffData.isLoading && !staffData.error,
  });

  const actions = useTaskActions({
    taskQueryKey: TASK_QUERY_KEY,
    taskTableQueryKey: TASK_TABLE_QUERY_KEY,
    hoursQueryKey: HOURS_QUERY_KEY,
    selectedTask: selection.selectedTask,
    onTaskRemoved: selection.removeSelectedTask,
    onTaskSynced: selection.onTaskSynced,
  });
  const columns = useTaskTable({ canWrite, actions });

  // Page messages.
  const hasReferenceDataError = Boolean(taskData.error || staffData.error || programData.error);
  const pageMessages: PageMessageValue[] = [
    actions.actionError,
    preferences.error,
    hasReferenceDataError ? 'Could not load Tasks reference data.' : null,
    cycleData.error ? {
      message: 'Unable to load cycles.',
      details: 'Cycle date bounds could not be loaded.',
    } : null,
  ];

  // Dashboard.
  const dashboard = (
    <>
      <TaskOverviewDashboardCard
        queryKey={TASK_QUERY_KEY}
        staff={selection.selectedStaff}
      />
      <TaskHoursLoggedDashboardCard
        task={selection.selectedTask}
        canWrite={canWrite}
        onLogHours={actions.hoursModal.open}
      />
    </>
  );

  // Page body.
  const body = (() => {
    if (cycleData.error) return { table: null, calendar: null };

    if (!preferences.dateRange) {
      const emptyCycleView = <p>No cycles available.</p>;
      return { table: emptyCycleView, calendar: emptyCycleView };
    }

    const table = (
      <TaskTable
        queryKey={TASK_TABLE_QUERY_KEY}
        columns={columns}
        filters={preferences.appliedFilters}
        today={today}
        preferences={tablePreferences}
        selection={selection}
      />
    );

    const calendar = (
      <TaskCalendar
        key={JSON.stringify([preferences.appliedFilters, preferences.dateRange])}
        staff={staffRows}
        filters={preferences.appliedFilters}
        dateRange={preferences.dateRange}
        canWrite={canWrite}
        actions={actions}
        selection={selection}
        calendarCacheRef={actions.calendarCacheRef}
      />
    );

    return { table, calendar };
  })();

  // Actions and dialogs.
  const taskModal = canWrite && actions.taskModal.target && (
    <TaskModal
      key={actions.taskModal.target.mode === 'edit' ? actions.taskModal.target.task.id : 'new'}
      target={actions.taskModal.target}
      staff={writableStaff}
      programs={programData.data ?? []}
      categories={categories}
      onSave={actions.taskModal.save}
      onClose={actions.taskModal.close}
    />
  );

  const hoursModal = actions.hoursModal.target && (
    <HoursModal
      key={`task:${actions.hoursModal.target.id}`}
      target={{ mode: 'task', task: actions.hoursModal.target }}
      canCompleteTask={canWrite}
      staff={staffRows}
      programs={programData.data ?? []}
      categories={categories}
      onSave={actions.hoursModal.save}
      onClose={actions.hoursModal.close}
    />
  );

  const confirmationModal = (
    <ConfirmModal
      action={actions.confirmation.action}
      onClose={actions.confirmation.close}
    />
  );

  const addTaskAction = canWrite ? <Button onClick={() => actions.add({})}>+ Add</Button> : undefined;

  return <>
    <PageContainer
      title="Tasks"
      ariaLabel="Task overview and assignments"
      loadingLabel="Loading saved task preferences…"
      messages={pageMessages}
      preferences={preferences}
      search={{ label: 'Search tasks', placeholder: 'Search tasks' }}
      dashboard={dashboard}
      tablePreferences={tablePreferences}
      columns={columns}
      table={body.table}
      calendar={body.calendar}
      actions={addTaskAction}
    />
    {taskModal}
    {hoursModal}
    {confirmationModal}
  </>;
}
