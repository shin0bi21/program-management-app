import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { Hours, HoursSessionOption } from '../../../../../../../../backend/src/features/staff/hours/contracts/hours.schemas';

/**
 * Loads assigned sessions available for logging on a date.
 * @param staffId - Staff member whose assigned sessions are requested.
 * @param date - Work date in YYYY-MM-DD format.
 * @param opts - Request cancellation options.
 * @example getHoursSessions(staffId, date, { signal })
 */
export function getHoursSessions(
  staffId: Hours['staffId'],
  date: Hours['date'],
  opts?: RequestOptions,
): Promise<HoursSessionOption[]> {
  const params = new URLSearchParams({ staffId, date });
  return apiClient.get<HoursSessionOption[]>(`/hours/sessions?${params}`, opts);
}
