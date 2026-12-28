import { apiClient, type RequestOptions } from '../../../../http/client';
import type {
  Attendance,
  AttendanceQuery,
  AttendanceReport,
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

/**
 * Renders a PDF from attendance already loaded by its dashboard.
 * @param data - Complete cycle attendance with the selected youth or all participants.
 * @param options - Request options, including cancellation when the viewer closes.
 * @example getAttendanceReportPdf(data, { signal }) // PDF without another attendance read
 */
export function getAttendanceReportPdf(data: AttendanceReport, options?: RequestOptions): Promise<Blob> {
  const { programId, cycleId } = data.programCycle;
  return apiClient.postDownload(`/programs/${programId}/cycles/${cycleId}/reports/youth.pdf`, data, options);
}
