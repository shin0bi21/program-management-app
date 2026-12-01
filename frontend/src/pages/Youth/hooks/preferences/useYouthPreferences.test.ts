import { renderHook as renderHookBase, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProgramCycle } from '../../../../common/features/programming/cycles/types';
import type { ProgramReference } from '../../../../common/features/referenceData/api/referenceData.api';
import { YOUTH_TABLE_KEYS } from '../../types';
import { useYouthPreferences } from './useYouthPreferences';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../tests/queryClientTestUtils';

const preferenceApi = vi.hoisted(() => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
vi.mock('../../../../common/features/Preferences/api/preferences.api', () => preferenceApi);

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
const cycles: ProgramCycle[] = [{
  id: 'cycle-1', title: 'Summer 2026', startsOn: '2026-07-01', endsOn: '2026-09-01', state: 'active',
}];
const schools = [{ id: 'school-1', name: 'Central School' }, { id: 'school-2', name: 'West School' }];
const tableKeys = YOUTH_TABLE_KEYS;
const references = {
  programData: { data: programs, isLoading: false, error: null },
  cycleData: { data: cycles, isLoading: false, error: null },
  schoolData: { data: schools, isLoading: false, error: null },
};

describe('useYouthPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('user', JSON.stringify({ id: 'user-1' }));
    preferenceApi.getPreference.mockResolvedValue(null);
    preferenceApi.setPreference.mockImplementation((_key, value) => Promise.resolve(value));
  });

  it('waits for the authenticated role before applying staff defaults', async () => {
    const { result, rerender } = renderHook(
      ({ role }: { role: string | null }) => useYouthPreferences({
        role,
        ...references,
        tableKeys,
      }),
      { initialProps: { role: null as string | null } },
    );

    expect(result.current.ready).toBe(false);

    rerender({ role: 'staff' });

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.appliedFilters.search).toBe('');
    expect(result.current.appliedFilters.cycleIds).toEqual([]);
    expect(result.current.appliedFilters.programIds).toEqual(['program-1']);
  });

  it('clears a saved stale program instead of reapplying staff program defaults', async () => {
    preferenceApi.getPreference.mockResolvedValue({
      statuses: ['active'],
      programIds: ['removed-program'],
      sorting: { key: 'firstName', direction: 'asc' },
    });
    const { result } = renderHook(() => useYouthPreferences({
      role: 'staff',
      ...references,
      tableKeys,
    }));

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.appliedFilters.programIds).toEqual([]);
    await waitFor(() => expect(preferenceApi.setPreference).toHaveBeenLastCalledWith(
      'youth-profile-filters', expect.objectContaining({ programIds: [] }),
    ));
  });

  it('waits for schools and cycles, preserves saved IDs on failure, and repairs them independently on recovery', async () => {
    preferenceApi.getPreference.mockResolvedValue({
      programIds: ['program-1'], cycleIds: ['cycle-1'], schoolIds: ['school-1', 'removed-school'],
    });
    const { result, rerender } = renderHook(
      ({ loading, schoolsError, cyclesError }: { loading: boolean; schoolsError: string; cyclesError: string }) => useYouthPreferences({
        role: 'admin',
        ...references,
        cycleData: { data: [], isLoading: loading, error: cyclesError ? new Error(cyclesError) : null },
        schoolData: { data: schools, isLoading: loading, error: schoolsError ? new Error(schoolsError) : null },
        tableKeys,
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
