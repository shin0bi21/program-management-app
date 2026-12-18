import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getProgramCycleAssignments } from '../../../../Programming/Programs/api/programCycleAssignments.api';
import {
  createQueryClientWrapper,
  createTestQueryClient,
} from '../../../../../tests/queryClientTestUtils';

import type { Lead } from '../../../../../../../backend/src/features/outreach/leads/contracts/lead.schemas';
import useSignUpLeadModal from './useSignUpLeadModal';

vi.mock('../../../../Programming/Programs/api/programCycleAssignments.api', () => ({
  getProgramCycleAssignments: vi.fn(),
}));

const lead: Lead = {
  id: 'lead-1',
  origin: 'internal',
  submittedByRole: 'staff',
  convertedYouthId: null,
  youthFirstName: 'Avery',
  youthLastName: 'Outreach',
  age: 14,
  dateOfBirth: `${new Date().getFullYear() - 14}-01-01`,
  school: 'Test School',
  recommendedProgramId: 'program-1',
  recommendedProgram: 'Future Ready',
  contactPhoneNumber: '416-555-0142',
  contactRelationship: 'guardian',
  discoverySource: 'online',
  notes: 'Follow up with guardian.',
  status: 'new',
  statusUpdatedAt: '2026-07-24T12:00:00.000Z',
  createdAt: '2026-07-24T12:00:00.000Z',
};

const programCycle = {
  programId: 'program-1',
  program: 'Future Ready',
  enrollmentRequired: true,
  minAge: 12,
  maxAge: 15,
  cycleId: 'cycle-summer-2026',
  cycle: 'Summer 2026',
  startsOn: '2026-06-30',
  endsOn: '2026-08-31',
  status: 'active' as const,
  enrolledCount: 10,
  uniqueAttendeeCount: 0,
};

const queryKey = ['lead-signup-programCycles'] as const;
type SaveSignUp = Parameters<typeof useSignUpLeadModal>[0]['onSave'];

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

    expect(getProgramCycleAssignments).toHaveBeenCalledWith(
      undefined,
      {},
      { signal: expect.any(AbortSignal) },
    );
    expect(result.current.programCycles.map(item => item.cycleId)).toEqual([
      'cycle-summer-2026',
      'programCycle-too-old',
    ]);
    expect(result.current.visibleProgramCycles.map(item => item.cycleId)).toEqual(['cycle-summer-2026']);
  });

  it('submits the selected program cycle and names it in the success message', async () => {
    const onSave = vi.fn<SaveSignUp>().mockResolvedValue(undefined);
    const { result } = renderWorkflow(lead, onSave);
    await waitFor(() => expect(result.current.programCyclesLoading).toBe(false));

    await act(() => result.current.selectProgramCycleKey(`${programCycle.programId}:${programCycle.cycleId}`));
    await act(() => result.current.submit());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ programId: 'program-1', cycleId: 'cycle-summer-2026' }));
    expect(result.current.statusMessages.success).toBe('Youth profile successfully created and added to Future Ready - Summer 2026.');
  });

  it('allows profile signup outside all programCycle age bounds without enrolling', async () => {
    const onSave = vi.fn<SaveSignUp>().mockResolvedValue(undefined);
    const { result } = renderWorkflow({ ...lead, dateOfBirth: '2000-01-01', age: 26 }, onSave);
    await waitFor(() => expect(result.current.programCyclesLoading).toBe(false));
    expect(result.current.visibleProgramCycles).toEqual([]);
    await act(() => result.current.submit());
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(null));
  });

  it('refuses to sign up while program cycles are still loading', async () => {
    vi.mocked(getProgramCycleAssignments).mockReturnValue(new Promise(() => undefined));
    const onSave = vi.fn<SaveSignUp>();
    const { result } = renderWorkflow(lead, onSave);

    await act(() => result.current.submit());

    await waitFor(() => expect(result.current.save.error?.message).toBe('Wait for program cycles to load.'));
    expect(onSave).not.toHaveBeenCalled();
  });
});

/**
 * Opens a sign-up workflow with an isolated assignment-query cache.
 * @param currentLead - Saved target supplied when the signup interaction opens.
 * @param onSave - Owner save handler receiving the selected enrollment target.
 * @example const view = renderWorkflow(lead)
 */
function renderWorkflow(currentLead: Lead, onSave = vi.fn<SaveSignUp>().mockResolvedValue(undefined)) {
  const queryClient = createTestQueryClient();
  return renderHook(
    ({ target }) => useSignUpLeadModal({ queryKey, lead: target, onSave }),
    {
      initialProps: { target: currentLead },
      wrapper: createQueryClientWrapper(queryClient),
    },
  );
}
