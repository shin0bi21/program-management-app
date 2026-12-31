import { act, renderHook as renderBase, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import useHoursPreferences from './useHoursPreferences';

import { makeCycle } from '../../../../../tests/factories/cycle';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { getPreference, setPreference } from '../../../../../common/features/Preferences/account/api/preferences.api';
import type { PreferenceValue } from '../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import type { HoursFilters } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';

vi.mock('../../../../../common/features/Preferences/account/api/preferences.api', () => ({
  getPreference: vi.fn(),
  setPreference: vi.fn(),
}));
vi.mock('../../../../../auth/session', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));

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
const defaultFilters: Omit<HoursFilters, 'search'> = {
  staffIds: [], programIds: [], categories: [], cycleIds: [],
};

const cycles = [
  makeCycle(),
  makeCycle({ id: 'cycle-2', title: 'Fall 2026', startsOn: '2026-09-02', endsOn: '2026-12-31', status: 'upcoming' }),
];
const staff = [makeStaffReference()];
const programs = [{ id: 'program-1', title: 'Soft Skills' }];
const categories = [
  { id: 'meeting' as const, name: 'Meeting' },
  { id: 'accounting' as const, name: 'Accounting' },
  { id: 'marketing' as const, name: 'Marketing' },
];
const references = {
  staffData: { data: staff, isLoading: false, error: null },
  programData: { data: programs, isLoading: false, error: null },
  cycleData: { data: cycles, isLoading: false, error: null },
  hoursData: { data: { categories }, isLoading: false, error: null },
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
    localStorage.setItem('device-preferences:v1:user-1:view:hours-preferences', JSON.stringify({ view: 'table' }));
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
    expect(result.current.filters.values).toEqual({
      staffIds: ['staff-1'], programIds: ['program-1'], categories: ['meeting', 'accounting', 'marketing'],
      cycleIds: ['cycle-2'],
    });
  });

  it('preserves unverified selections during option and cycle outages and repairs them independently', async () => {
    savedPreference.preference = {
      search: '',
      filters: {
        ...defaultFilters,
        staffIds: ['removed-staff'],
        programIds: ['removed-program'],
        categories: ['planning_prep'],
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
      categories: ['planning_prep'], cycleIds: ['removed-cycle'],
    });

    rerender({ optionsError: false, cyclesError: true });
    await waitFor(() => expect(result.current.appliedFilters).toMatchObject({
      staffIds: [], programIds: [], categories: [],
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

    await waitFor(() => expect(result.current.appliedFilters).toMatchObject({
      search: 'workshop',
      cycleIds: ['cycle-1'],
    }));
    expect(result.current.dateRange).toEqual({ start: cycles[0].startsOn, end: cycles[0].endsOn });
    await waitFor(() => expect(setPreference).toHaveBeenLastCalledWith('hours-preferences', {
      search: 'workshop',
      filters: { ...defaultFilters, cycleIds: ['cycle-1'] },
    }));
  });
});
