import { apiClient } from '../../../../http/client';
import type { CycleReference } from '../../../../common/features/referenceData/api/referenceData.api';
import type { Program } from '../types';
import type { ProgramCycleAssignmentChanges } from './programCycleAssignments.api';

/** Creates or updates a cycle and its assigned programs. @example setProgramCycle(data, 'cycle-1') */
export function setProgramCycle(
  data: Partial<CycleReference> & { programIds: Program['id'][] },
  cycleId?: CycleReference['id'],
): Promise<ProgramCycleAssignmentChanges & { cycle: CycleReference }> {
  return cycleId
    ? apiClient.put<ProgramCycleAssignmentChanges & { cycle: CycleReference }>(`/cycles/${cycleId}`, data)
    : apiClient.post<ProgramCycleAssignmentChanges & { cycle: CycleReference }>('/cycles', data);
}

/** Deletes an unused program cycle. @example deleteProgramCycle('cycle-1') */
export function deleteProgramCycle(cycleId: CycleReference['id']): Promise<Pick<CycleReference, 'id'>> {
  return apiClient.delete<Pick<CycleReference, 'id'>>(`/cycles/${cycleId}`);
}
