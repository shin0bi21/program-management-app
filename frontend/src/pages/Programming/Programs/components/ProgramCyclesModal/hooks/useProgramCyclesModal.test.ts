import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setProgramCycles } from '../../../api/programs.api';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import type { ProgramCycleAssignment } from '../../../types';
import useProgramCyclesModal from './useProgramCyclesModal';

vi.mock('../../../api/programs.api', () => ({ setProgramCycles: vi.fn() }));
const assignments = [{ programId: 'program-1', cycleId: 'cycle-1' }] as ProgramCycleAssignment[];

/** Holds the assignment save pending until the test supplies its response.
 * @example const pending = deferred<string>(); pending.resolve('saved')
 */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

/** Mounts one assignment editor with already loaded program relationships.
 * @example setup().result.current.selectedCycleIds // ['cycle-1']
 */
function setup() {
  const queryClient = createTestQueryClient();
  const hook = renderHook(() => useProgramCyclesModal('program-1', assignments, true), {
    wrapper: createQueryClientWrapper(queryClient),
  });
  return { ...hook, queryClient };
}

describe('useProgramCyclesModal', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('saves the supplied program assignments atomically', async () => {
    const { result, queryClient } = setup();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    expect(result.current.selectedCycleIds).toEqual(['cycle-1']);
    const pending = deferred<Awaited<ReturnType<typeof setProgramCycles>>>();
    vi.mocked(setProgramCycles).mockReturnValueOnce(pending.promise);

    act(() => { result.current.toggleCycle('cycle-1'); result.current.toggleCycle('cycle-2'); });
    await act(async () => {
      void result.current.submit();
    });
    expect(setProgramCycles).toHaveBeenCalledTimes(1);
    expect(setProgramCycles).toHaveBeenCalledWith('program-1', ['cycle-2']);
    expect(result.current.isFormLocked).toBe(true);
    await act(async () => pending.resolve({ updatedProgramCycles: [], removedProgramCycles: [] }));

    expect(result.current.selectedCycleIds).toEqual(['cycle-2']);
    expect(result.current.submitStatus).toBe('success');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['programs', 'cycle-assignments'] });
  });

  it('preserves the draft and displays the authoritative rejection for a used assignment', async () => {
    vi.mocked(setProgramCycles).mockRejectedValueOnce(new Error('This assignment has sessions and cannot be removed.'));
    const { result } = setup();
    act(() => result.current.toggleCycle('cycle-1'));
    await act(async () => result.current.submit());

    expect(result.current.statusMessages.error).toBe('This assignment has sessions and cannot be removed.');
    expect(result.current.selectedCycleIds).toEqual([]);
    expect(result.current.isFormLocked).toBe(false);
  });

});
