import type { SetYouthAttendanceInput } from '../../../../../../../backend/src/contracts/programming/attendance/attendance.schemas';
import type { YouthProfile } from '../../../../../../../backend/src/contracts/youth/youth.schemas';
import type { Session } from '../../../../../../../backend/src/contracts/programming/sessions/session.schemas';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/contracts/programming/programs/programCycle.schemas';
import { apiClient } from '../../../../../http/client';
import type { AttendanceData } from '../../../../../common/features/Attendance/api/attendance.api';

type YouthAttendanceTarget = Pick<ProgramCycleAssignment, 'programId' | 'cycleId'>;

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
  records: SetYouthAttendanceInput['records'],
): Promise<YouthAttendanceResult> {
  return apiClient.put<YouthAttendanceResult>(
    `/youth/${youthId}/programs/${programCycle.programId}/cycles/${programCycle.cycleId}/attendance`,
    { records },
  );
}
