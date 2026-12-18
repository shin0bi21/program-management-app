import { useMemo } from 'react';

import PageContainer from '../../../common/components/PageContainer/PageContainer';
import type { PageMessageValue } from '../../../common/components/PageMessageOverlay/PageMessageOverlay';
import Button from '../../../common/components/Button/Button';
import ConfirmModal from '../../../common/components/ConfirmModal/ConfirmModal';
import TaskCalendar from './components/TaskCalendar/TaskCalendar';
import TaskOverviewDashboard from './components/TaskDashboard/TaskOverviewDashboard/TaskOverviewDashboard';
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
import { taskSortKeySchema } from '../../../../../backend/src/features/staff/tasks/contracts/task.schemas';

// Page-owned cache contracts.
const TASK_QUERY_KEY = ['tasks'] as const;
const TASK_TABLE_QUERY_KEY = [...TASK_QUERY_KEY, 'table'] as const;

/**
 * Coordinates task preferences, selected row context, drafts, and query views.
 * @example <Tasks /> // staff task route
 */
export default function Tasks() {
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
    tableKeys: taskSortKeySchema.options,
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
  const dashboardContainer = (
    <TaskOverviewDashboard
      queryKey={TASK_QUERY_KEY}
      staff={selection.selectedStaff}
      taskData={taskData}
    />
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
      dashboardContainer={dashboardContainer}
      tablePreferences={tablePreferences}
      columns={columns}
      table={body.table}
      calendar={body.calendar}
      actions={addTaskAction}
    />
    {taskModal}
    {confirmationModal}
  </>;
}
