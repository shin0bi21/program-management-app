import { useMemo } from 'react';
import { useAuth } from '../../auth/authContext';
import useTablePreferences from '../../common/features/Preferences/device/table/useTablePreferences';
import Button from '../../common/components/Button/Button';
import PageContainer from '../../common/components/PageContainer/PageContainer';
import ConfirmModal from '../../common/components/ConfirmModal/ConfirmModal';
import ContactDashboard from '../../common/features/ContactDashboard/ContactDashboard';
import IntakeInformationDashboard from './components/LeadDashboard/IntakeInformationDashboard';
import LeadNotesDashboard from './components/LeadDashboard/LeadNotesDashboard/LeadNotesDashboard';
import LeadTable from './components/LeadTable/LeadTable';
import useLeadTable from './components/LeadTable/hooks/useLeadTable';
import LeadModal from './components/LeadModal/LeadModal';
import SignUpLeadModal from './components/SignUpLeadModal/SignUpLeadModal';
import useLeadActions from './hooks/actions/useLeadActions';
import { useProgramReferences } from '../../common/features/referenceData/hooks/useReferenceData';
import { getErrorMessage } from '../../http/errors';
import useLeadPreferences from './hooks/preferences/useLeadPreferences';
import useLeadSelection from './hooks/selection/useLeadSelection';
import type { LeadOrigin } from '../../../../backend/src/contracts/outreach/leads/lead.schemas';
import { LEAD_TABLE_KEYS } from './types';

const LEADS_QUERY_KEY = ['leads'] as const;
const LEAD_SIGNUP_COHORTS_QUERY_KEY = ['lead-signup-programCycles'] as const;

interface LeadsProps {
  origin: LeadOrigin;
}

/**
 * Displays outreach leads with current saved selection and independent edit drafts.
 * @param props - The internal or external outreach collection to display.
 * @example <Leads origin="external" />
 */
export default function Leads({ origin }: LeadsProps) {
  // Permissions and services.
  const { permissions } = useAuth();
  const canWrite = permissions.includes('write:outreach');

  // Page data and preferences.
  const preferenceKey = origin === 'external' ? 'outreach-external-leads-filters' : 'outreach-internal-leads-filters';
  const tableQueryKey = useMemo(() => [...LEADS_QUERY_KEY, 'table', origin] as const, [origin]);
  const programData = useProgramReferences();
  const programError = programData.error ? getErrorMessage(programData.error, 'Could not load programs') : '';
  const preferences = useLeadPreferences(
    origin,
    preferenceKey,
    programData.data ?? [],
    programData.isLoading,
    programError,
  );
  const tablePreferences = useTablePreferences({
    key: preferenceKey,
    tableKeys: LEAD_TABLE_KEYS,
    defaultSorting: { key: 'created', direction: 'desc' },
  });

  // Selection and actions.
  const selection = useLeadSelection();
  const actions = useLeadActions({
    tableQueryKey,
    onLeadRemoved: selection.removeSelectedLead,
    onLeadSynced: selection.updateSelectedLead,
  });

  // Table configuration.
  const columns = useLeadTable({
    origin,
    canWrite,
    actions,
  });

  // Derived presentation.
  const viewTitle = origin === 'external' ? 'External Leads' : 'Internal Leads';
  const editedLead = actions.leadModal.target?.mode === 'edit' ? actions.leadModal.target.lead : undefined;

  // Page messages.
  const pageMessages = [preferences.error, programError, actions.actionError];

  // Dashboard.
  const dashboardContainer = (
    <>
      <ContactDashboard
        contact={selection.selectedLead ? {
          phoneNumber: selection.selectedLead.contactPhoneNumber,
          relationship: selection.selectedLead.contactRelationship,
        } : null}
        selected={selection.selectedLead !== null}
      />
      <IntakeInformationDashboard
        notes={selection.selectedLead?.notes}
        selected={selection.selectedLead !== null}
      />
      <LeadNotesDashboard
        queryKey={LEADS_QUERY_KEY}
        lead={selection.selectedLead}
        canWrite={canWrite}
      />
    </>
  );

  // Page body.
  const body = (
    <LeadTable
      queryKey={tableQueryKey}
      columns={columns}
      filters={preferences.appliedFilters}
      preferences={tablePreferences}
      selection={selection}
    />
  );

  // Actions and dialogs.
  const leadModal = actions.leadModal.target && (
    <LeadModal
      key={editedLead?.id ?? 'new'}
      lead={editedLead}
      onClose={actions.leadModal.close}
      onSave={actions.leadModal.save}
    />
  );

  const signUpModal = actions.signUpModal.target && (
    <SignUpLeadModal
      key={actions.signUpModal.target.id}
      queryKey={LEAD_SIGNUP_COHORTS_QUERY_KEY}
      lead={actions.signUpModal.target}
      onClose={actions.signUpModal.close}
      onSave={actions.signUpModal.save}
    />
  );

  const confirmationModal = (
    <ConfirmModal
      action={actions.confirmation.action}
      onClose={actions.confirmation.close}
    />
  );

  const addLeadAction = canWrite && origin === 'internal'
    ? <Button onClick={actions.add}>+ Add</Button>
    : undefined;

  return <>
    <PageContainer
      title={viewTitle}
      ariaLabel={viewTitle}
      loadingLabel="Loading saved lead preferences…"
      messages={pageMessages}
      preferences={preferences}
      search={{ label: 'Search leads', placeholder: 'Search youth or school' }}
      dashboardContainer={dashboardContainer}
      columns={columns}
      tablePreferences={tablePreferences}
      table={body}
      actions={addLeadAction}
    />
    {leadModal}
    {signUpModal}
    {confirmationModal}
  </>;
}
