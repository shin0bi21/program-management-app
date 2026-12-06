import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ProgramCycleAssignment } from '../../../types';
import useProgramCyclesModal from './useProgramCyclesModal';

const assignments = [{ programId: 'program-1', cycleId: 'cycle-1' }] as ProgramCycleAssignment[];

/** Holds the assignment save pending until the test resolves it. @example const pending = deferred(); pending.resolve() */
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

describe('useProgramCyclesModal', () => {
  beforeEach(() => vi.resetAllMocks());

  it('saves the supplied program assignments atomically', async () => {
    const pending = deferred();
    const onSave = vi.fn<Parameters<typeof useProgramCyclesModal>[0]['onSave']>(() => pending.promise);
    const { result } = renderHook(() => useProgramCyclesModal({
      programId: 'program-1', assignments, cyclesReady: true, onSave,
    }));
    expect(result.current.selectedCycleIds).toEqual(['cycle-1']);

    act(() => { result.current.toggleCycle('cycle-1'); result.current.toggleCycle('cycle-2'); });
    await act(async () => {
      void result.current.submit();
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(['cycle-2']);
    expect(result.current.isFormLocked).toBe(true);
    await act(async () => pending.resolve());

    expect(result.current.selectedCycleIds).toEqual(['cycle-2']);
    expect(result.current.submitStatus).toBe('success');
  });

  it('preserves the draft and displays the authoritative rejection for a used assignment', async () => {
    const onSave = vi.fn<Parameters<typeof useProgramCyclesModal>[0]['onSave']>().mockRejectedValueOnce(new Error('This assignment has sessions and cannot be removed.'));
    const { result } = renderHook(() => useProgramCyclesModal({
      programId: 'program-1', assignments, cyclesReady: true, onSave,
    }));
    act(() => result.current.toggleCycle('cycle-1'));
    await act(async () => result.current.submit());

    expect(result.current.statusMessages.error).toBe('This assignment has sessions and cannot be removed.');
    expect(result.current.selectedCycleIds).toEqual([]);
    expect(result.current.isFormLocked).toBe(false);
  });
});
