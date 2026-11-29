import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { YouthProfile } from '../../../../../Youth/types';

export type AttendanceYouth = Pick<YouthProfile, 'id' | 'firstName' | 'lastName'>;

/**
 * Loads youth profiles available for open-session attendance check-ins.
 * @param opts - Request cancellation options.
 * @example getAttendanceYouth({ signal })
 */
export function getAttendanceYouth(opts?: RequestOptions): Promise<AttendanceYouth[]> {
  return apiClient.get<AttendanceYouth[]>('/youth', opts);
}
