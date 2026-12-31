import { useAuth } from '../../../auth/session';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import MessageOverlay, { type MessageValue } from '../../../common/components/MessageOverlay/MessageOverlay';
import SessionAttendanceDashboard from './components/SessionDashboard/SessionAttendanceDashboard/SessionAttendanceDashboard';
import SessionNotesDashboard from './components/SessionDashboard/SessionNotesDashboard/SessionNotesDashboard';
import SessionAttachmentsDashboard from './components/SessionDashboard/SessionAttachmentsDashboard/SessionAttachmentsDashboard';
import SessionCalendar from './components/SessionCalendar/SessionCalendar';
import SessionTable from './components/SessionTable/SessionTable';
import useSessionReferenceData from './hooks/data/useSessionReferenceData';
import useSessionPreferences from './hooks/preferences/useSessionPreferences';
import useSessionSelection from './hooks/selection/useSessionSelection';

const SESSION_QUERY_KEY = ['sessions'] as const;

/**
 * Connects session preferences and the shared selection to the table, calendar, and dashboards.
 * @example <Sessions /> // programming sessions route
 */
export default function Sessions() {
  // Permissions.
  const { permissions } = useAuth();
  const canReadAttendance = permissions.includes('read:attendance');
  const canWriteAttendance = permissions.includes('write:attendance');
  const canWriteSessions = permissions.includes('write:sessions');

  // Reference data and saved preferences.
  const { sessionData, cycleData } = useSessionReferenceData();
  const programs = sessionData.data?.programs ?? [];
  const preferences = useSessionPreferences({ sessionData, cycleData });

  // Selection.
  const selection = useSessionSelection({
    programs,
    programsReady: !sessionData.isLoading && !sessionData.error,
  });

  // Page messages.
  const pageMessages: MessageValue[] = [
    preferences.error,
    sessionData.error ? 'Could not load Sessions reference data.' : null,
    // The calendar needs cycles, so finding none is reported like a failed load.
    cycleData.error || cycleData.data?.length === 0 ? {
      message: 'Unable to load cycles.',
      details: 'Cycle date bounds could not be loaded.',
    } : null,
  ];

  // Dashboard.
  const dashboardContainer = (
    <>
      {canReadAttendance && <SessionAttendanceDashboard
        queryKey={SESSION_QUERY_KEY}
        session={selection.selectedSession}
        canWrite={canWriteAttendance}
      />}
      <SessionNotesDashboard
        queryKey={SESSION_QUERY_KEY}
        session={selection.selectedSession}
        canWrite={canWriteSessions}
      />
      <SessionAttachmentsDashboard
        queryKey={SESSION_QUERY_KEY}
        session={selection.selectedSession}
        canWrite={canWriteSessions}
      />
    </>
  );

  // Page body.
  const table = (
    <SessionTable
      queryKey={SESSION_QUERY_KEY}
      canWrite={canWriteSessions}
      filters={preferences.appliedFilters}
      preferences={preferences.table}
      selection={selection}
      ready={preferences.ready}
    />
  );
  const calendar = (
    <SessionCalendar
      queryKey={SESSION_QUERY_KEY}
      ready={preferences.ready}
      programs={programs}
      cycles={cycleData.data ?? []}
      filters={preferences.appliedFilters}
      dateRange={preferences.dateRange}
      canWrite={canWriteSessions}
      selection={selection}
    />
  );

  return <>
    <MessageOverlay messages={pageMessages} />
    <PageContainer
      title="Sessions"
      ariaLabel={preferences.view === 'table' ? 'Programming sessions and overview' : 'Programming calendar and overview'}
      preferences={preferences}
      search={{
        label: 'Search sessions',
        placeholder: 'Search titles, descriptions, or program cycles',
      }}
      dashboardContainer={dashboardContainer}
      table={table}
      calendar={calendar}
    />
  </>;
}
