import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgramCycle } from '../../../../../../tests/factories/programCycle';
import { makeLead } from '../../../../../../tests/factories/lead';
import { getProgramCycleAssignments } from '../../../../../Programming/Programs/api/programCycleAssignments.api';
import {
  createQueryClientWrapper,
  createTestQueryClient,
} from '../../../../../../tests/queryClientTestUtils';

import type { Lead } from '../../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import useSignUpLeadModal from './useSignUpLeadModal';

vi.mock('../../../../../Programming/Programs/api/programCycleAssignments.api', () => ({
  getProgramCycleAssignments: vi.fn(),
}));

const lead = makeLead();

const programCycle = makeProgramCycle();

const queryKey = ['lead-signup-programCycles'] as const;

describe('useSignUpLeadModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProgramCycleAssignments).mockResolvedValue([
      programCycle,
      { ...programCycle, cycleId: 'programCycle-too-old', minAge: 16, maxAge: 18 },
      { ...programCycle, cycleId: 'programCycle-completed', status: 'completed' },
      { ...programCycle, cycleId: 'programCycle-open', enrollmentRequired: false },
    ]);
  });

  it('loads active enrollment programCycles and applies the lead age boundary', async () => {
    const { result } = renderWorkflow(lead);

    await waitFor(() => expect(result.current.programCyclesLoading).toBe(false));

    expect(getProgramCycleAssignments).toHaveBeenCalledWith({ signal: expect.any(AbortSignal) });
    expect(result.current.programCycles.map(item => item.cycleId)).toEqual([
      programCycle.cycleId,
      'programCycle-too-old',
    ]);
    expect(result.current.visibleProgramCycles.map(item => item.cycleId)).toEqual([programCycle.cycleId]);
  });

  it('resolves the selected program cycle for submission', async () => {
    const onSave = vi.fn();
    const { result } = renderWorkflow(lead);
    await waitFor(() => expect(result.current.programCyclesLoading).toBe(false));

    await act(() => result.current.selectProgramCycleKey(`${programCycle.programId}:${programCycle.cycleId}`));
    await act(() => result.current.handleSubmit(onSave)());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(programCycle));
  });

  it('allows profile signup outside all programCycle age bounds without enrolling', async () => {
    const onSave = vi.fn();
    const { result } = renderWorkflow({ ...lead, dateOfBirth: '2000-01-01', age: 26 });
    await waitFor(() => expect(result.current.programCyclesLoading).toBe(false));
    expect(result.current.visibleProgramCycles).toEqual([]);
    await act(() => result.current.handleSubmit(onSave)());
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(null));
  });
});

/**
 * Opens a sign-up workflow with an isolated assignment-query cache.
 * @param currentLead - Saved target supplied when the signup interaction opens.
 * @example const view = renderWorkflow(lead)
 */
function renderWorkflow(currentLead: Lead) {
  const queryClient = createTestQueryClient();
  return renderHook(
    ({ target }) => useSignUpLeadModal({ queryKey, lead: target }),
    {
      initialProps: { target: currentLead },
      wrapper: createQueryClientWrapper(queryClient),
    },
  );
}
