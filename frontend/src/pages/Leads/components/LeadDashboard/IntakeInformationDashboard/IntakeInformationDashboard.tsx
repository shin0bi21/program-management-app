import { Dashboard } from '../../../../../common/components/Dashboard/Dashboard';
import type { Lead } from '../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';

interface IntakeInformationDashboardProps {
  notes?: Lead['notes'];
  selected: boolean;
}

/**
 * Displays the intake information submitted with the selected lead.
 * @param props - Optional intake notes and whether a lead row is currently selected.
 * @example <IntakeInformationDashboard notes={lead.notes} selected />
 */
export default function IntakeInformationDashboard({
  notes,
  selected,
}: IntakeInformationDashboardProps) {
  return (
    <Dashboard title="Intake Information">
      <p className={!selected || !notes?.trim() ? 'empty' : undefined}>
        {!selected ? 'Select a lead to view intake information.' : notes?.trim() || 'No intake information recorded.'}
      </p>
    </Dashboard>
  );
}
