// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../../../http/client';
import { setProgramRoster, getProgramCycleAssignments, getProgramRosterYouth } from './programCycleAssignments.api';

vi.mock('../../../../http/client', () => ({
  apiClient: { get: vi.fn(), put: vi.fn() },
}));

describe('program cycle assignment API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads assignments for a program and forwards all-program scope and cancellation', () => {
    const options = { signal: new AbortController().signal };
    getProgramCycleAssignments('program-1', { includeAllPrograms: true }, options);

    expect(apiClient.get).toHaveBeenCalledWith('/programs/cycle-assignments?programId=program-1&scope=all', options);
  });

  it('loads youth through the programCycle roster contract', () => {
    getProgramRosterYouth({ programId: 'program-1', cycleId: 'cycle-1' });

    expect(apiClient.get).toHaveBeenCalledWith('/programs/program-1/cycles/cycle-1/roster', undefined);
  });

  it('forwards cancellation when loading a programCycle roster', () => {
    const options = { signal: new AbortController().signal };
    getProgramRosterYouth({ programId: 'program-1', cycleId: 'cycle-1' }, options);

    expect(apiClient.get).toHaveBeenCalledWith('/programs/program-1/cycles/cycle-1/roster', options);
  });

  it('submits the complete selected roster in one request, including an empty selection', () => {
    setProgramRoster({ programId: 'program-1', cycleId: 'cycle-1' }, { youthIds: [] });
    expect(apiClient.put).toHaveBeenCalledExactlyOnceWith('/programs/program-1/cycles/cycle-1/roster', { youthIds: [] });
  });
});
