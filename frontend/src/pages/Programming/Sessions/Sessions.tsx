import type { ReactElement } from 'react';
import { useAuth } from '../../../auth/authContext';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import Button from '../../../common/components/Button/Button';
import ConfirmModal from '../../../common/components/ConfirmModal/ConfirmModal';
import { SESSION_TABLE_KEYS } from './types';
import SessionModal from './components/SessionModal/SessionModal';
import SessionAttendanceModal from './components/SessionAttendanceModal/SessionAttendanceModal';
import SessionAttendanceDashboardCard from './components/SessionDashboard/SessionAttendanceDashboardCard/SessionAttendanceDashboardCard';
import SessionNotesDashboardCard from './components/SessionDashboard/SessionNotesDashboardCard/SessionNotesDashboardCard';
import SessionAttachmentsDashboardCard from './components/SessionDashboard/SessionAttachmentsDashboardCard/SessionAttachmentsDashboardCard';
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
 * Coordinates session controls, selection, dialogs, and collection views.
 * @example <Sessions /> // programming sessions route
 */
export default function Sessions(): ReactElement {
  // Permissions.
  const { permissions } = useAuth();
  const canReadAttendance = permissions.includes('read:attendance');
  const canWriteAttendance = permissions.includes('write:attendance');
  const canWriteSessions = permissions.includes('write:sessions');

  // Reference data and saved preferences.
  const referenceData = useSessionReferenceData();
  const { sessionOptions, cycles } = referenceData;
  const programs = sessionOptions.data?.programs ?? [];
  const sessionTypes = sessionOptions.data?.sessionTypes ?? [];
  const preferences = useSessionPreferences(referenceData, SESSION_TABLE_KEYS);

  // Selection and actions.
  const selection = useSessionSelection({
    programs,
    programsReady: !sessionOptions.isLoading && !sessionOptions.error,
  });
  const actions = useSessionActions({
    sessionQueryKey: SESSION_QUERY_KEY,
    sessionTableQueryKey: SESSION_TABLE_QUERY_KEY,
    onSessionRemoved: selection.removeSelectedSession,
    onSessionSynced: selection.syncSelectedSession,
  });
  const columns = useSessionTable({ canWrite: canWriteSessions, actions });

  // View configuration.
  const dashboard = <>
    {canReadAttendance && <SessionAttendanceDashboardCard
      queryKey={SESSION_QUERY_KEY}
      session={selection.selectedSession}
      canWrite={canWriteAttendance}
      onManage={actions.attendanceModal.open}
    />}
    <SessionNotesDashboardCard
      queryKey={SESSION_QUERY_KEY}
      session={selection.selectedSession}
      canWrite={canWriteSessions}
    />
    <SessionAttachmentsDashboardCard
      queryKey={SESSION_QUERY_KEY}
      session={selection.selectedSession}
      canWrite={canWriteSessions}
    />
  </>;

  const table = <SessionTable
    queryKey={SESSION_TABLE_QUERY_KEY}
    columns={columns}
    filters={preferences.appliedFilters}
    dateRange={preferences.dateRange}
    controls={preferences.table}
    selection={selection}
  />;

  const cycleState = <p className="page-empty">{cycles.error ? 'Cycles unavailable.' : 'No cycles available.'}</p>;
  const hasCycleBounds = Boolean(preferences.dateRange) && !cycles.error;
  const calendar = !hasCycleBounds
    ? cycleState
    : <SessionCalendar
      key={JSON.stringify([preferences.appliedFilters, preferences.dateRange, actions.calendarRevision])}
      programs={programs}
      filters={preferences.appliedFilters}
      dateRange={preferences.dateRange}
      canWrite={canWriteSessions}
      actions={actions}
      selection={selection}
      calendarCacheRef={actions.calendarCacheRef}
    />;

  // Render.
  return (
    <>
      <PageContainer
        title="Sessions"
        className="sessions-page"
        data-view={preferences.view}
        ariaLabel={preferences.view === 'table' ? 'Programming sessions and overview' : 'Programming calendar and overview'}
        controls={preferences}
        loadingSpinner
        actions={
          canWriteSessions ? (
            <Button onClick={() => actions.add({ programId: selection.selectedProgram?.id })}>
              + Add
            </Button>
          ) : undefined
        }
        search={{
          label: 'Search sessions',
          placeholder: 'Search titles, descriptions, or program cycles',
        }}
        columns={columns}
        messages={[
          preferences.error,
          actions.moveError,
          sessionOptions.error ? { message: 'Unable to load session options.' } : null,
          cycles.error ? {
            message: 'Unable to load cycles.',
            details: 'Cycle date bounds could not be loaded.',
          } : null,
        ]}
        dashboard={dashboard}
        table={hasCycleBounds ? table : cycleState}
        calendar={calendar}
      />

      <SessionAttendanceModal
        session={actions.attendanceModal.target?.session ?? null}
        roster={actions.attendanceModal.target?.roster ?? []}
        onSave={actions.attendanceModal.save}
        onClose={actions.attendanceModal.close}
      />

      {actions.sessionModal.target && <SessionModal
        key={actions.sessionModal.target.mode === 'edit' ? actions.sessionModal.target.session.id : 'new'}
        target={actions.sessionModal.target}
        programs={programs}
        sessionTypes={sessionTypes}
        pending={actions.sessionModal.target.mode === 'edit' && actions.isSessionPending(actions.sessionModal.target.session.id)}
        onSave={actions.sessionModal.save}
        onClose={actions.sessionModal.close}
      />}

      <ConfirmModal
        action={actions.confirmation.action}
        onClose={actions.confirmation.close}
      />
    </>
  );
}
