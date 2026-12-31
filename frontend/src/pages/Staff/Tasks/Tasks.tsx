import PageContainer from '../../../common/components/PageContainer/PageContainer';
import MessageOverlay, { type MessageValue } from '../../../common/components/MessageOverlay/MessageOverlay';
import TaskCalendar from './components/TaskCalendar/TaskCalendar';
import TaskOverviewDashboard from './components/TaskDashboard/TaskOverviewDashboard/TaskOverviewDashboard';
import TaskTable from './components/TaskTable/TaskTable';

import { useAuth } from '../../../auth/session';
import useTaskReferenceData from './hooks/data/useTaskReferenceData';
import useTaskPreferences from './hooks/preferences/useTaskPreferences';
import useTaskSelection from './hooks/selection/useTaskSelection';

import { getDate } from '../../../common/utils/date';

const TASK_QUERY_KEY = ['tasks'] as const;

/**
 * Connects task preferences and the shared selection to the table, calendar, and dashboard.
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

  // Selection.
  const selection = useTaskSelection({
    staff: staffRows,
    staffReady: !staffData.isLoading && !staffData.error,
  });

  // Page messages.
  const hasReferenceDataError = Boolean(taskData.error || staffData.error || programData.error);
  const pageMessages: MessageValue[] = [
    preferences.error,
    hasReferenceDataError ? 'Could not load Tasks reference data.' : null,
    // The calendar needs cycles, so finding none is reported like a failed load.
    cycleData.error || cycleData.data?.length === 0 ? {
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
      queryKey={TASK_QUERY_KEY}
      canWrite={canWrite}
      filters={preferences.appliedFilters}
      today={today}
      preferences={preferences.table}
      selection={selection}
      ready={preferences.ready}
    />
  );

  const calendar = (
    <TaskCalendar
      queryKey={TASK_QUERY_KEY}
      ready={preferences.ready}
      staff={staffRows}
      filters={preferences.appliedFilters}
      dateRange={preferences.dateRange}
      canWrite={canWrite}
      selection={selection}
    />
  );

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
    />
  </>;
}
