import { useCallback } from 'react';
import { useAuth } from '../../auth/session';
import PageContainer from '../../common/components/PageContainer/PageContainer';
import Button from '../../common/components/Button/Button';
import MessageOverlay, { type MessageValue } from '../../common/components/MessageOverlay/MessageOverlay';
import useProfileNotes from './components/ProfileNotes/useProfileNotes';
import ContactDashboard from '../../common/features/ContactDashboard/ContactDashboard';
import YouthNotesDashboard from './components/YouthDashboard/YouthNotesDashboard/YouthNotesDashboard';
import YouthTable from './components/YouthTable/YouthTable';
import { useYouthActions } from './hooks/actions/useYouthActions';
import { useYouthSelection } from './hooks/selection/useYouthSelection';
import useYouthPreferences from './hooks/preferences/useYouthPreferences';
import useYouthReferenceData from './hooks/data/useYouthReferenceData';
import { getErrorMessage } from '../../http/errors';

const YOUTH_TABLE_QUERY_KEY = ['youth', 'table'] as const;

/**
 * Coordinates saved Youth selection, collection preferences, and profile workflows.
 * @example <Youth /> // selected profiles remain available when table filters change
 */
export default function Youth() {
  // Permissions and services.
  const { permissions } = useAuth();
  const canWrite = permissions.includes('write:youth_profiles');

  // Reference data and preferences.
  const { programData, cycleData, schoolData } = useYouthReferenceData();
  const preferences = useYouthPreferences({ programData, cycleData, schoolData });

  // Selection and selection-dependent workflow synchronization.
  const selection = useYouthSelection();
  const { selectedProfile } = selection;

  // Page actions.
  const actions = useYouthActions({
    youthTableQueryKey: YOUTH_TABLE_QUERY_KEY,
    onYouthSynced: selection.updateSelectedProfile,
  });

  // Row action: adds a note for any youth without selecting them.
  const { openEditor: openProfileNoteEditor } = useProfileNotes(selection.selectedProfileId);
  const addProfileNote = useCallback((youthId: string) => {
    openProfileNoteEditor('new', youthId);
  }, [openProfileNoteEditor]);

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
        recordName="youth"
        selected={selectedProfile !== null}
        action={canWrite ? <Button
          size="sm"
          variant="secondary"
          disabled={!selectedProfile}
          aria-label="Manage primary contact"
          onClick={() => { if (selectedProfile) actions.editContact(selectedProfile); }}
        >Manage</Button> : undefined}
      />
      <YouthNotesDashboard
        youth={selectedProfile}
        canWrite={canWrite}
      />
    </>
  );

  // Page body.
  const body = (
    <YouthTable
      queryKey={YOUTH_TABLE_QUERY_KEY}
      canWrite={canWrite}
      actions={{ editYouth: actions.editYouth, addNote: addProfileNote }}
      filters={preferences.appliedFilters}
      preferences={preferences.table}
      selection={selection}
      ready={preferences.ready}
    />
  );

  const addYouthAction = canWrite ? <Button onClick={actions.addYouth}>+ Add</Button> : undefined;

  return <>
    <MessageOverlay messages={pageMessages} />
    <PageContainer
      title="Profiles"
      ariaLabel="Youth profiles"
      preferences={preferences}
      search={{ label: 'Search youth', placeholder: 'Search youth, school, or program' }}
      dashboardContainer={dashboardContainer}
      table={body}
      actions={addYouthAction}
    />
  </>;
}
