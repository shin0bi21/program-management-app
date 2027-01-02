import { apiClient, type RequestOptions } from '../../../../../../../http/client';
import type { HoursPayPeriod, HoursPayPeriodQuery } from '../../../../../../../../../backend/src/features/staff/hours/dashboard/contracts/hoursDashboard.schemas';

/**
 * Loads the pay period containing the requested date, defaulting to the current period.
 * @param query - Staff member and optional calendar date.
 * @param opts - Request cancellation options.
 * @example getHoursPayPeriodData({ staffId, date: '2026-08-02' }, { signal })
 */
export function getHoursPayPeriodData(
  { staffId, date }: HoursPayPeriodQuery,
  opts?: RequestOptions,
): Promise<HoursPayPeriod> {
  const params = new URLSearchParams({ staffId });
  if (date) params.set('date', date);

  return apiClient.get<HoursPayPeriod>(`/hours/pay-period?${params}`, opts);
}
