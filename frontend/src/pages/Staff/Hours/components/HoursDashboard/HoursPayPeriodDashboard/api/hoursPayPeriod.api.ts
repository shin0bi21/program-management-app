import { apiClient, type RequestOptions } from '../../../../../../../http/client';
import type { Hours, HoursPayPeriod } from '../../../../../../../../../backend/src/features/staff/hours/contracts/hours.schemas';

/**
 * Loads one staff member's current pay-period totals independently of the selected cycle.
 * @param staffId - Staff member whose readable hours are summarized.
 * @param opts - Request cancellation options.
 * @example getHoursPayPeriodData(staffId, { signal })
 */
export function getHoursPayPeriodData(
  staffId: Hours['staffId'],
  opts?: RequestOptions,
): Promise<HoursPayPeriod> {
  const params = new URLSearchParams({ staffId });

  return apiClient.get<HoursPayPeriod>(`/hours/pay-period?${params}`, opts);
}
