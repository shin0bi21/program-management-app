import type { YouthProfile } from '../../../types';
import type { Session } from '../../../../../common/types/session';
import type { ProgramCycleAssignment } from '../../../../Programming/Programs/types';
import { apiClient } from '../../../../../http/client';
import type { AttendanceData, SessionAttendance } from '../../../../../common/features/Attendance/api/attendance.api';

export type YouthAttendanceTarget = Pick<ProgramCycleAssignment, 'programId' | 'cycleId'>;

export type SetYouthAttendanceRecord = Pick<SessionAttendance, 'status' | 'notes'> & {
  sessionId: SessionAttendance['id'];
};

export interface YouthAttendanceResult {
  attendance: AttendanceData;
  updatedYouth: YouthProfile;
  updatedSessions?: Session[];
  updatedProgramCycle?: ProgramCycleAssignment;
}

/**
 * Saves a complete attendance replacement for one youth and cycle.
 * @param youthId - Youth whose session statuses are being saved.
 * @param programCycle - Program/cycle pair displayed by the editor.
 * @param records - Complete eligible session list with saved status and notes.
 * @example setAttendance(youthId, assignment, records)
 */
export function setAttendance(
  youthId: YouthProfile['id'],
  programCycle: YouthAttendanceTarget,
  records: SetYouthAttendanceRecord[],
): Promise<YouthAttendanceResult> {
  return apiClient.put<YouthAttendanceResult>(
    `/youth/${youthId}/programs/${programCycle.programId}/cycles/${programCycle.cycleId}/attendance`,
    { records },
  );
}
