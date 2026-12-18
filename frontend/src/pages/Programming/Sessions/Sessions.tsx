import { useAuth } from '../../../auth/authContext';
import useTablePreferences from '../../../common/features/Preferences/device/table/useTablePreferences';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import type { PageMessageValue } from '../../../common/components/PageMessageOverlay/PageMessageOverlay';
import Button from '../../../common/components/Button/Button';
import ConfirmModal from '../../../common/components/ConfirmModal/ConfirmModal';
import { sessionSortKeySchema } from '../../../../../backend/src/features/programming/sessions/contracts/session.schemas';
import SessionModal from './components/SessionModal/SessionModal';
import SessionAttendanceModal from './components/SessionAttendanceModal/SessionAttendanceModal';
import SessionAttendanceDashboard from './components/SessionDashboard/SessionAttendanceDashboard/SessionAttendanceDashboard';
import SessionNotesDashboard from './components/SessionDashboard/SessionNotesDashboard/SessionNotesDashboard';
import SessionAttachmentsDashboard from './components/SessionDashboard/SessionAttachmentsDashboard/SessionAttachmentsDashboard';
import SessionCalendar from './components/SessionCalendar/SessionCalendar';
import SessionTable from './components/SessionTable/SessionTable';
import useSessionTable from './components/SessionTable/hooks/useSessionTable';
import useSessionActions from './hooks/actions/useSessionActions';
import useSessionReferenceData from './hooks/data/useSessionReferenceData';
import useSessionPreferences from './hooks/preferences/useSessionPreferences';
import useSessionSelection from './hooks/selection/useSessionSelection';
import './Sessions.css';

const SESSION_QUERY_KEY = ['sessions'] as const;
const SESSION_TABLE_QUERY_KEY = [...SESSION_QUERY_KEY, 'table'] as const;

/**
 * Coordinates session preferences, selection, dialogs, and collection views.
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
  const sessionTypes = sessionData.data?.sessionTypes ?? [];
  const preferences = useSessionPreferences({ sessionData, cycleData });
  const tablePreferences = useTablePreferences({
    key: 'session-filters',
    tableKeys: sessionSortKeySchema.options,
    defaultSorting: { key: 'date', direction: 'desc' },
  });

  // Selection and actions.
  const selection = useSessionSelection({
    programs,
    programsReady: !sessionData.isLoading && !sessionData.error,
  });
  const actions = useSessionActions({
    sessionQueryKey: SESSION_QUERY_KEY,
    sessionTableQueryKey: SESSION_TABLE_QUERY_KEY,
    onSessionRemoved: selection.removeSelectedSession,
    onSessionSynced: selection.syncSelectedSession,
  });
  const columns = useSessionTable({ canWrite: canWriteSessions, actions });

  // Page messages.
  const pageMessages: PageMessageValue[] = [
    preferences.error,
    actions.actionError,
    sessionData.error ? 'Could not load Sessions reference data.' : null,
    cycleData.error ? {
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
        onManage={actions.attendanceModal.open}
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
  const body = (() => {
    if (cycleData.error) return { table: null, calendar: null };

    if (!preferences.dateRange) {
      const emptyCycleView = <p className="page-empty">No cycles available.</p>;
      return { table: emptyCycleView, calendar: emptyCycleView };
    }

    const table = (
      <SessionTable
        queryKey={SESSION_TABLE_QUERY_KEY}
        columns={columns}
        filters={preferences.appliedFilters}
        dateRange={preferences.dateRange}
        preferences={tablePreferences}
        selection={selection}
      />
    );

    const calendar = (
      <SessionCalendar
        key={JSON.stringify([preferences.appliedFilters, preferences.dateRange, actions.calendarRevision])}
        programs={programs}
        filters={preferences.appliedFilters}
        dateRange={preferences.dateRange}
        canWrite={canWriteSessions}
        actions={actions}
        selection={selection}
        calendarCacheRef={actions.calendarCacheRef}
      />
    );

    return { table, calendar };
  })();

  // Actions and dialogs.
  const attendanceModal = actions.attendanceModal.target && (
    <SessionAttendanceModal
      key={actions.attendanceModal.target.session.id}
      session={actions.attendanceModal.target.session}
      roster={actions.attendanceModal.target.roster}
      onSave={actions.attendanceModal.save}
      onClose={actions.attendanceModal.close}
    />
  );

  const sessionModal = actions.sessionModal.target && (
    <SessionModal
      key={actions.sessionModal.target.mode === 'edit' ? actions.sessionModal.target.session.id : 'new'}
      target={actions.sessionModal.target}
      programs={programs}
      sessionTypes={sessionTypes}
      onSave={actions.sessionModal.save}
      onClose={actions.sessionModal.close}
    />
  );

  const confirmationModal = (
    <ConfirmModal
      action={actions.confirmation.action}
      onClose={actions.confirmation.close}
    />
  );

  const addSessionAction = canWriteSessions ? (
    <Button onClick={() => actions.add({ programId: selection.selectedProgram?.id })}>+ Add</Button>
  ) : undefined;

  return <>
    <PageContainer
      title="Sessions"
      className="sessions-page"
      data-view={preferences.view}
      ariaLabel={preferences.view === 'table' ? 'Programming sessions and overview' : 'Programming calendar and overview'}
      loadingSpinner
      messages={pageMessages}
      preferences={preferences}
      search={{
        label: 'Search sessions',
        placeholder: 'Search titles, descriptions, or program cycles',
      }}
      dashboardContainer={dashboardContainer}
      columns={columns}
      tablePreferences={tablePreferences}
      table={body.table}
      calendar={body.calendar}
      actions={addSessionAction}
    />
    {attendanceModal}
    {sessionModal}
    {confirmationModal}
  </>;
}
