import type { AttendanceStatus } from '../../../../../../common/features/AttendanceStatusSelect/types';
import type { Session } from '../../../../../../common/features/programming/sessions/types';
import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { YouthProfile } from '../../../../../Youth/types';
import type { ProgramCycleAssignment } from '../../../../Programs/types';
import type { SessionRosterMember } from '../../../types';

export type AttendanceYouth = Pick<YouthProfile, 'id' | 'firstName' | 'lastName'>;

export interface SessionAttendanceResult {
  roster: SessionRosterMember[];
  session: Session;
  updatedYouth?: YouthProfile[];
  updatedProgramCycle?: ProgramCycleAssignment;
}

export type SessionAttendanceRecord = Pick<SessionRosterMember, 'youthId'> & {
  status: AttendanceStatus;
  notes?: SessionRosterMember['notes'];
};

/**
 * Loads youth profiles available for open-session attendance check-ins.
 * @param opts - Request cancellation options.
 * @example getAttendanceYouth({ signal })
 */
export function getAttendanceYouth(opts?: RequestOptions): Promise<AttendanceYouth[]> {
  return apiClient.get<AttendanceYouth[]>('/youth', opts);
}

/**
 * Saves attendance records for a session and returns updated roster and rollups.
 * @param sessionId - Session whose attendance is being saved.
 * @param records - Complete attendance selections to persist.
 * @example setSessionAttendance('session-1', records)
 */
export function setSessionAttendance(
  sessionId: string,
  records: SessionAttendanceRecord[],
): Promise<SessionAttendanceResult> {
  return apiClient.put<SessionAttendanceResult>(`/sessions/${sessionId}/attendance`, { records });
}
