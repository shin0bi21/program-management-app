import { useState } from 'react';
import { Temporal } from 'temporal-polyfill';
import type { CycleReference } from '../../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { StaffReference } from '../../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import { formatShortDateRange } from '../../../../../../common/utils/date';
import Dashboard from '../../../../../../common/components/Dashboard/Dashboard';
import useOpenModal from '../../../../../../common/components/Modal/hooks/useOpenModal';
import HoursBreakdownModal from '../HoursBreakdownModal/HoursBreakdownModal';
import useHoursPayPeriodData from './hooks/useHoursPayPeriodData';

interface HoursPayPeriodDashboardProps {
  queryKey: readonly unknown[];
  staff: StaffReference | null;
  cycles: readonly CycleReference[];
  ready?: boolean;
}

/**
 * Shows the selected staff member's hours for one pay period, starting on the current one.
 * The arrows browse earlier periods, from the one the earliest cycle starts in up to the current one.
 * @param props - Staff selection, cycle references, and query namespace.
 * @example <HoursPayPeriodDashboard queryKey={['hours']} staff={staff} cycles={cycles} />
 */
export default function HoursPayPeriodDashboard({
  queryKey,
  staff,
  cycles,
  ready = true,
}: HoursPayPeriodDashboardProps) {
  // One date per step back, so going forward reuses each period already loaded. Empty shows the current period.
  const [dates, setDates] = useState<readonly string[]>([]);
  const query = useHoursPayPeriodData(queryKey, staff?.id ?? null, dates[dates.length - 1]);
  const payPeriod = query.data;
  const payPeriodLabel = payPeriod ? formatShortDateRange(payPeriod.periodStart, payPeriod.periodEnd) : null;
  const hasPrevious = payPeriod && cycles.some(cycle => cycle.startsOn < payPeriod.periodStart);
  const breakdownData = staff && payPeriod && payPeriodLabel ? {
    total: payPeriod.totalHours,
    title: `${staff.firstName} ${staff.lastName}`,
    subtitle: payPeriodLabel,
    breakdown: payPeriod.breakdown,
  } : null;
  const openModal = useOpenModal(breakdownData ? JSON.stringify([staff?.id, payPeriod?.periodStart]) : undefined);

  return <Dashboard
    title="Pay Period Hours"
    loading={!ready || query.isLoading}
    loadingLabel="Loading pay-period hours…"
    error={{ message: 'Pay-period hours unavailable', cause: query.error, retry: query.refetch }}
    emptyMessage={staff ? undefined : 'Select a staff member to view their pay-period hours.'}
    details={[
      { label: 'Pay Period', value: payPeriodLabel },
      { label: 'Hours', value: payPeriod?.totalHours.toFixed(2) },
    ]}
    navigation={{
      label: 'pay period',
      onPrevious: hasPrevious
        ? () => setDates([...dates, Temporal.PlainDate.from(payPeriod.periodStart).subtract({ days: 1 }).toString()])
        : undefined,
      onNext: dates.length ? () => setDates(dates.slice(0, -1)) : undefined,
    }}
    actions={[{
      label: 'View',
      disabled: !breakdownData,
      onClick: () => { if (breakdownData) openModal(HoursBreakdownModal, breakdownData); },
    }]}
  />;
}
