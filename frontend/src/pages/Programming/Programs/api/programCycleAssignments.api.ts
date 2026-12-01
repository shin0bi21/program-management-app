import { apiClient, type RequestOptions } from '../../../../http/client';
import type { ProgramCycleAssignment, ProgramCycleKey } from '../types';
import type { YouthProfile } from '../../../Youth/types';

export interface ProgramRosterYouth {
  id: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string | null;
  age: number | null;
  schoolName: string | null;
  programCycles: Array<{
    programId: string;
    cycleId: string;
    withdrawnOn: string | null;
  }>;
}

export interface ProgramCycleAssignmentChanges {
  updatedProgramCycles: ProgramCycleAssignment[];
  removedProgramCycles: ProgramCycleKey[];
  updatedYouth?: YouthProfile[];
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
export function getProgramRosterYouth(assignment: ProgramCycleKey, opts?: RequestOptions) {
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
  programId?: string,
  { includeAllPrograms = false }: { includeAllPrograms?: boolean } = {},
  opts?: RequestOptions,
) {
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
export function setProgramRoster(assignment: ProgramCycleKey, data: { youthIds: string[] }) {
  return apiClient.put<RosterMutationResult>(`/programs/${assignment.programId}/cycles/${assignment.cycleId}/roster`, data);
}
