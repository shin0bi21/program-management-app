import type { SetProgramEnrollmentsInput, ProgramEnrollmentYouth, SetProgramEnrollmentsResult } from '../../../../../../backend/src/features/programming/programs/enrollments/contracts/programEnrollments.schemas';
import type { ProgramCycleAssignment, ProgramCycleKey } from '../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import { apiClient, type RequestOptions } from '../../../../http/client';
import type { Program } from '../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';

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
 * Loads program-cycle assignments for the user's accessible programs.
 * @param programId - Optional program to restrict the returned assignments.
 * @param opts - Optional cancellation and request controls.
 * @example getProgramCycleAssignments('program-1') // assignments for one program
 */
export function getProgramCycleAssignments(
  programId?: Program['id'],
  opts?: RequestOptions,
): Promise<ProgramCycleAssignment[]> {
  const query = programId ? `?${new URLSearchParams({ programId })}` : '';
  return apiClient.get<ProgramCycleAssignment[]>(`/programs/cycle-assignments${query}`, opts);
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
): Promise<SetProgramEnrollmentsResult> {
  return apiClient.put<SetProgramEnrollmentsResult>(
    `/programs/${assignment.programId}/cycles/${assignment.cycleId}/enrollments`,
    data,
  );
}
