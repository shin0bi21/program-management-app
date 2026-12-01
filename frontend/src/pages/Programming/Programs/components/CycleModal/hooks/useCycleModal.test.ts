import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setProgramCycle } from '../../../api/cycles.api';
import useCycleModal from './useCycleModal';

vi.mock('../../../api/cycles.api', () => ({
  setProgramCycle: vi.fn(),
}));

const assignments = [{ programId: 'program-1', cycleId: 'cycle-1' }] as import('../../../types').ProgramCycleAssignment[];

const input = { title: 'Fall 2026', startsOn: '2026-09-01', endsOn: '2027-01-31' };
const cycle = { id: 'cycle-1', ...input, state: 'upcoming' as const };

describe('useCycleModal', () => {
  beforeEach(() => vi.resetAllMocks());

  it('creates a cycle and waits for page data reconciliation', async () => {
    vi.mocked(setProgramCycle).mockResolvedValue({ cycle, updatedProgramCycles: [], removedProgramCycles: [] });
    let resolveRefresh!: () => void;
    const onSaved = vi.fn(() => new Promise<void>(resolve => { resolveRefresh = resolve; }));
    const { result } = renderHook(() => useCycleModal({ cycle: null, assignments, programsReady: true, onSaved }));

    act(() => {
      result.current.setValue('title', input.title);
      result.current.setValue('startsOn', input.startsOn);
      result.current.setValue('endsOn', input.endsOn);
    });

    let submission!: Promise<void>;
    act(() => { submission = result.current.submit(); });

    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(result.current.submitStatus).toBe('submitting');
    expect(result.current.isFormLocked).toBe(true);

    await act(async () => {
      resolveRefresh();
      await submission;
    });

    expect(setProgramCycle).toHaveBeenCalledWith({ ...input, programIds: [] });
    expect(onSaved).toHaveBeenCalledOnce();
    expect(result.current.submitStatus).toBe('success');
  });

  it('keeps the form idle when submission is blocked by pending program options', async () => {
    const onSaved = vi.fn();
    const { result } = renderHook(() => useCycleModal({
      cycle,
      assignments,
      onSaved,
      programsReady: false,
    }));

    await act(() => result.current.submit());

    expect(setProgramCycle).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(result.current.submitStatus).toBe('idle');
  });

  it('updates a cycle and permits retry after a failure', async () => {
    vi.mocked(setProgramCycle)
      .mockRejectedValueOnce(new Error('Cycle dates overlap'))
      .mockResolvedValueOnce({ cycle, updatedProgramCycles: [], removedProgramCycles: [] });
    const { result } = renderHook(() => useCycleModal({
      cycle,
      assignments,
      programsReady: true,
      onSaved: vi.fn(),
    }));

    await act(async () => result.current.submit());
    expect(result.current.statusMessages.error).toBe('Cycle dates overlap');

    await act(async () => result.current.submit());
    expect(setProgramCycle).toHaveBeenCalledTimes(2);
    expect(setProgramCycle).toHaveBeenLastCalledWith({ ...input, programIds: ['program-1'] }, cycle.id);
    expect(result.current.submitStatus).toBe('success');
  });

  it('uses only the edited cycle relationships and retains choices after a usage conflict', async () => {
    vi.mocked(setProgramCycle).mockRejectedValueOnce(new Error('An assignment with logged hours cannot be removed.'));
    const { result } = renderHook(() => useCycleModal({ cycle, assignments, programsReady: true, onSaved: vi.fn() }));
    expect(result.current.selectedProgramIds).toEqual(['program-1']);
    act(() => result.current.toggleProgram('program-1'));
    await act(async () => result.current.submit());
    expect(result.current.selectedProgramIds).toEqual([]);
    expect(result.current.statusMessages.error).toBe('An assignment with logged hours cannot be removed.');
    expect(result.current.isFormLocked).toBe(false);
  });

});
