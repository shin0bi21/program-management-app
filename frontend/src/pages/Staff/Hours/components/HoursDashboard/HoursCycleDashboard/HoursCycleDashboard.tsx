
import type { StaffReference } from '../../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import type { CycleReference } from '../../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import Dashboard from '../../../../../../common/components/Dashboard/Dashboard';
import useOpenModal from '../../../../../../common/components/Modal/hooks/useOpenModal';
import HoursBreakdownModal from '../HoursBreakdownModal/HoursBreakdownModal';
import useHoursCycleSummaryData from './hooks/useHoursCycleSummaryData';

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

  const query = useHoursCycleSummaryData(queryKey, staff?.id ?? null, cycle?.id ?? null);
  const summary = query.data;
  const breakdownData = staff && cycle && summary ? {
    total: summary.averageHours,
    title: `${staff.firstName} ${staff.lastName}`,
    subtitle: `${cycle.title} · Biweekly Average`,
    breakdown: summary.breakdown,
  } : null;
  const openModal = useOpenModal(breakdownData ? JSON.stringify([staff?.id, cycle?.id]) : undefined);
  let emptyMessage: string | undefined;
  if (!staff) emptyMessage = 'Select a staff member to view their cycle hours.';
  else if (!cycle) emptyMessage = 'No current cycle is available.';

  return <Dashboard
    title={`Average Biweekly Hours${cycle ? ` - ${cycle.title}` : ''}`}
    loading={!ready || query.isLoading}
    loadingLabel="Loading cycle hours…"
    error={{ message: 'Cycle hours unavailable', cause: query.error, retry: query.refetch }}
    emptyMessage={emptyMessage}
    details={[
      { label: 'Cycle', value: cycle?.title },
      { label: 'Biweekly Average', value: summary?.averageHours.toFixed(2) },
    ]}
    actions={[{
      label: 'See Breakdown',
      disabled: !breakdownData,
      onClick: () => { if (breakdownData) openModal(HoursBreakdownModal, breakdownData); },
    }]}
  />;
}
