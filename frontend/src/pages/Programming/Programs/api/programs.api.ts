import { apiClient } from '../../../../http/client';
import type { CycleReference } from '../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { Program, SetProgramInput } from '../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';

/** Creates or updates a program and returns the saved record. @example setProgram(data, 'program-1') */
export function setProgram(
  data: SetProgramInput,
  programId?: Program['id'],
): Promise<Program> {
  return programId
    ? apiClient.put<Program>(`/programs/${programId}`, data)
    : apiClient.post<Program>('/programs', data);
}

/** Replaces the complete set of cycles assigned to one program atomically. @example setProgramCycles('program-1', ['cycle-1']) */
export function setProgramCycles(
  programId: Program['id'],
  cycleIds: CycleReference['id'][],
): Promise<void> {
  return apiClient.put<void>(`/programs/${programId}/cycles`, { cycleIds });
}
