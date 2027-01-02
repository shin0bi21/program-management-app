import { useQuery } from '@tanstack/react-query';

import { getHoursPayPeriodData } from '../api/hoursPayPeriod.api';
import type { HoursPayPeriodQuery } from '../../../../../../../../../backend/src/features/staff/hours/dashboard/contracts/hoursDashboard.schemas';

/**
 * Queries one staff member's selected pay-period totals independently of cycle selection.
 * @param queryKey - Page query namespace, with dashboard summaries below its dashboard prefix.
 * @param staffId - Selected staff member; null disables the request.
 * @param date - Date within the requested period, omitted for the current period.
 * @example useHoursPayPeriodData(['hours'], 'staff-1')
 */
export default function useHoursPayPeriodData(
  queryKey: readonly unknown[],
  staffId: HoursPayPeriodQuery['staffId'] | null,
  date?: HoursPayPeriodQuery['date'],
) {
  return useQuery({
    queryKey: [...queryKey, 'dashboard', 'pay-period', staffId, date],
    queryFn: ({ signal }) => getHoursPayPeriodData({ staffId: staffId!, date }, { signal }),
    enabled: Boolean(staffId),
  });
}
