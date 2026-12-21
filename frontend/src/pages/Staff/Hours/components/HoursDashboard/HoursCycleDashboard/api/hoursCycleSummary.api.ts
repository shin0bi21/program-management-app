import { apiClient, type RequestOptions } from '../../../../../../../http/client';
import type { HoursCycleSummary, HoursCycleSummaryQuery } from '../../../../../../../../../backend/src/features/staff/hours/dashboard/contracts/hoursDashboard.schemas';

/**
 * Loads one staff member's biweekly average within the selected cycle.
 * @param staffId - Staff member whose readable hours are summarized.
 * @param cycleId - Cycle used for the totals and elapsed pay-period count.
 * @param opts - Request cancellation options.
 * @example getHoursCycleSummaryData(staffId, cycleId, { signal })
 */
export function getHoursCycleSummaryData(
  staffId: HoursCycleSummaryQuery['staffId'],
  cycleId: HoursCycleSummaryQuery['cycleId'],
  opts?: RequestOptions,
): Promise<HoursCycleSummary> {
  const params = new URLSearchParams({ staffId, cycleId });
  return apiClient.get<HoursCycleSummary>(`/hours/cycle-summary?${params}`, opts);
}
