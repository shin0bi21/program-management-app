import { useQuery } from '@tanstack/react-query';

import { getHoursCycleSummaryData } from '../api/hoursCycleSummary.api';
import type { HoursCycleSummaryQuery } from '../../../../../../../../../backend/src/features/staff/hours/dashboard/contracts/hoursDashboard.schemas';

/**
 * Queries one staff member's biweekly summary independently of pay-period selection.
 * @param queryKey - Page query namespace, with dashboard summaries below its dashboard prefix.
 * @param staffId - Selected staff member; null disables the request.
 * @param cycleId - Selected cycle; null disables the request.
 * @example useHoursCycleSummaryData(['hours'], 'staff-1', 'cycle-1')
 */
export default function useHoursCycleSummaryData(
  queryKey: readonly unknown[],
  staffId: HoursCycleSummaryQuery['staffId'] | null,
  cycleId: HoursCycleSummaryQuery['cycleId'] | null,
) {
  return useQuery({
    queryKey: [...queryKey, 'dashboard', 'cycle-summary', staffId, cycleId],
    queryFn: ({ signal }) => getHoursCycleSummaryData(staffId!, cycleId!, { signal }),
    enabled: Boolean(staffId && cycleId),
  });
}
