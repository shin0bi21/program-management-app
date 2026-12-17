import { apiClient } from '../../../../http/client';
import type { CycleReference } from '../../../../../../backend/src/contracts/referenceData/referenceData.schemas';
import type { SetProgramInput } from '../../../../../../backend/src/contracts/programming/programs/program.schemas';
import type { Program } from '../types';
import type { ProgramCycleAssignmentChanges } from './programCycleAssignments.api';

/** Creates or updates a program and returns the saved record with assignment changes. @example setProgram(data, 'program-1') */
export function setProgram(
  data: SetProgramInput,
  programId?: Program['id'],
): Promise<ProgramCycleAssignmentChanges & { program: Program }> {
  return programId
    ? apiClient.put<ProgramCycleAssignmentChanges & { program: Program }>(`/programs/${programId}`, data)
    : apiClient.post<ProgramCycleAssignmentChanges & { program: Program }>('/programs', data);
}

/** Replaces the complete set of cycles assigned to one program atomically. @example setProgramCycles('program-1', ['cycle-1']) */
export function setProgramCycles(
  programId: Program['id'],
  cycleIds: CycleReference['id'][],
): Promise<ProgramCycleAssignmentChanges> {
  return apiClient.put<ProgramCycleAssignmentChanges>(`/programs/${programId}/cycles`, { cycleIds });
}
