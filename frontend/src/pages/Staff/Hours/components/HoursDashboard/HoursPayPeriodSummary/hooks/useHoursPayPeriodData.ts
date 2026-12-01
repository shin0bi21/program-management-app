import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { getHoursPayPeriodData, type HoursPayPeriodData } from '../api/hoursPayPeriod.api';
import type { Hours } from '../../../../types';

/**
 * Queries one staff member's current pay-period totals independently of cycle selection.
 * @param queryKey - Page query namespace, with dashboard summaries below its dashboard prefix.
 * @param staffId - Selected staff member; null disables the request.
 * @example useHoursPayPeriodData(['hours'], 'staff-1')
 */
export default function useHoursPayPeriodData(
  queryKey: readonly unknown[],
  staffId: Hours['staffId'] | null,
): UseQueryResult<HoursPayPeriodData> {
  return useQuery({
    queryKey: [...queryKey, 'dashboard', 'pay-period', staffId],
    queryFn: ({ signal }) => getHoursPayPeriodData(staffId!, { signal }),
    enabled: Boolean(staffId),
  });
}
