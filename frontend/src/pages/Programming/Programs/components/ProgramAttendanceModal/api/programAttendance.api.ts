import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { ProgramCycleKey } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import type { ProgramAttendanceYouth } from '../../../../../../../../backend/src/features/programming/programs/attendance/contracts/programAttendance.schemas';

/**
 * Loads the sessions each youth attended in one program cycle.
 * @param programCycle - Program and cycle to report on.
 * @param opts - Request cancellation options.
 * @example getProgramAttendance({ programId, cycleId }, { signal })
 */
export function getProgramAttendance(
  { programId, cycleId }: ProgramCycleKey,
  opts?: RequestOptions,
): Promise<ProgramAttendanceYouth[]> {
  return apiClient.get<ProgramAttendanceYouth[]>(`/programs/${programId}/cycles/${cycleId}/attendance`, opts);
}
