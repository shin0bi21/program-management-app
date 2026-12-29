import type { ReactNode } from 'react';

import type { StaffReference } from '../../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import type { CycleReference } from '../../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import { Dashboard } from '../../../../../../common/components/Dashboard/Dashboard';
import MessageOverlay from '../../../../../../common/components/MessageOverlay/MessageOverlay';
import { getErrorMessage } from '../../../../../../http/errors';
import HoursBreakdownAction from '../HoursBreakdownAction/HoursBreakdownAction';
import useHoursCycleSummaryData from './hooks/useHoursCycleSummaryData';
import '../HoursDashboard.css';

interface HoursCycleDashboardProps {
  queryKey: readonly unknown[];
  staff: StaffReference | null;
  cycles: readonly CycleReference[];
  ready?: boolean;
}

/**
 * Loads and displays the selected staff member's cycle average, independent of the pay-period query.
 * Uses the first active cycle from shared references; entry placement and collection
 * filters do not change the reporting cycle. Without an active cycle, no summary is loaded.
 * @param props - Shared staff, ordered cycle references, and query namespace.
 * @example <HoursCycleDashboard queryKey={['hours']} staff={staff} cycles={cycles} />
 */
export default function HoursCycleDashboard({
  queryKey,
  staff,
  cycles,
  ready = true,
}: HoursCycleDashboardProps) {
  const cycle = cycles.find(candidate => candidate.status === 'active') ?? null;

  const staffId = staff?.id ?? null;
  const cycleId = cycle?.id ?? null;
  const hasScope = Boolean(staffId && cycleId);
  const query = useHoursCycleSummaryData(queryKey, staffId, cycleId);
  const queryError = hasScope ? query.error : null;
  const error = queryError ? getErrorMessage(queryError, 'Could not load cycle hours.') : null;

  const summary = hasScope && !queryError ? query.data : undefined;
  const loading = !ready || (hasScope && !queryError && !summary);
  const breakdownData = staff && cycle && summary ? {
    total: summary.averageHours,
    title: `${staff.firstName} ${staff.lastName}`,
    subtitle: `${cycle.title} · Biweekly Average`,
    breakdown: summary.breakdown,
  } : null;
  const emptyMessage = staff
    ? 'No current cycle is available.'
    : 'Select a staff member to view their cycle hours.';

  let content: ReactNode;
  if (queryError) {
    content = <MessageOverlay inline messages={[{
      message: 'Cycle hours unavailable',
      details: error ?? undefined,
      action: { label: 'Retry', onClick: query.refetch },
    }]} />;
  } else if (!hasScope) {
    content = <p className="empty">{emptyMessage}</p>;
  }

  return <Dashboard
    title={`Average Biweekly Hours${cycle ? ` - ${cycle.title}` : ''}`}
    loading={loading}
    className="hours-summary"
    details={[
      { label: 'Cycle', value: cycle?.title },
      { label: 'Biweekly Average', value: summary?.averageHours.toFixed(2) },
    ]}
    action={<HoursBreakdownAction
      data={breakdownData}
      scopeKey={JSON.stringify([staff?.id, cycle?.id])}
    />}
  >
    {content}
  </Dashboard>;
}
