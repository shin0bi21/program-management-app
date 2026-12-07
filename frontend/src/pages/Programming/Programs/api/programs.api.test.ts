// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../../http/client';
import { setProgram, setProgramCycles } from './programs.api';

vi.mock('../../../../http/client', () => ({
  apiClient: { post: vi.fn(), put: vi.fn() },
}));

describe('programs API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('replaces cycle assignments with one atomic request and returns the server result', async () => {
    const saved = { updatedProgramCycles: [], removedProgramCycles: [] };
    vi.mocked(apiClient.put).mockResolvedValueOnce(saved);

    expect(await setProgramCycles('program-1', ['cycle-2'])).toEqual(saved);
    expect(apiClient.put).toHaveBeenCalledWith('/programs/program-1/cycles', { cycleIds: ['cycle-2'] });
  });

  it('preserves create and update fields', () => {
    setProgram({
      title: 'Future Ready',
      description: 'Career skills',
      enrollmentRequired: true,
      minAge: 12,
      maxAge: 15,
    });
    setProgram({ title: 'Job Readiness', description: 'Career skills', enrollmentRequired: false }, 'program-1');

    expect(apiClient.post).toHaveBeenCalledWith('/programs', {
      title: 'Future Ready',
      description: 'Career skills',
      enrollmentRequired: true,
      minAge: 12,
      maxAge: 15,
    });
    expect(apiClient.put).toHaveBeenCalledWith('/programs/program-1', {
      title: 'Job Readiness',
      description: 'Career skills',
      enrollmentRequired: false,
    });
  });
});
