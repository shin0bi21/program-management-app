import { apiClient, type RequestOptions } from '../../../../../../../http/client';
import type { Hours, HoursBreakdownItem } from '../../../../types';

export interface HoursPayPeriodData {
  periodStart: string;
  periodEnd: string;
  totalHours: number;
  breakdown: HoursBreakdownItem[];
}

/**
 * Loads one staff member's current pay-period totals independently of the selected cycle.
 * @param staffId - Staff member whose readable hours are summarized.
 * @param opts - Request cancellation options.
 * @example getHoursPayPeriodData(staffId, { signal })
 */
export function getHoursPayPeriodData(
  staffId: Hours['staffId'],
  opts?: RequestOptions,
): Promise<HoursPayPeriodData> {
  const params = new URLSearchParams({ staffId });

  return apiClient.get<HoursPayPeriodData>(`/hours/pay-period?${params}`, opts);
}
