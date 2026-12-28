import type {
  SetYouthAttendanceInput,
  SetYouthAttendanceResult,
} from '../../../../../../../backend/src/common/contracts/attendance.schemas';
import type { YouthProfile } from '../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import type { ProgramCycleKey } from '../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import { apiClient } from '../../../../../http/client';

/**
 * Saves a complete attendance replacement for one youth and cycle.
 * @param youthId - Youth whose session statuses are being saved.
 * @param programCycle - Program/cycle pair displayed by the editor.
 * @param records - Complete eligible session list with saved status and notes.
 * @example setAttendance(youthId, assignment, records)
 */
export function setAttendance(
  youthId: YouthProfile['id'],
  programCycle: ProgramCycleKey,
  records: SetYouthAttendanceInput['records'],
): Promise<SetYouthAttendanceResult> {
  return apiClient.put<SetYouthAttendanceResult>(
    `/youth/${youthId}/programs/${programCycle.programId}/cycles/${programCycle.cycleId}/attendance`,
    { records },
  );
}
