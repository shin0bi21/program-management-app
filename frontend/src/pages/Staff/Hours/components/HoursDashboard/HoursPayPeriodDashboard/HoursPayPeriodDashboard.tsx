import type { ReactNode } from 'react';

import type { StaffReference } from '../../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import { formatShortDateRange } from '../../../../../../common/utils/date';
import { Dashboard } from '../../../../../../common/components/Dashboard/Dashboard';
import MessageOverlay from '../../../../../../common/components/MessageOverlay/MessageOverlay';
import { getErrorMessage } from '../../../../../../http/errors';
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
  const staffId = staff?.id ?? null;
  const query = useHoursPayPeriodData(queryKey, staffId);
  const queryError = staffId ? query.error : null;
  const error = queryError ? getErrorMessage(queryError, 'Could not load pay-period hours.') : null;

  const payPeriod = staffId && !queryError ? query.data : undefined;
  const loading = !ready || Boolean(staffId && !queryError && !payPeriod);
  const payPeriodLabel = payPeriod ? formatShortDateRange(payPeriod.periodStart, payPeriod.periodEnd) : null;
  const breakdownData = staff && payPeriod && payPeriodLabel ? {
    total: payPeriod.totalHours,
    title: `${staff.firstName} ${staff.lastName}`,
    subtitle: payPeriodLabel,
    breakdown: payPeriod.breakdown,
  } : null;

  let content: ReactNode;
  if (queryError) {
    content = <MessageOverlay inline messages={[{
      message: 'Pay-period hours unavailable',
      details: error ?? undefined,
      action: { label: 'Retry', onClick: query.refetch },
    }]} />;
  } else if (!staffId) {
    content = <p className="empty">Select a staff member to view their pay-period hours.</p>;
  }

  return <Dashboard
    title="Hours This Pay Period"
    loading={loading}
    className="hours-summary"
    details={[
      { label: 'Current Pay Period', value: payPeriodLabel },
      { label: 'Hours', value: payPeriod?.totalHours.toFixed(2) },
    ]}
    action={<HoursBreakdownAction
      data={breakdownData}
      scopeKey={JSON.stringify([staff?.id, payPeriod?.periodStart])}
    />}
  >
    {content}
  </Dashboard>;
}
