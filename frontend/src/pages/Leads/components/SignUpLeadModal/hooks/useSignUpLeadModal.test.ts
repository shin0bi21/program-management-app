import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getProgramCycleAssignments } from '../../../../Programming/Programs/api/programCycleAssignments.api';
import {
  createQueryClientWrapper,
  createTestQueryClient,
} from '../../../../../tests/queryClientTestUtils';

import type { Lead } from '../../../types';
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
  state: 'active' as const,
  enrolledCount: 10,
  uniqueAttendeeCount: 0,
};

const queryKey = ['lead-signup-programCycles'] as const;

/**
 * Opens a sign-up workflow with an isolated assignment-query cache.
 * @param currentLead - Saved target supplied when the signup interaction opens.
 * @param onSave - Owner save handler receiving the selected enrollment target.
 * @example const view = renderWorkflow(lead)
 */
function renderWorkflow(currentLead: Lead, onSave = vi.fn<Parameters<typeof useSignUpLeadModal>[0]['onSave']>().mockResolvedValue(undefined)) {
  const queryClient = createTestQueryClient();
  return renderHook(
    ({ target }) => useSignUpLeadModal({ queryKey, lead: target, onSave }),
    {
      initialProps: { target: currentLead },
      wrapper: createQueryClientWrapper(queryClient),
    },
  );
}

describe('useSignUpLeadModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProgramCycleAssignments).mockResolvedValue([
      programCycle,
      { ...programCycle, cycleId: 'programCycle-too-old', minAge: 16, maxAge: 18 },
      { ...programCycle, cycleId: 'programCycle-completed', state: 'completed' },
      { ...programCycle, cycleId: 'programCycle-open', enrollmentRequired: false },
    ]);
  });

  it('loads active enrollment programCycles and applies the lead age boundary', async () => {
    const { result } = renderWorkflow(lead);

    await waitFor(() => expect(result.current.loading).toBe(false));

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

  it('submits the selected programCycle before reporting success', async () => {
    const onSave = vi.fn<Parameters<typeof useSignUpLeadModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderWorkflow(lead, onSave);
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => {
      result.current.selectProgramCycle(`${programCycle.programId}:${programCycle.cycleId}`);
    });
    await act(() => result.current.submit());

    expect(onSave).toHaveBeenCalledWith({ programId: 'program-1', cycleId: 'cycle-summer-2026' });
    expect(result.current.submitStatus).toBe('success');
  });

  it('allows profile signup outside all programCycle age bounds without enrolling', async () => {
    const onSave = vi.fn<Parameters<typeof useSignUpLeadModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderWorkflow({ ...lead, dateOfBirth: '2000-01-01', age: 26 }, onSave);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.visibleProgramCycles).toEqual([]);
    await act(() => result.current.submit());
    expect(onSave).toHaveBeenCalledWith(null);
  });

  it('shows a save failure and permits a retry', async () => {
    const onSave = vi.fn<Parameters<typeof useSignUpLeadModal>[0]['onSave']>()
      .mockRejectedValueOnce(new Error('Signup unavailable'))
      .mockResolvedValueOnce(undefined);
    const { result } = renderWorkflow(lead, onSave);
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(() => result.current.submit());
    expect(result.current.submitStatus).toBe('error');
    expect(result.current.statusMessages.error).toBe('Signup unavailable');

    await act(() => result.current.submit());
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(result.current.submitStatus).toBe('success');
  });
});
