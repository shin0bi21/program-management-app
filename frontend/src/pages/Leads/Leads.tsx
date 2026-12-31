import { useAuth } from '../../auth/session';
import PageContainer from '../../common/components/PageContainer/PageContainer';
import MessageOverlay from '../../common/components/MessageOverlay/MessageOverlay';
import ContactDashboard from '../../common/features/ContactDashboard/ContactDashboard';
import IntakeInformationDashboard from './components/LeadDashboard/IntakeInformationDashboard/IntakeInformationDashboard';
import LeadNotesDashboard from './components/LeadDashboard/LeadNotesDashboard/LeadNotesDashboard';
import LeadTable from './components/LeadTable/LeadTable';
import useLeadActions from './hooks/actions/useLeadActions';
import { useProgramReferences } from '../../common/features/referenceData/hooks/useReferenceData';
import { getErrorMessage } from '../../http/errors';
import useLeadPreferences from './hooks/preferences/useLeadPreferences';
import useLeadSelection from './hooks/selection/useLeadSelection';

const LEAD_TABLE_QUERY_KEY = ['leads', 'table'] as const;

/**
 * Displays leads from the public signup form with current saved selection and independent edit drafts.
 * @example <Leads />
 */
export default function Leads() {
  // Permissions and services.
  const { permissions } = useAuth();
  const canWrite = permissions.includes('write:outreach');

  // Page data and preferences.
  const programData = useProgramReferences();
  const preferences = useLeadPreferences(programData);

  // Selection and actions.
  const selection = useLeadSelection();
  const actions = useLeadActions({
    tableQueryKey: LEAD_TABLE_QUERY_KEY,
    onLeadRemoved: selection.removeSelectedLead,
    onLeadSynced: selection.updateSelectedLead,
  });

  // Page messages.
  const pageMessages = [
    preferences.error,
    programData.error ? getErrorMessage(programData.error, 'Could not load programs') : null,
    actions.actionError,
  ];

  // Dashboard.
  const dashboardContainer = (
    <>
      <ContactDashboard
        contact={selection.selectedLead ? {
          phoneNumber: selection.selectedLead.contactPhoneNumber,
          relationship: selection.selectedLead.contactRelationship,
        } : null}
        recordName="lead"
        selected={selection.selectedLead !== null}
      />
      <IntakeInformationDashboard lead={selection.selectedLead} />
      <LeadNotesDashboard
        lead={selection.selectedLead}
        canWrite={canWrite}
      />
    </>
  );

  // Page body.
  const body = (
    <LeadTable
      queryKey={LEAD_TABLE_QUERY_KEY}
      canWrite={canWrite}
      actions={actions}
      filters={preferences.appliedFilters}
      preferences={preferences.table}
      selection={selection}
      ready={preferences.ready}
    />
  );

  return <>
    <MessageOverlay messages={pageMessages} />
    <PageContainer
      title="Leads"
      ariaLabel="Leads"
      preferences={preferences}
      search={{ label: 'Search leads', placeholder: 'Search youth or school' }}
      dashboardContainer={dashboardContainer}
      table={body}
    />
  </>;
}
