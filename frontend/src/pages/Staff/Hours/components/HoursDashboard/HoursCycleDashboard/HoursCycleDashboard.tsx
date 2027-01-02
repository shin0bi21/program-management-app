
import { useState } from 'react';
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
 * Shows the selected staff member's biweekly average for one cycle, starting on the current one.
 * The arrows browse earlier cycles and back. Without an active cycle it starts on None and loads no summary.
 * Entry placement and collection filters do not change the cycle.
 * @param props - Staff selection, cycle references ordered newest first, and query namespace.
 * @example <HoursCycleDashboard queryKey={['hours']} staff={staff} cycles={cycles} />
 */
export default function HoursCycleDashboard({
  queryKey,
  staff,
  cycles,
  ready = true,
}: HoursCycleDashboardProps) {
  const [stepsBack, setStepsBack] = useState(0);
  const currentIndex = cycles.findIndex(candidate => candidate.status === 'active');
  const earlierCycles = cycles.slice(currentIndex + 1).filter(candidate => candidate.status !== 'upcoming');
  const cycle = (stepsBack ? earlierCycles[stepsBack - 1] : cycles[currentIndex]) ?? null;

  const query = useHoursCycleSummaryData(queryKey, staff?.id ?? null, cycle?.id ?? null);
  const summary = query.data;
  const breakdownData = staff && cycle && summary ? {
    total: summary.averageHours,
    title: `${staff.firstName} ${staff.lastName}`,
    subtitle: `${cycle.title} · Biweekly Average`,
    breakdown: summary.breakdown,
  } : null;
  const openModal = useOpenModal(breakdownData ? JSON.stringify([staff?.id, cycle?.id]) : undefined);

  return <Dashboard
    title={`Average Biweekly Hours${cycle ? ` - ${cycle.title}` : ''}`}
    loading={!ready || query.isLoading}
    loadingLabel="Loading cycle hours…"
    error={{ message: 'Cycle hours unavailable', cause: query.error, retry: query.refetch }}
    emptyMessage={staff ? undefined : 'Select a staff member to view their cycle hours.'}
    details={[
      { label: 'Cycle', value: cycle?.title ?? 'None' },
      { label: 'Biweekly Average', value: summary?.averageHours.toFixed(2) },
    ]}
    navigation={{
      label: 'cycle',
      onPrevious: staff && stepsBack < earlierCycles.length ? () => setStepsBack(stepsBack + 1) : undefined,
      onNext: staff && stepsBack ? () => setStepsBack(stepsBack - 1) : undefined,
    }}
    actions={[{
      label: 'View',
      disabled: !breakdownData,
      onClick: () => { if (breakdownData) openModal(HoursBreakdownModal, breakdownData); },
    }]}
  />;
}
