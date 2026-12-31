import type { SetProgramEnrollmentsInput, ProgramEnrollmentYouth } from '../../../../../../backend/src/features/programming/programs/enrollments/contracts/programEnrollments.schemas';
import type { ProgramCycleAssignment, ProgramCycleKey } from '../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import { apiClient, type RequestOptions } from '../../../../http/client';

/**
 * Loads youth who can enroll and those already enrolled for one assignment.
 * @param assignment - Program and assigned cycle to manage.
 * @param opts - Optional cancellation and request controls.
 * @example getProgramEnrollmentYouth(assignment) // all eligible candidates, including retained members
 */
export function getProgramEnrollmentYouth(
  assignment: ProgramCycleKey,
  opts?: RequestOptions,
): Promise<ProgramEnrollmentYouth[]> {
  return apiClient.get<ProgramEnrollmentYouth[]>(
    `/programs/${assignment.programId}/cycles/${assignment.cycleId}/enrollments`,
    opts,
  );
}

/**
 * Loads the cycle assignments of every program the user can access.
 * @param opts - Optional cancellation and request controls.
 * @example getProgramCycleAssignments({ signal })
 */
export function getProgramCycleAssignments(opts?: RequestOptions): Promise<ProgramCycleAssignment[]> {
  return apiClient.get<ProgramCycleAssignment[]>('/programs/cycle-assignments', opts);
}

/**
 * Saves the complete set of enrolled youth; the server enrolls and withdraws differences atomically.
 * @param assignment - Program and cycle whose enrollments are edited.
 * @param data - Selected youth IDs, including retained members.
 * @example setProgramEnrollments(assignment, { youthIds: [] }) // withdraw all current members
 */
export function setProgramEnrollments(
  assignment: ProgramCycleKey,
  data: SetProgramEnrollmentsInput,
): Promise<void> {
  return apiClient.put<void>(
    `/programs/${assignment.programId}/cycles/${assignment.cycleId}/enrollments`,
    data,
  );
}
