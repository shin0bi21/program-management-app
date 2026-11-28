import type { Session } from '../../../../../../common/features/programming/sessions/types';
import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { Hours } from '../../../types';

type SessionOption = Pick<Session, 'id' | 'date' | 'title'>;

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
): Promise<SessionOption[]> {
  const params = new URLSearchParams({ staffId, date });
  return apiClient.get<SessionOption[]>(`/hours/sessions?${params}`, opts);
}
