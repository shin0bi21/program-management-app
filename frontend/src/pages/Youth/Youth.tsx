import { useCallback, useState, type ReactElement } from 'react';
import { useAuth } from '../../auth/authContext';
import useTablePreferences from '../../common/features/Preferences/device/table/useTablePreferences';
import PageContainer from '../../common/components/PageContainer/PageContainer';
import Button from '../../common/components/Button/Button';
import { type PageMessageValue } from '../../common/components/PageMessageOverlay/PageMessageOverlay';
import SchoolModal from '../../common/features/SchoolModal/SchoolModal';
import useSchoolModal from '../../common/features/SchoolModal/hooks/useSchoolModal';
import YouthModal from './components/YouthModal/YouthModal';
import { YOUTH_TABLE_KEYS, type YouthProfile } from './types';
import ProfileNoteDialogs from './components/ProfileNotes/ProfileNoteDialogs';
import useProfileNotes from './components/ProfileNotes/useProfileNotes';
import ContactDashboardCard from '../../common/features/ContactDashboardCard/ContactDashboardCard';
import YouthAttendanceDashboardCard from './components/YouthDashboard/YouthAttendanceDashboardCard/YouthAttendanceDashboardCard';
import YouthNotesDashboardCard from './components/YouthDashboard/YouthNotesDashboardCard/YouthNotesDashboardCard';
import YouthTable from './components/YouthTable/YouthTable';
import useYouthTable from './components/YouthTable/hooks/useYouthTable';
import { useYouthActions } from './hooks/actions/useYouthActions';
import { useYouthSelection } from './hooks/selection/useYouthSelection';
import useYouthPreferences from './hooks/preferences/useYouthPreferences';
import useYouthReferenceData from './hooks/data/useYouthReferenceData';
import { getErrorMessage } from '../../http/errors';

/**
 * Coordinates saved Youth selection, collection preferences, and profile workflows.
 * @example <Youth /> // selected profiles remain available when table filters change
 */
export default function Youth(): ReactElement {
  // Page-local errors.
  const [viewError, setViewError] = useState<PageMessageValue>(null);

  // Permissions and services.
  const { permissions } = useAuth();
  const canWrite = permissions.includes('write:youth_profiles');
  const canReadAttendance = permissions.includes('read:attendance') && permissions.includes('read:sessions');
  const canManageAttendance = canReadAttendance && permissions.includes('write:attendance');
  const canViewAttendanceReport = permissions.includes('read:programs')
    && permissions.includes('read:attendance')
    && permissions.includes('read:sessions');

  // Reference data and preferences.
  const { programData, cycleData, schoolData } = useYouthReferenceData();
  const preferences = useYouthPreferences({ programData, cycleData, schoolData });
  const tablePreferences = useTablePreferences({
    key: 'youth-profile-filters',
    tableKeys: YOUTH_TABLE_KEYS,
    defaultSorting: { key: 'firstName', direction: 'asc' },
  });

  // Selection and selection-dependent workflow synchronization.
  const { selectedProfile, selectedProfileId, selectProfile, updateSelectedProfile } = useYouthSelection();

  // Page actions.
  const { reconcileCreatedYouth, reconcileSavedYouth, reconcileAttendance } = useYouthActions(updateSelectedProfile);

  // Profile-note actions and dialogs.
  const profileNotes = useProfileNotes(selectedProfileId);
  const openProfileNoteEditor = profileNotes.openEditor;

  // Youth modal.
  const [modalTarget, setModalTarget] = useState<YouthProfile | 'new' | null>(null);
  const isYouthModalOpen = modalTarget !== null;
  const modalYouthData = modalTarget && modalTarget !== 'new' ? modalTarget : undefined;
  const schoolModal = useSchoolModal();
  const closeYouthModal = () => {
    schoolModal.close();
    setModalTarget(null);
  };

  // Primary-contact modal.
  const [contactTarget, setContactTarget] = useState<YouthProfile | null>(null);
  const isContactModalOpen = contactTarget !== null;
  const closeContactModal = () => setContactTarget(null);

  // Table configuration.
  const addProfileNote = useCallback((youthId: string) => {
    openProfileNoteEditor('new', youthId);
  }, [openProfileNoteEditor]);
  const { columns: youthColumns } = useYouthTable({
    canWrite,
    onEdit: setModalTarget,
    onAddNote: addProfileNote,
  });

  // Page messages.
  const pageMessages: PageMessageValue[] = [
    preferences.error,
    programData.error ? getErrorMessage(programData.error, 'Could not load programs') : null,
    cycleData.error ? getErrorMessage(cycleData.error, 'Could not load cycles') : null,
    schoolData.error ? getErrorMessage(schoolData.error, 'Could not load schools') : null,
    viewError,
  ];

  // Dashboard.
  const dashboard = (
    <>
      <ContactDashboardCard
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
          onClick={() => { if (selectedProfile) setContactTarget(selectedProfile); }}
        >Manage</Button> : undefined}
      />
      {canReadAttendance && <YouthAttendanceDashboardCard
        youthId={selectedProfileId}
        canManage={canManageAttendance}
        youth={selectedProfile}
        onSaved={reconcileAttendance}
        canViewReport={canViewAttendanceReport}
      />}
      <YouthNotesDashboardCard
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
      columns={youthColumns}
      filters={preferences.appliedFilters}
      preferences={tablePreferences}
      selectedProfileId={selectedProfileId}
      onRowSelect={selectProfile}
      onMessageChange={setViewError}
    />
  );

  // Actions and dialogs.
  const youthModal = (
    <YouthModal
      isOpen={isYouthModalOpen}
      suspended={schoolModal.action !== null}
      onManageSchool={schoolModal.open}
      youthData={modalYouthData}
      onClose={closeYouthModal}
      onSuccess={modalTarget === 'new' ? reconcileCreatedYouth : reconcileSavedYouth}
    />
  );

  const schoolDialog = (
    <SchoolModal workflow={schoolModal} />
  );

  const contactModal = (
    <YouthModal
      isOpen={isContactModalOpen}
      youthData={contactTarget ?? undefined}
      mode="contact"
      onClose={closeContactModal}
      onSuccess={reconcileSavedYouth}
    />
  );

  const noteDialogs = (
    <ProfileNoteDialogs
      editorTarget={profileNotes.editorTarget}
      selectedNote={profileNotes.selectedNote}
      canManage={canWrite}
      confirmAction={profileNotes.confirmAction}
      onCloseEditor={profileNotes.closeEditor}
      onSaved={profileNotes.handleSaved}
      onCloseDetails={profileNotes.closeDetails}
      onEdit={profileNotes.openEditor}
      onRequestDelete={profileNotes.requestDelete}
      onCloseConfirmation={profileNotes.closeConfirmation}
    />
  );

  const addYouthAction = canWrite ? <Button onClick={() => setModalTarget('new')}>+ Add</Button> : undefined;

  return <>
    <PageContainer
      title="Profiles"
      ariaLabel="Youth profiles"
      loadingLabel="Loading saved youth preferences…"
      messages={pageMessages}
      preferences={preferences}
      search={{ label: 'Search youth', placeholder: 'Search youth, school, or program' }}
      dashboard={dashboard}
      columns={youthColumns}
      tablePreferences={tablePreferences}
      table={body}
      actions={addYouthAction}
    />
    {youthModal}
    {schoolDialog}
    {contactModal}
    {noteDialogs}
  </>;
}
