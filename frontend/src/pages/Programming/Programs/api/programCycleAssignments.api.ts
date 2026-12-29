import type { SetProgramRosterInput, ProgramRosterYouth, SetProgramRosterResult } from '../../../../../../backend/src/features/programming/programs/roster/contracts/programRoster.schemas';
import type { ProgramCycleAssignment, ProgramCycleKey } from '../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import { apiClient, type RequestOptions } from '../../../../http/client';
import type { Program } from '../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';

/**
 * Loads eligible roster candidates and current membership for one assignment.
 * @param assignment - Program and assigned cycle to manage.
 * @param opts - Optional cancellation and request controls.
 * @example getProgramRosterYouth(assignment) // all eligible candidates, including retained members
 */
export function getProgramRosterYouth(
  assignment: ProgramCycleKey,
  opts?: RequestOptions,
): Promise<ProgramRosterYouth[]> {
  return apiClient.get<ProgramRosterYouth[]>(
    `/programs/${assignment.programId}/cycles/${assignment.cycleId}/roster`,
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
 * Saves the complete selected roster; the server enrolls and withdraws differences atomically.
 * @param assignment - Program and cycle whose roster is edited.
 * @param data - Selected youth IDs, including retained members.
 * @example setProgramRoster(assignment, { youthIds: [] }) // withdraw all current members
 */
export function setProgramRoster(
  assignment: ProgramCycleKey,
  data: SetProgramRosterInput,
): Promise<SetProgramRosterResult> {
  return apiClient.put<SetProgramRosterResult>(
    `/programs/${assignment.programId}/cycles/${assignment.cycleId}/roster`,
    data,
  );
}
