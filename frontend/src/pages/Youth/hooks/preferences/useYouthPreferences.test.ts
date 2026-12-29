import { renderHook as renderHookBase, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CycleReference } from '../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import type { ProgramReference } from '../../../../../../backend/src/common/referenceData/programs/contracts/programReferenceData.schemas';
import useYouthPreferences from './useYouthPreferences';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../tests/queryClientTestUtils';

const preferenceApi = vi.hoisted(() => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
vi.mock('../../../../common/features/Preferences/account/api/preferences.api', () => preferenceApi);

/**
 * Mounts the supplied hook with an isolated preference query cache.
 * @param callback - Hook rendered for this scenario.
 * @param options - Initial props and rendering options.
 * @example renderHook(() => usePreferences()) restores preferences in a fresh cache.
 */
const renderHook: typeof renderHookBase = (callback, options) => renderHookBase(callback, {
  ...options,
  wrapper: createQueryClientWrapper(createTestQueryClient()),
});

const programs: ProgramReference[] = [{ id: 'program-1', title: 'Soft Skills' }];
const cycles: CycleReference[] = [{
  id: 'cycle-1', title: 'Summer 2026', startsOn: '2026-07-01', endsOn: '2026-09-01', status: 'active',
}];
const schools = [{ id: 'school-1', name: 'Central School' }, { id: 'school-2', name: 'West School' }];
const references = {
  programData: { data: programs, isLoading: false, error: null },
  cycleData: { data: cycles, isLoading: false, error: null },
  schoolData: { data: schools, isLoading: false, error: null },
};

describe('useYouthPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    preferenceApi.getPreference.mockResolvedValue(null);
    preferenceApi.setPreference.mockImplementation((_key, value) => Promise.resolve(value));
  });

  it('starts unfiltered and repairs stale program selections', async () => {
    preferenceApi.getPreference.mockResolvedValue({
      filters: { programIds: ['removed-program'] },
    });
    const { result } = renderHook(() => useYouthPreferences(references));

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.appliedFilters).toEqual({
      search: '', programIds: [], cycleIds: [], schoolIds: [],
    });
    await waitFor(() => expect(preferenceApi.setPreference).toHaveBeenLastCalledWith(
      'youth-preferences', {
        filters: { programIds: [], cycleIds: [], schoolIds: [] },
      },
    ));
  });

  it('waits for schools and cycles, preserves saved IDs on failure, and repairs them independently on recovery', async () => {
    preferenceApi.getPreference.mockResolvedValue({
      filters: { programIds: ['program-1'], cycleIds: ['cycle-1'], schoolIds: ['school-1', 'removed-school'] },
    });
    const { result, rerender } = renderHook(
      ({ loading, schoolsError, cyclesError }: { loading: boolean; schoolsError: string; cyclesError: string }) => useYouthPreferences({
        ...references,
        cycleData: { data: [], isLoading: loading, error: cyclesError ? new Error(cyclesError) : null },
        schoolData: { data: schools, isLoading: loading, error: schoolsError ? new Error(schoolsError) : null },
      }),
      { initialProps: { loading: true, schoolsError: '', cyclesError: '' } },
    );

    expect(result.current.ready).toBe(false);
    rerender({ loading: false, schoolsError: 'Could not load schools', cyclesError: 'Could not load cycles' });
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.appliedFilters).toMatchObject({
      programIds: ['program-1'], cycleIds: ['cycle-1'], schoolIds: ['school-1', 'removed-school'],
    });

    rerender({ loading: false, schoolsError: '', cyclesError: 'Could not load cycles' });
    await waitFor(() => expect(result.current.appliedFilters.schoolIds).toEqual(['school-1']));
    expect(result.current.appliedFilters.cycleIds).toEqual(['cycle-1']);

    rerender({ loading: false, schoolsError: '', cyclesError: '' });
    await waitFor(() => expect(result.current.appliedFilters.cycleIds).toEqual([]));
    expect(result.current.appliedFilters.programIds).toEqual(['program-1']);
  });
});
