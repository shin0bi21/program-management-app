import type { SetProgramRosterInput } from '../../../../../../backend/src/contracts/programming/programs/programCycle.schemas';
import { apiClient, type RequestOptions } from '../../../../http/client';
import type { Program, ProgramCycleAssignment, ProgramCycleKey } from '../types';
import type { YouthProfile } from '../../../../../../backend/src/contracts/youth/youth.schemas';

export interface ProgramRosterYouth
  extends Pick<YouthProfile, 'id' | 'firstName' | 'lastName' | 'dateOfBirth' | 'schoolName'> {
  age: number | null;
  programCycles: Array<ProgramCycleKey & { withdrawnOn: string | null }>;
}

export interface ProgramCycleAssignmentChanges {
  updatedProgramCycles: ProgramCycleAssignment[];
  removedProgramCycles: ProgramCycleKey[];
  updatedYouth: YouthProfile[];
}

export interface RosterMutationResult {
  programCycle: ProgramCycleAssignment;
  updatedYouth: YouthProfile[];
}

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
 * Loads program-cycle assignments within the caller's requested scope.
 * @param programId - Optional program to restrict the returned assignments.
 * @param options - Whether to include unassigned programs.
 * @param opts - Optional cancellation and request controls.
 * @example getProgramCycleAssignments('program-1') // assignments for one program
 */
export function getProgramCycleAssignments(
  programId?: Program['id'],
  { includeAllPrograms = false }: { includeAllPrograms?: boolean } = {},
  opts?: RequestOptions,
): Promise<ProgramCycleAssignment[]> {
  const query = new URLSearchParams();
  if (programId) query.set('programId', programId);
  if (includeAllPrograms) query.set('scope', 'all');
  const suffix = query.toString();
  const path = `/programs/cycle-assignments${suffix ? `?${suffix}` : ''}`;
  return apiClient.get<ProgramCycleAssignment[]>(path, opts);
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
): Promise<RosterMutationResult> {
  return apiClient.put<RosterMutationResult>(
    `/programs/${assignment.programId}/cycles/${assignment.cycleId}/roster`,
    data,
  );
}
