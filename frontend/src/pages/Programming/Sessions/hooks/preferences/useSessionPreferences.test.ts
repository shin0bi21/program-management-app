import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ProgramCycle } from '../../../../../common/features/programming/cycles/types';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import type { Program } from '../../../Programs/types';
import type { SessionType } from '../../types';
import type { SessionReferences } from '../data/useSessionReferenceData';
import useSessionPreferences from './useSessionPreferences';

const preferenceApi = vi.hoisted(() => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
vi.mock('../../../../../common/features/Preferences/api/preferences.api', () => preferenceApi);

const programs: Program[] = [{
  id: 'program-1', title: 'Soft Skills', description: null, defaultDayOfWeek: 'tuesday',
  defaultStartTime: '17:00', defaultEndTime: '19:30', timezone: 'America/Toronto',
  enrollmentRequired: true, minAge: 12, maxAge: 15,
}];
const cycles: ProgramCycle[] = [
  { id: 'cycle-1', title: 'Summer 2026', startsOn: '2026-07-01', endsOn: '2026-09-01', state: 'active' },
  { id: 'cycle-2', title: 'Fall 2026', startsOn: '2026-09-01', endsOn: '2026-12-01', state: 'upcoming' },
];
const sessionTypes: SessionType[] = [{ id: 'Regular', name: 'Regular' }];
const tableKeys = ['program', 'cycle', 'title', 'date', 'time', 'type', 'status'] as const;

const baseReferences: SessionReferences = {
  sessionData: { data: { programs, sessionTypes }, isLoading: false, error: null },
  cycleData: { data: cycles, isLoading: false, error: null },
};

describe('useSessionPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('user', JSON.stringify({ id: 'user-1' }));
    preferenceApi.getPreference.mockResolvedValue(null);
    preferenceApi.setPreference.mockImplementation(async (_key: string, value: object) => value);
  });

  const wrapper = () => createQueryClientWrapper(createTestQueryClient());

  it('restores nested session filters, view, sorting, and sibling cycle dateRange', async () => {
    preferenceApi.getPreference.mockResolvedValue({
      view: 'table',
      filters: {
        search: 'workshop',
        programIds: ['program-1'],
        cycleIds: ['cycle-1'],
        sessionTypes: ['Regular'],
        statuses: ['completed'],
      },
      sorting: { key: 'title', direction: 'asc' },
    });
    const { result } = renderHook(() => useSessionPreferences(baseReferences, tableKeys), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current).toMatchObject({
      view: 'table',
      dateRange: { start: '2026-07-01', end: '2026-09-01' },
      appliedFilters: {
        search: 'workshop',
        programIds: ['program-1'],
        cycleIds: ['cycle-1'],
        sessionTypes: ['Regular'],
        statuses: ['completed'],
      },
      filters: { values: { programIds: ['program-1'], cycleIds: ['cycle-1'], sessionTypes: ['Regular'], statuses: ['completed'] } },
      table: { sorting: { key: 'title', direction: 'asc' } },
    });
    expect(result.current.filters.definitions.some(group => group.id === 'cycleIds')).toBe(true);
    expect(result.current.filters.definitions.some(group => (group.id as string) === 'dateRange')).toBe(false);
  });

  it('resets legacy flat saved filters to defaults while preserving view and sorting', async () => {
    preferenceApi.getPreference.mockResolvedValue({
      view: 'table',
      programIds: ['program-1'],
      cycleIds: ['cycle-1'],
      sorting: { key: 'title', direction: 'asc' },
    });
    const { result } = renderHook(() => useSessionPreferences(baseReferences, tableKeys), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.view).toBe('table');
    expect(result.current.table.sorting).toEqual({ key: 'title', direction: 'asc' });
    expect(result.current.appliedFilters).toEqual({
      search: '',
      programIds: [],
      cycleIds: [],
      sessionTypes: [],
      statuses: [],
    });
  });

  it('waits for authoritative cycles before restoring a saved cycle', async () => {
    preferenceApi.getPreference.mockResolvedValue({ filters: { cycleIds: ['cycle-2'] } });
    const { result, rerender } = renderHook(({ loading }) => useSessionPreferences({
      ...baseReferences,
      cycleData: { data: loading ? undefined : cycles, isLoading: loading, error: null },
    }, tableKeys), { wrapper: wrapper(), initialProps: { loading: true } });

    expect(result.current.ready).toBe(false);
    rerender({ loading: false });

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.appliedFilters.cycleIds).toEqual(['cycle-2']);
  });

  it('preserves unverified option IDs during outages and repairs them independently on recovery', async () => {
    preferenceApi.getPreference.mockResolvedValue({
      filters: { programIds: ['saved-program'], cycleIds: ['saved-cycle'], sessionTypes: ['Regular'] },
    });
    const { result, rerender } = renderHook(({ optionsError, cyclesError }) => useSessionPreferences({
      sessionData: optionsError
        ? { data: undefined, isLoading: false, error: new Error('offline') }
        : { data: { programs: [], sessionTypes: [] }, isLoading: false, error: null },
      cycleData: cyclesError
        ? { data: undefined, isLoading: false, error: new Error('offline') }
        : { data: [], isLoading: false, error: null },
    }, tableKeys), { wrapper: wrapper(), initialProps: { optionsError: true, cyclesError: true } });

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.appliedFilters).toMatchObject({
      programIds: ['saved-program'], cycleIds: ['saved-cycle'], sessionTypes: ['Regular'],
    });

    rerender({ optionsError: false, cyclesError: true });
    await waitFor(() => expect(result.current.filters.values).toEqual({
      programIds: [], cycleIds: ['saved-cycle'], sessionTypes: [], statuses: [],
    }));

    rerender({ optionsError: false, cyclesError: false });
    await waitFor(() => expect(result.current.filters.values).toEqual({
      programIds: [], cycleIds: [], sessionTypes: [], statuses: [],
    }));
  });

  it('persists nested filter patches without dropping unrelated saved controls', async () => {
    const { result } = renderHook(() => useSessionPreferences(baseReferences, tableKeys), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.ready).toBe(true));

    act(() => result.current.search.apply('workshop'));
    act(() => result.current.filters.apply({ cycleIds: ['cycle-1'] }));

    await waitFor(() => expect(result.current.appliedFilters).toMatchObject({
      search: 'workshop',
      cycleIds: ['cycle-1'],
    }));
    await waitFor(() => expect(preferenceApi.setPreference).toHaveBeenLastCalledWith(
      'session-filters',
      expect.objectContaining({
        filters: expect.objectContaining({ search: 'workshop', cycleIds: ['cycle-1'] }),
      }),
    ));
  });
});
