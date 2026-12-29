import { apiClient } from '../../../../http/client';
import type { CycleReference } from '../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { Program, ProgramCycleChanges, SetProgramInput, SetProgramResult } from '../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';

/** Creates or updates a program and returns the saved record with assignment changes. @example setProgram(data, 'program-1') */
export function setProgram(
  data: SetProgramInput,
  programId?: Program['id'],
): Promise<SetProgramResult> {
  return programId
    ? apiClient.put<SetProgramResult>(`/programs/${programId}`, data)
    : apiClient.post<SetProgramResult>('/programs', data);
}

/** Replaces the complete set of cycles assigned to one program atomically. @example setProgramCycles('program-1', ['cycle-1']) */
export function setProgramCycles(
  programId: Program['id'],
  cycleIds: CycleReference['id'][],
): Promise<ProgramCycleChanges> {
  return apiClient.put<ProgramCycleChanges>(`/programs/${programId}/cycles`, { cycleIds });
}
