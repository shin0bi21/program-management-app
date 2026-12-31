import type { StaffReference } from '../../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import { formatShortDateRange } from '../../../../../../common/utils/date';
import { Dashboard } from '../../../../../../common/components/Dashboard/Dashboard';
import HoursBreakdownAction from '../HoursBreakdownAction/HoursBreakdownAction';
import useHoursPayPeriodData from './hooks/useHoursPayPeriodData';
import '../HoursDashboard.css';

interface HoursPayPeriodDashboardProps {
  queryKey: readonly unknown[];
  staff: StaffReference | null;
  ready?: boolean;
}

/**
 * Loads and displays the selected staff member's current pay period, independent of cycle selection.
 * @param props - Staff selection and query namespace.
 * @example <HoursPayPeriodDashboard queryKey={['hours']} staff={staff} />
 */
export default function HoursPayPeriodDashboard({
  queryKey,
  staff,
  ready = true,
}: HoursPayPeriodDashboardProps) {
  const query = useHoursPayPeriodData(queryKey, staff?.id ?? null);
  const payPeriod = query.data;
  const payPeriodLabel = payPeriod ? formatShortDateRange(payPeriod.periodStart, payPeriod.periodEnd) : null;
  const breakdownData = staff && payPeriod && payPeriodLabel ? {
    total: payPeriod.totalHours,
    title: `${staff.firstName} ${staff.lastName}`,
    subtitle: payPeriodLabel,
    breakdown: payPeriod.breakdown,
  } : null;

  return <Dashboard
    title="Hours This Pay Period"
    loading={!ready || query.isLoading}
    loadingLabel="Loading pay-period hours…"
    error={{ message: 'Pay-period hours unavailable', cause: query.error, retry: query.refetch }}
    emptyMessage={staff ? undefined : 'Select a staff member to view their pay-period hours.'}
    className="hours-summary"
    details={[
      { label: 'Current Pay Period', value: payPeriodLabel },
      { label: 'Hours', value: payPeriod?.totalHours.toFixed(2) },
    ]}
    action={<HoursBreakdownAction
      data={breakdownData}
      scopeKey={JSON.stringify([staff?.id, payPeriod?.periodStart])}
    />}
  />;
}
