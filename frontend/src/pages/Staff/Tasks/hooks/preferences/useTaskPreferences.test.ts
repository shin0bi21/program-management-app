import { renderHook as renderBase, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import useTaskPreferences from './useTaskPreferences';

import { makeCycle } from '../../../../../tests/factories/cycle';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { getPreference, setPreference } from '../../../../../common/features/Preferences/account/api/preferences.api';
import type { PreferenceValue } from '../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import type { TaskFilters } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

vi.mock('../../../../../common/features/Preferences/account/api/preferences.api', () => ({
  getPreference: vi.fn(),
  setPreference: vi.fn(),
}));

/**
 * Mounts the supplied hook with an isolated preference query cache.
 * @param callback - Hook rendered for this scenario.
 * @param options - Initial props and rendering options.
 * @example renderHook(() => useTaskPreferences(references))
 */
const renderHook: typeof renderBase = (callback, options) => renderBase(callback, {
  wrapper: createQueryClientWrapper(createTestQueryClient()),
  ...options,
});
const savedPreference: { preference: PreferenceValue | null } = {
  preference: null,
};
const defaultFilters: Omit<TaskFilters, 'search'> = {
  cycleIds: [], staffIds: [], programIds: [], categories: [], statuses: [],
};

const references = {
  staffData: {
    data: [makeStaffReference()],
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
        { id: 'open', name: 'Open' },
        { id: 'closed', name: 'Closed' },
      ],
      schedules: [],
    },
    isLoading: false,
    error: null,
  },
  cycleData: {
    data: [makeCycle({ startsOn: '2025-01-01', endsOn: '2027-12-31' })],
    isLoading: false,
    error: null,
  },
} satisfies Parameters<typeof useTaskPreferences>[0];

describe('useTaskPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    savedPreference.preference = null;
    vi.mocked(getPreference).mockImplementation(async () => savedPreference.preference);
    vi.mocked(setPreference).mockImplementation(async (_key, value) => value);
  });

  it('waits for options and restores saved task controls', async () => {
    savedPreference.preference = {
      search: 'workshop',
      filters: {
        ...defaultFilters,
        staffIds: ['staff-1'],
        programIds: ['program-1'],
        categories: ['planning_prep'],
        statuses: ['open'],
      },
    };
    const { result, rerender } = renderHook(
      ({ optionsLoading }) => useTaskPreferences({
        ...references,
        taskData: { ...references.taskData, isLoading: optionsLoading },
      }),
      { initialProps: { optionsLoading: true } },
    );

    expect(result.current.ready).toBe(false);
    rerender({ optionsLoading: false });

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current).toMatchObject({
      view: 'calendar',
      search: { appliedValue: 'workshop' },
      filters: {
        values: { staffIds: ['staff-1'], programIds: ['program-1'], categories: ['planning_prep'], statuses: ['open'] },
      },
    });
    expect(getPreference).toHaveBeenCalledWith('task-preferences', expect.anything());
  });

  it('preserves unverified IDs during option and cycle outages and scrubs them independently on recovery', async () => {
    savedPreference.preference = {
      search: '',
      filters: {
        ...defaultFilters,
        cycleIds: ['cycle-1', 'removed-cycle'],
        staffIds: ['staff-1', 'removed-staff'],
        programIds: ['program-1', 'removed-program'],
      },
    };
    const unavailable = { data: undefined, isLoading: false, error: new Error('Reference data unavailable') };
    const { result, rerender } = renderHook<ReturnType<typeof useTaskPreferences>, Parameters<typeof useTaskPreferences>[0]>(
      referenceData => useTaskPreferences(referenceData),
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
