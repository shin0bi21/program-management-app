import PageContainer from '../../../common/components/PageContainer/PageContainer';
import useRecordSelection from '../../../common/components/PageContainer/hooks/useRecordSelection';
import MessageOverlay from '../../../common/components/MessageOverlay/MessageOverlay';
import IntakeInformationDashboard from './components/LeadDashboard/IntakeInformationDashboard/IntakeInformationDashboard';
import LeadNotesDashboard from './components/LeadDashboard/LeadNotesDashboard/LeadNotesDashboard';
import LeadTable from './components/LeadTable/LeadTable';
import { useProgramReferences } from '../../../common/features/referenceData/hooks/useReferenceData';
import { getErrorMessage } from '../../../http/errors';
import useLeadPreferences from './hooks/preferences/useLeadPreferences';
import type { Lead } from '../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';

const LEAD_QUERY_KEY = ['leads'] as const;

/**
 * Displays leads from the public signup form with current saved selection and independent edit drafts.
 * @example <Leads />
 */
export default function Leads() {
  // Page data and preferences.
  const programData = useProgramReferences();
  const preferences = useLeadPreferences(programData);

  // Selection.
  const selection = useRecordSelection<Lead>();

  // Page messages.
  const pageMessages = [
    preferences.error,
    programData.error ? getErrorMessage(programData.error, 'Could not load programs') : null,
  ];

  // Dashboard.
  const dashboardContainer = (
    <>
      <IntakeInformationDashboard lead={selection.selectedRecord} />
      <LeadNotesDashboard lead={selection.selectedRecord} />
    </>
  );

  // Page body.
  const body = (
    <LeadTable
      queryKey={LEAD_QUERY_KEY}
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
