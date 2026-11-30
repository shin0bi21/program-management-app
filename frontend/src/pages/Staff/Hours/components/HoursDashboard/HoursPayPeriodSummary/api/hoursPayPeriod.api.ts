import { apiClient, type RequestOptions } from '../../../../../../../http/client';
import type { Hours, HoursBreakdownItem } from '../../../../types';

export interface HoursPayPeriodData {
  periodStart: string;
  periodEnd: string;
  totalHours: number;
  breakdown: HoursBreakdownItem[];
}

/**
 * Loads one staff member's pay-period totals independently of the selected cycle.
 * @param staffId - Staff member whose readable hours are summarized.
 * @param date - Date within the desired pay period; null requests the current period.
 * @param opts - Request cancellation options.
 * @example getHoursPayPeriodData(staffId, null, { signal })
 */
export function getHoursPayPeriodData(
  staffId: Hours['staffId'],
  date: Hours['date'] | null,
  opts?: RequestOptions,
): Promise<HoursPayPeriodData> {
  const params = new URLSearchParams({ staffId });
  if (date) params.set('date', date);

  return apiClient.get<HoursPayPeriodData>(`/hours/pay-period?${params}`, opts);
}
