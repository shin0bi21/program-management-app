import { useCallback } from 'react';
import { useAuth } from '../../auth/authContext';
import useTablePreferences from '../../common/features/Preferences/device/table/useTablePreferences';
import PageContainer from '../../common/components/PageContainer/PageContainer';
import Button from '../../common/components/Button/Button';
import { type MessageValue } from '../../common/components/MessageOverlay/MessageOverlay';
import { youthSortKeySchema } from '../../../../backend/src/features/youth/contracts/youth.schemas';
import useProfileNotes from './components/ProfileNotes/useProfileNotes';
import ContactDashboard from '../../common/features/ContactDashboard/ContactDashboard';
import YouthAttendanceDashboard from './components/YouthDashboard/YouthAttendanceDashboard/YouthAttendanceDashboard';
import YouthNotesDashboard from './components/YouthDashboard/YouthNotesDashboard/YouthNotesDashboard';
import YouthTable from './components/YouthTable/YouthTable';
import useYouthTable from './components/YouthTable/hooks/useYouthTable';
import { useYouthActions } from './hooks/actions/useYouthActions';
import { useYouthSelection } from './hooks/selection/useYouthSelection';
import useYouthPreferences from './hooks/preferences/useYouthPreferences';
import useYouthReferenceData from './hooks/data/useYouthReferenceData';
import { getErrorMessage } from '../../http/errors';

const YOUTH_QUERY_KEY = ['youth'] as const;
const YOUTH_TABLE_QUERY_KEY = [...YOUTH_QUERY_KEY, 'table'] as const;

/**
 * Coordinates saved Youth selection, collection preferences, and profile workflows.
 * @example <Youth /> // selected profiles remain available when table filters change
 */
export default function Youth() {
  // Permissions and services.
  const { permissions } = useAuth();
  const canWrite = permissions.includes('write:youth_profiles');
  const canReadAttendance = permissions.includes('read:attendance') && permissions.includes('read:sessions');
  const canManageAttendance = canReadAttendance && permissions.includes('write:attendance');
  const canManageSessionNotes = permissions.includes('write:sessions');
  const canViewAttendanceReport = permissions.includes('read:programs')
    && permissions.includes('read:attendance')
    && permissions.includes('read:sessions');

  // Reference data and preferences.
  const { programData, cycleData, schoolData } = useYouthReferenceData();
  const preferences = useYouthPreferences({ programData, cycleData, schoolData });
  const tablePreferences = useTablePreferences({
    key: 'youth-profile-filters',
    tableKeys: youthSortKeySchema.options,
    defaultSorting: { key: 'firstName', direction: 'asc' },
  });

  // Selection and selection-dependent workflow synchronization.
  const { selectedProfile, selectedProfileId, selectProfile, updateSelectedProfile } = useYouthSelection();

  // Page actions.
  const actions = useYouthActions({
    youthQueryKey: YOUTH_QUERY_KEY,
    youthTableQueryKey: YOUTH_TABLE_QUERY_KEY,
    onYouthSynced: updateSelectedProfile,
  });

  // Profile-note actions.
  const profileNotes = useProfileNotes(selectedProfileId, canWrite);
  const openProfileNoteEditor = profileNotes.openEditor;

  // Table configuration.
  const addProfileNote = useCallback((youthId: string) => {
    openProfileNoteEditor('new', youthId);
  }, [openProfileNoteEditor]);
  const youthColumns = useYouthTable({
    canWrite,
    onEdit: actions.editYouth,
    onAddNote: addProfileNote,
  });

  // Page messages.
  const pageMessages: MessageValue[] = [
    preferences.error,
    programData.error ? getErrorMessage(programData.error, 'Could not load programs') : null,
    cycleData.error ? getErrorMessage(cycleData.error, 'Could not load cycles') : null,
    schoolData.error ? getErrorMessage(schoolData.error, 'Could not load schools') : null,
  ];

  // Dashboard.
  const dashboardContainer = (
    <>
      <ContactDashboard
        contact={selectedProfile?.contacts?.[0] ? {
          phoneNumber: selectedProfile.contacts[0].phoneNumber,
          relationship: selectedProfile.contacts[0].type,
        } : null}
        selected={selectedProfile !== null}
        action={canWrite ? <Button
          size="sm"
          variant="secondary"
          disabled={!selectedProfile}
          aria-label="Manage primary contact"
          onClick={() => { if (selectedProfile) actions.editContact(selectedProfile); }}
        >Manage</Button> : undefined}
      />
      {canReadAttendance && <YouthAttendanceDashboard
        queryKey={YOUTH_QUERY_KEY}
        youthId={selectedProfileId}
        canManageAttendance={canManageAttendance}
        canManageSessionNotes={canManageSessionNotes}
        youth={selectedProfile}
        onSave={actions.saveAttendance}
        canViewReport={canViewAttendanceReport}
      />}
      <YouthNotesDashboard
        youthId={selectedProfileId}
        canManageProfileNotes={canWrite}
        onSelectProfileNote={profileNotes.openDetails}
        onAddProfileNote={() => profileNotes.openEditor('new')}
        onEditProfileNote={profileNotes.openEditor}
        onDeleteProfileNote={profileNotes.requestDelete}
      />
    </>
  );

  // Page body.
  const body = (
    <YouthTable
      queryKey={YOUTH_TABLE_QUERY_KEY}
      columns={youthColumns}
      filters={preferences.appliedFilters}
      preferences={tablePreferences}
      selectedProfileId={selectedProfileId}
      onRowSelect={selectProfile}
    />
  );

  const addYouthAction = canWrite ? <Button onClick={actions.addYouth}>+ Add</Button> : undefined;

  return <PageContainer
    title="Profiles"
    ariaLabel="Youth profiles"
    loadingLabel="Loading saved youth preferences…"
    messages={pageMessages}
    preferences={preferences}
    search={{ label: 'Search youth', placeholder: 'Search youth, school, or program' }}
    dashboardContainer={dashboardContainer}
    columns={youthColumns}
    tablePreferences={tablePreferences}
    table={body}
    actions={addYouthAction}
  />;
}
