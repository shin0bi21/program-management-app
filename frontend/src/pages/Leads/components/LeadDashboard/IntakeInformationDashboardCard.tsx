import type { ReactElement } from 'react';
import { DashboardCard } from '../../../../common/components/DashboardCard/DashboardCard';
import type { Lead } from '../../types';

interface IntakeInformationDashboardCardProps {
  notes?: Lead['notes'];
  selected: boolean;
}

/**
 * Displays the intake information submitted with the selected lead.
 * @param props - Optional intake notes and whether a lead row is currently selected.
 * @example <IntakeInformationDashboardCard notes={lead.notes} selected />
 */
export default function IntakeInformationDashboardCard({
  notes,
  selected,
}: IntakeInformationDashboardCardProps): ReactElement {
  return (
    <DashboardCard title="Intake Information">
      <p className={!selected || !notes?.trim() ? 'dashboard-card__empty' : undefined}>
        {!selected ? 'Select a lead to view intake information.' : notes?.trim() || 'No intake information recorded.'}
      </p>
    </DashboardCard>
  );
}
