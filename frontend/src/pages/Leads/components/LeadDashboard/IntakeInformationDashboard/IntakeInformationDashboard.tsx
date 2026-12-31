import { Dashboard } from '../../../../../common/components/Dashboard/Dashboard';
import type { Lead } from '../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';

interface IntakeInformationDashboardProps {
  lead: Lead | null;
}

/**
 * Displays the intake information submitted with the selected lead.
 * @param props.lead - Selected lead, or null when no row is selected.
 * @example <IntakeInformationDashboard lead={selection.selectedLead} />
 */
export default function IntakeInformationDashboard({ lead }: IntakeInformationDashboardProps) {
  const notes = lead?.notes?.trim();

  return <Dashboard
    title="Intake Information"
    emptyMessage={lead ? 'No intake information recorded.' : 'Select a lead to view intake information.'}
  >
    {notes ? <p>{notes}</p> : undefined}
  </Dashboard>;
}
