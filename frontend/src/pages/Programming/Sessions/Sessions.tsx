import { useState, type ReactElement } from 'react';
import { useAuth } from '../../../auth/authContext';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import Button from '../../../common/components/Button/Button';
import ConfirmModal from '../../../common/components/ConfirmModal/ConfirmModal';
import { type PageMessageValue } from '../../../common/components/PageMessageOverlay/PageMessageOverlay';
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
import useSessionData from './hooks/data/useSessionData';
import useSessionSelection from './hooks/selection/useSessionSelection';
import { useSessionControls } from './hooks/useSessionControls';
import './Sessions.css';

const SESSION_QUERY_KEY = ['sessions'] as const;
const SESSION_TABLE_QUERY_KEY = [...SESSION_QUERY_KEY, 'table'] as const;

/**
 * Coordinates session controls, selection, dialogs, and collection views.
 * @example <Sessions /> // programming sessions route
 */
export default function Sessions(): ReactElement {
  const [viewError, setViewError] = useState<PageMessageValue>(null);

  // Permissions.
  const { permissions, role } = useAuth();
  const canReadAttendance = permissions.includes('read:attendance');
  const canWriteAttendance = permissions.includes('write:attendance');
  const canWriteSessions = permissions.includes('write:sessions');

  // Reference data and saved preferences.
  const data = useSessionData();
  const controls = useSessionControls(role, data, SESSION_TABLE_KEYS);

  // Selection and actions.
  const selection = useSessionSelection({
    programs: data.programs,
    programsReady: !data.referencesLoading && !data.referencesError,
  });
  const actions = useSessionActions({
    onSessionRemoved: selection.removeSelectedSession,
    onSessionSynced: selection.syncSelectedSession,
  });
  const columns = useSessionTable({ canWrite: canWriteSessions, actions });

  // View configuration.
  const dashboard = <>
    {canReadAttendance && <SessionAttendanceDashboardCard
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
    filters={controls.appliedFilters}
    controls={controls.table}
    selection={selection}
    onMessageChange={setViewError}
  />;

  const cycleState = <p className="page-empty">{data.cyclesError ? 'Cycles unavailable.' : 'No cycles available.'}</p>;
  const hasCycleBounds = Boolean(controls.appliedFilters.dateRange) && !data.cyclesError;
  const calendar = !hasCycleBounds
    ? cycleState
    : <SessionCalendar
      key={JSON.stringify([controls.appliedFilters, actions.calendarRevision])}
      programs={data.programs}
      filters={controls.appliedFilters}
      canWrite={canWriteSessions}
      actions={actions}
      selection={selection}
      calendarCacheRef={actions.calendarCacheRef}
      onMessageChange={setViewError}
    />;

  // Render.
  return (
    <>
      <PageContainer
        title="Sessions"
        className="sessions-page"
        data-view={controls.view}
        ariaLabel={controls.view === 'table' ? 'Programming sessions and overview' : 'Programming calendar and overview'}
        controls={controls}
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
          controls.error,
          actions.moveError,
          data.referencesError,
          data.cyclesError,
          viewError,
        ]}
        dashboard={dashboard}
        table={hasCycleBounds ? table : cycleState}
        calendar={calendar}
      />

      <SessionAttendanceModal
        session={actions.attendanceModal.target?.session ?? null}
        roster={actions.attendanceModal.target?.roster ?? []}
        onClose={actions.attendanceModal.close}
        onSaved={actions.attendanceModal.onSaved}
      />

      {actions.sessionModal.target && <SessionModal
        key={actions.sessionModal.target.mode === 'edit' ? actions.sessionModal.target.session.id : 'new'}
        target={actions.sessionModal.target}
        programs={data.programs}
        sessionTypes={data.sessionTypes}
        pending={actions.sessionModal.target.mode === 'edit' && actions.isSessionPending(actions.sessionModal.target.session.id)}
        onClose={actions.sessionModal.close}
        onSave={actions.sessionModal.save}
        onSaved={actions.sessionModal.onSaved}
      />}

      <ConfirmModal
        action={actions.confirmation.action}
        onClose={actions.confirmation.close}
      />
    </>
  );
}
