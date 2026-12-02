import { apiClient, type RequestOptions } from '../../../../http/client';
import type { CycleReference } from '../../../../common/features/referenceData/api/referenceData.api';
import type { CursorPage, CursorRequest } from '../../../../query/types';
import type { ProgramCycleAssignmentChanges } from './programCycleAssignments.api';

interface SetProgramCycleInput {
  title: string;
  startsOn: string;
  endsOn: string;
  programIds: string[];
}

export interface SetCycleResult extends ProgramCycleAssignmentChanges {
  cycle: CycleReference;
}

export function getCycleList(pagination: CursorRequest<'title' | 'startsOn'>, opts?: RequestOptions) {
  const params = new URLSearchParams({
    sort: pagination.key,
    direction: pagination.direction,
  });
  if (pagination.cursor) params.set('cursor', pagination.cursor);
  return apiClient.get<CursorPage<CycleReference>>(`/cycles/list?${params}`, opts);
}

export function setProgramCycle(data: SetProgramCycleInput, cycleId?: string) {
  return cycleId
    ? apiClient.put<SetCycleResult>(`/cycles/${cycleId}`, data)
    : apiClient.post<SetCycleResult>('/cycles', data);
}

export function deleteProgramCycle(cycleId: string) {
  return apiClient.delete<{ id: string }>(`/cycles/${cycleId}`);
}
