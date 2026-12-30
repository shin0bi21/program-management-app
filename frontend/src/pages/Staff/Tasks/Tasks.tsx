import PageContainer from '../../../common/components/PageContainer/PageContainer';
import MessageOverlay, { type MessageValue } from '../../../common/components/MessageOverlay/MessageOverlay';
import Button from '../../../common/components/Button/Button';
import TaskCalendar from './components/TaskCalendar/TaskCalendar';
import TaskOverviewDashboard from './components/TaskDashboard/TaskOverviewDashboard/TaskOverviewDashboard';
import TaskTable from './components/TaskTable/TaskTable';

import { useAuth } from '../../../auth/session';
import useTaskActions from './hooks/actions/useTaskActions';
import useTaskReferenceData from './hooks/data/useTaskReferenceData';
import useTaskPreferences from './hooks/preferences/useTaskPreferences';
import useTaskSelection from './hooks/selection/useTaskSelection';

import { getDate } from '../../../common/utils/date';

// Page-owned cache contracts.
const TASK_QUERY_KEY = ['tasks'] as const;
const TASK_TABLE_QUERY_KEY = [...TASK_QUERY_KEY, 'table'] as const;

/**
 * Coordinates task preferences, selected row context, drafts, and query views.
 * @example <Tasks /> // staff task route
 */
export default function Tasks() {
  const { permissions } = useAuth();
  const canWrite = permissions.includes('write:tasks');

  const today = getDate();

  // Reference data and preferences.
  const { taskData, staffData, programData, cycleData } = useTaskReferenceData();
  const staffRows = staffData.data ?? [];
  const preferences = useTaskPreferences({ taskData, staffData, programData, cycleData });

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

  // Page messages.
  const hasReferenceDataError = Boolean(taskData.error || staffData.error || programData.error);
  const pageMessages: MessageValue[] = [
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
      ready={!staffData.isLoading}
      taskData={taskData}
    />
  );

  // Page body.
  const table = (
    <TaskTable
      queryKey={TASK_TABLE_QUERY_KEY}
      canWrite={canWrite}
      actions={actions}
      filters={preferences.appliedFilters}
      today={today}
      preferences={preferences.table}
      selection={selection}
      ready={preferences.ready}
    />
  );

  const calendar = (() => {
    if (preferences.ready && cycleData.error) return null;
    if (preferences.ready && !preferences.dateRange) return <p className="empty-state">No cycles available.</p>;

    return (
      <TaskCalendar
        ready={preferences.ready}
        staff={staffRows}
        filters={preferences.appliedFilters}
        dateRange={preferences.dateRange}
        canWrite={canWrite}
        actions={actions}
        selection={selection}
        calendarCacheRef={actions.calendarCacheRef}
      />
    );
  })();

  const addTaskAction = canWrite ? <Button onClick={() => actions.add({})}>+ Add</Button> : undefined;

  return <>
    <MessageOverlay messages={pageMessages} />
    <PageContainer
      title="Tasks"
      ariaLabel="Task overview and assignments"
      preferences={preferences}
      search={{ label: 'Search tasks', placeholder: 'Search tasks' }}
      dashboardContainer={dashboardContainer}
      table={table}
      calendar={calendar}
      actions={addTaskAction}
    />
  </>;
}
