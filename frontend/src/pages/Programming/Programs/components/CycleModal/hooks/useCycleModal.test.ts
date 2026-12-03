import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import useCycleModal from './useCycleModal';

const assignments = [{ programId: 'program-1', cycleId: 'cycle-1' }] as import('../../../types').ProgramCycleAssignment[];

const input = { title: 'Fall 2026', startsOn: '2026-09-01', endsOn: '2027-01-31' };
const cycle = { id: 'cycle-1', ...input, state: 'upcoming' as const };

describe('useCycleModal', () => {
  beforeEach(() => vi.resetAllMocks());

  it('creates a cycle and waits for owner save completion', async () => {
    let resolveSave!: () => void;
    const onSave = vi.fn(() => new Promise<void>(resolve => { resolveSave = resolve; }));
    const { result } = renderHook(() => useCycleModal({
      target: { mode: 'add' }, assignments, programsReady: true, onSave,
    }));

    act(() => {
      result.current.setValue('title', input.title);
      result.current.setValue('startsOn', input.startsOn);
      result.current.setValue('endsOn', input.endsOn);
    });

    let submission!: Promise<void>;
    act(() => { submission = result.current.submit(); });

    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(result.current.submitStatus).toBe('submitting');
    expect(result.current.isFormLocked).toBe(true);

    await act(async () => {
      resolveSave();
      await submission;
    });

    expect(onSave).toHaveBeenCalledWith({ ...input, programIds: [] });
    expect(result.current.submitStatus).toBe('success');
  });

  it('keeps the form idle when submission is blocked by pending program options', async () => {
    const onSave = vi.fn();
    const { result } = renderHook(() => useCycleModal({
      target: { mode: 'edit', cycle },
      assignments,
      onSave,
      programsReady: false,
    }));

    await act(() => result.current.submit());

    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.submitStatus).toBe('idle');
  });

  it('updates a cycle and permits retry after a failure', async () => {
    const onSave = vi.fn()
      .mockRejectedValueOnce(new Error('Cycle dates overlap'))
      .mockResolvedValueOnce(undefined);
    const { result } = renderHook(() => useCycleModal({
      target: { mode: 'edit', cycle },
      assignments,
      programsReady: true,
      onSave,
    }));

    await act(async () => result.current.submit());
    expect(result.current.statusMessages.error).toBe('Cycle dates overlap');

    await act(async () => result.current.submit());
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(onSave).toHaveBeenLastCalledWith({ ...input, programIds: ['program-1'] });
    expect(result.current.submitStatus).toBe('success');
  });

  it('uses only the edited cycle relationships and retains choices after a usage conflict', async () => {
    const onSave = vi.fn().mockRejectedValueOnce(new Error('An assignment with logged hours cannot be removed.'));
    const { result } = renderHook(() => useCycleModal({
      target: { mode: 'edit', cycle }, assignments, programsReady: true, onSave,
    }));
    expect(result.current.selectedProgramIds).toEqual(['program-1']);
    act(() => result.current.toggleProgram('program-1'));
    await act(async () => result.current.submit());
    expect(result.current.selectedProgramIds).toEqual([]);
    expect(result.current.statusMessages.error).toBe('An assignment with logged hours cannot be removed.');
    expect(result.current.isFormLocked).toBe(false);
  });
});
