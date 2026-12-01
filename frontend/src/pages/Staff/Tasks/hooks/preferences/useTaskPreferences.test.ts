import { act, renderHook as renderBase, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { TaskReferences } from '../data/useTaskReferenceData';
import useTaskPreferences, { type SavedTaskPreferences } from './useTaskPreferences';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { getPreference, setPreference } from '../../../../../common/features/Preferences/api/preferences.api';

vi.mock('../../../../../common/features/Preferences/api/preferences.api', () => ({
  getPreference: vi.fn(),
  setPreference: vi.fn(),
}));

/**
 * Mounts the supplied hook with an isolated preference query cache.
 * @param callback - Hook rendered for this scenario.
 * @param options - Initial props and rendering options.
 * @example renderHook(() => useTaskPreferences(references, tableKeys))
 */
const renderHook: typeof renderBase = (callback, options) => renderBase(callback, {
  wrapper: createQueryClientWrapper(createTestQueryClient()),
  ...options,
});
const savedPreference: { preference: Partial<SavedTaskPreferences> | null } = {
  preference: null,
};
const defaultFilters: SavedTaskPreferences['filters'] = {
  cycleIds: [], search: '', staffIds: [], programIds: [], categories: [], statuses: [],
};

const references = {
  staffData: {
    data: [{
      id: 'staff-1', firstName: 'Zoe', lastName: 'Wilson', name: 'Zoe Wilson', role: 'staff', writable: true,
    }],
    isLoading: false,
    error: null,
  },
  programData: {
    data: [{ id: 'program-1', title: 'Soft Skills' }],
    isLoading: false,
    error: null,
  },
  taskData: {
    data: {
      categories: [
        { id: 'planning_prep', name: 'Planning / Prep' },
        { id: 'meeting', name: 'Meeting' },
      ],
      statuses: [
        { id: 'in_progress', name: 'In Progress' },
        { id: 'completed', name: 'Completed' },
      ],
    },
    isLoading: false,
    error: null,
  },
  cycleData: {
    data: [{
      id: 'cycle-1', title: 'Long cycle', startsOn: '2025-01-01', endsOn: '2027-12-31', state: 'active',
    }],
    isLoading: false,
    error: null,
  },
} satisfies TaskReferences;

const tableKeys = [
  'firstName', 'lastName', 'title', 'category', 'program', 'startDate', 'dueDate', 'status',
] as const;

describe('useTaskPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('user', JSON.stringify({ id: 'user-1' }));
    savedPreference.preference = null;
    vi.mocked(getPreference).mockImplementation(async () => savedPreference.preference);
    vi.mocked(setPreference).mockImplementation(async (_key, value) => value);
  });

  it('waits for options and restores saved task controls', async () => {
    savedPreference.preference = {
      filters: {
        ...defaultFilters,
        search: 'workshop',
        staffIds: ['staff-1'],
        programIds: ['program-1'],
        categories: ['planning_prep'],
        statuses: ['in_progress'],
      },
      sorting: { key: 'startDate', direction: 'asc' },
    };
    const { result, rerender } = renderHook(
      ({ optionsLoading }) => useTaskPreferences({
        ...references,
        taskData: { ...references.taskData, isLoading: optionsLoading },
      }, tableKeys),
      { initialProps: { optionsLoading: true } },
    );

    expect(result.current.ready).toBe(false);
    rerender({ optionsLoading: false });

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current).toMatchObject({
      view: 'calendar',
      search: { appliedValue: 'workshop' },
      filters: {
        values: { staffIds: ['staff-1'], programIds: ['program-1'], categories: ['planning_prep'], statuses: ['in_progress'] },
      },
      table: {
        sorting: { key: 'startDate', direction: 'asc' },
        columnWidths: {},
        hiddenColumns: [],
      },
    });
    expect(getPreference).toHaveBeenCalledWith('task-preferences', expect.anything());
  });

  it('saves cycle and search updates together while preserving view', async () => {
    savedPreference.preference = { view: 'table', filters: { ...defaultFilters, cycleIds: ['cycle-1'] } };
    const { result } = renderHook(() => useTaskPreferences(references, tableKeys));
    await waitFor(() => expect(result.current.ready).toBe(true));

    act(() => result.current.search.apply('workshop'));
    expect(result.current.appliedFilters).toMatchObject({ search: 'workshop', cycleIds: ['cycle-1'] });
    await waitFor(() => expect(setPreference).toHaveBeenLastCalledWith('task-preferences', expect.objectContaining({
      filters: { ...defaultFilters, search: 'workshop', cycleIds: ['cycle-1'] },
      view: 'table',
    })));

    act(() => result.current.filters.apply({ cycleIds: [] }));
    await waitFor(() => expect(setPreference).toHaveBeenLastCalledWith('task-preferences', expect.objectContaining({
      filters: { ...defaultFilters, search: 'workshop', cycleIds: [] },
      view: 'table',
    })));
  });

  it('resets legacy flat filters while retaining valid saved view and sorting', async () => {
    const sorting = { key: 'title', direction: 'desc' } as const;
    vi.mocked(getPreference).mockResolvedValue({
      cycleIds: ['cycle-1'], search: 'old search', view: 'table', sorting,
    });
    const { result } = renderHook(() => useTaskPreferences(references, tableKeys));

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.appliedFilters).toEqual(defaultFilters);
    await waitFor(() => expect(setPreference).toHaveBeenLastCalledWith('task-preferences', {
      filters: defaultFilters, view: 'table', sorting,
    }));
  });

  it('preserves unverified IDs during option and cycle outages and scrubs them independently on recovery', async () => {
    savedPreference.preference = {
      filters: {
        ...defaultFilters,
        cycleIds: ['cycle-1', 'removed-cycle'],
        staffIds: ['staff-1', 'removed-staff'],
        programIds: ['program-1', 'removed-program'],
      },
    };
    const unavailable = { data: undefined, isLoading: false, error: new Error('Reference data unavailable') };
    const { result, rerender } = renderHook<ReturnType<typeof useTaskPreferences>, TaskReferences>(
      referenceData => useTaskPreferences(referenceData, tableKeys),
      {
        initialProps: {
          staffData: unavailable,
          programData: unavailable,
          taskData: unavailable,
          cycleData: { ...references.cycleData, error: new Error('Cycles unavailable') },
        },
      },
    );

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.appliedFilters).toMatchObject({
      cycleIds: ['cycle-1', 'removed-cycle'],
      staffIds: ['staff-1', 'removed-staff'],
      programIds: ['program-1', 'removed-program'],
    });

    rerender({ ...references, cycleData: { ...references.cycleData, error: new Error('Cycles unavailable') } });
    await waitFor(() => expect(result.current.appliedFilters).toMatchObject({
      cycleIds: ['cycle-1', 'removed-cycle'],
      staffIds: ['staff-1'],
      programIds: ['program-1'],
    }));

    rerender(references);
    await waitFor(() => expect(result.current.appliedFilters).toMatchObject({
      cycleIds: ['cycle-1'],
      staffIds: ['staff-1'],
      programIds: ['program-1'],
    }));
  });
});
