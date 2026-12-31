import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { Program } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import type { ProgramOverview } from '../../../../../../../../backend/src/features/programming/programs/dashboard/contracts/programDashboard.schemas';

/**
 * Loads one program's current cycle with its enrollment count and average attendance.
 * @param programId - Selected youth program.
 * @param opts - Request cancellation options.
 * @example getProgramOverview('program-1', { signal })
 */
export function getProgramOverview(programId: Program['id'], opts?: RequestOptions): Promise<ProgramOverview> {
  return apiClient.get<ProgramOverview>(`/programs/${programId}/overview`, opts);
}
