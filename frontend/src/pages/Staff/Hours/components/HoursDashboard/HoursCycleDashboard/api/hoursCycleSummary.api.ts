import { apiClient, type RequestOptions } from '../../../../../../../http/client';
import type { Hours, HoursCycleSummary } from '../../../../../../../../../backend/src/features/staff/hours/contracts/hours.schemas';

/**
 * Loads one staff member's biweekly average within the selected cycle.
 * @param staffId - Staff member whose readable hours are summarized.
 * @param cycleId - Cycle used for the totals and elapsed pay-period count.
 * @param opts - Request cancellation options.
 * @example getHoursCycleSummaryData(staffId, cycleId, { signal })
 */
export function getHoursCycleSummaryData(
  staffId: Hours['staffId'],
  cycleId: Hours['cycleId'],
  opts?: RequestOptions,
): Promise<HoursCycleSummary> {
  const params = new URLSearchParams({ staffId, cycleId });
  return apiClient.get<HoursCycleSummary>(`/hours/cycle-summary?${params}`, opts);
}
