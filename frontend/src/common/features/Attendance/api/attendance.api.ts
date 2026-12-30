import { apiClient, type RequestOptions } from '../../../../http/client';
import type {
  Attendance,
  AttendanceQuery,
} from '../../../../../../backend/src/common/contracts/attendance.schemas';

/**
 * Loads saved attendance grouped by program/cycle for requested youth IDs or an assignment.
 * @param filters - Requested youth IDs and optional session/program/cycle IDs, or a cohort assignment.
 * @param options - Request options, including cancellation when selection changes.
 * @example getAttendance({ youthIds: [youthId], cycleId }, { signal }) // the caller supplies the selected cycle ID
 */
export function getAttendance(
  filters: AttendanceQuery & ({ youthIds: string[] } | { programId: string; cycleId: string }),
  options?: RequestOptions,
): Promise<Attendance> {
  const params = new URLSearchParams();
  const path = filters.youthIds !== undefined
    ? '/youth/attendance'
    : `/programs/${filters.programId}/cycles/${filters.cycleId}/attendance`;
  if (filters.youthIds !== undefined) {
    params.set('youthIds', filters.youthIds.join(','));
    if (filters.programId) params.set('programId', filters.programId);
    if (filters.cycleId) params.set('cycleId', filters.cycleId);
  }
  if (filters.sessionId) params.set('sessionId', filters.sessionId);
  const query = params.size > 0 ? `?${params.toString()}` : '';
  return apiClient.get<Attendance>(`${path}${query}`, options);
}
