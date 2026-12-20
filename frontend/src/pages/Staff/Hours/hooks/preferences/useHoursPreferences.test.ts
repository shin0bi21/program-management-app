import { act, renderHook as renderBase, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import useHoursPreferences, { type SavedHoursPreferences } from './useHoursPreferences';

import { makeStaffReference } from '../../../../../tests/factories/staff';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { getPreference, setPreference } from '../../../../../common/features/Preferences/account/api/preferences.api';
import type { PreferenceValue } from '../../../../../../../backend/src/features/settings/preferences/contracts/preference.schemas';

vi.mock('../../../../../common/features/Preferences/account/api/preferences.api', () => ({
  getPreference: vi.fn(),
  setPreference: vi.fn(),
}));

/**
 * Mounts the supplied hook with an isolated preference query cache.
 * @param callback - Hook rendered for this scenario.
 * @param options - Initial props and rendering options.
 * @example renderHook(() => usePreferences()) restores controls in a fresh cache.
 */
const renderHook: typeof renderBase = (callback, options) => renderBase(callback, {
  wrapper: createQueryClientWrapper(createTestQueryClient()),
  ...options,
});
const savedPreference: { preference: PreferenceValue | null } = {
  preference: null,
};
const defaultFilters: SavedHoursPreferences['filters'] = {
  staffIds: [], programIds: [], categories: [], types: [], cycleIds: [],
};

const cycles = [
  { id: 'cycle-1', title: 'Summer 2026', startsOn: '2026-07-01', endsOn: '2026-09-01', status: 'active' as const },
  { id: 'cycle-2', title: 'Fall 2026', startsOn: '2026-09-02', endsOn: '2026-12-31', status: 'upcoming' as const },
];
const staff = [makeStaffReference()];
const programs = [{ id: 'program-1', title: 'Soft Skills' }];
const categories = [
  { id: 'meeting' as const, name: 'Meeting' },
  { id: 'accounting' as const, name: 'Accounting' },
  { id: 'marketing' as const, name: 'Marketing' },
];
const types = [{ id: 'session' as const, name: 'Session' }];
const references = {
  staffData: { data: staff, isLoading: false, error: null },
  programData: { data: programs, isLoading: false, error: null },
  cycleData: { data: cycles, isLoading: false, error: null },
  hoursData: { data: { categories, types }, isLoading: false, error: null },
} satisfies Parameters<typeof useHoursPreferences>[0];

describe('useHoursPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    savedPreference.preference = null;
    vi.mocked(getPreference).mockImplementation(async () => {
      return savedPreference.preference;
    });
    vi.mocked(setPreference).mockImplementation(async (_key, value) => value);
  });

  it('waits for dependencies and restores saved Hours controls', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'user-1' }));
    localStorage.setItem('page-view:v1:user-1:hours-filters', JSON.stringify({ view: 'table' }));
    savedPreference.preference = {
      search: '',
      filters: {
        ...defaultFilters,
        staffIds: ['staff-1'], programIds: ['general', 'program-1'], categories: ['meeting', 'accounting', 'marketing'],
        types: ['session'], cycleIds: ['cycle-2'],
      },
    };
    const { result, rerender } = renderHook(
      ({ loading }) => useHoursPreferences({
        ...references,
        hoursData: { ...references.hoursData, isLoading: loading },
      }),
      { initialProps: { loading: true } },
    );
    expect(result.current.ready).toBe(false);

    rerender({ loading: false });
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.view).toBe('table');
    expect(result.current.filters.values).toEqual(expect.objectContaining({
      staffIds: ['staff-1'], programIds: ['program-1'], categories: ['meeting', 'accounting', 'marketing'],
      types: ['session'], cycleIds: ['cycle-2'],
    }));
  });

  it('preserves unverified selections during option and cycle outages and repairs them independently', async () => {
    savedPreference.preference = {
      search: '',
      filters: {
        ...defaultFilters,
        staffIds: ['removed-staff'],
        programIds: ['removed-program'],
        categories: ['planning_prep'],
        types: ['regular'],
        cycleIds: ['removed-cycle'],
      },
    };
    const { result, rerender } = renderHook(
      ({ optionsError, cyclesError }) => useHoursPreferences({
        staffData: optionsError ? { data: undefined, isLoading: false, error: new Error('Staff unavailable') } : references.staffData,
        programData: optionsError ? { data: undefined, isLoading: false, error: new Error('Programs unavailable') } : references.programData,
        hoursData: optionsError
          ? { data: undefined, isLoading: false, error: new Error('Hours options unavailable') }
          : references.hoursData,
        cycleData: cyclesError ? { data: undefined, isLoading: false, error: new Error('Cycles unavailable') } : references.cycleData,
      }),
      { initialProps: { optionsError: true, cyclesError: true } },
    );
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.appliedFilters).toMatchObject({
      staffIds: ['removed-staff'], programIds: ['removed-program'],
      categories: ['planning_prep'], types: ['regular'], cycleIds: ['removed-cycle'],
    });

    rerender({ optionsError: false, cyclesError: true });
    await waitFor(() => expect(result.current.appliedFilters).toMatchObject({
      staffIds: [], programIds: [], categories: [], types: [],
    }));
    expect(result.current.appliedFilters.cycleIds).toEqual(['removed-cycle']);

    rerender({ optionsError: false, cyclesError: false });
    await waitFor(() => expect(result.current.appliedFilters.cycleIds).toEqual([]));
  });

  it('saves cycle selections and derives the request date range', async () => {
    savedPreference.preference = { search: 'workshop', filters: defaultFilters };
    const { result } = renderHook(() => useHoursPreferences(references));
    await waitFor(() => expect(result.current.ready).toBe(true));

    act(() => result.current.filters.apply({ cycleIds: ['cycle-1'] }));

    expect(result.current.appliedFilters).toMatchObject({
      search: 'workshop',
      cycleIds: ['cycle-1'],
    });
    expect(result.current.dateRange).toEqual({ start: cycles[0].startsOn, end: cycles[0].endsOn });
    await waitFor(() => expect(setPreference).toHaveBeenLastCalledWith('hours-filters', {
      search: 'workshop',
      filters: { ...defaultFilters, cycleIds: ['cycle-1'] },
    }));
  });
});
