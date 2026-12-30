import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import type { SessionReferenceData } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import useSessionPreferences from './useSessionPreferences';

const preferenceApi = vi.hoisted(() => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
vi.mock('../../../../../common/features/Preferences/account/api/preferences.api', () => preferenceApi);
vi.mock('../../../../../auth/session', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));

const programs: SessionReferenceData['programs'] = [{
  id: 'program-1', title: 'Soft Skills', description: null, defaultDayOfWeek: 'tuesday',
  defaultStartTime: '17:00', defaultEndTime: '19:30', nextSessionDate: '2026-07-28', type: 'youth',
  enrollmentRequired: true, minAge: 12, maxAge: 15, categoryIds: ['session', 'planning_prep'],
}];
const cycles: CycleReference[] = [
  { id: 'cycle-1', title: 'Summer 2026', startsOn: '2026-07-01', endsOn: '2026-09-01', status: 'active' },
  { id: 'cycle-2', title: 'Fall 2026', startsOn: '2026-09-01', endsOn: '2026-12-01', status: 'upcoming' },
];
const sessionTypes: SessionReferenceData['sessionTypes'] = [{ id: 'Regular', name: 'Regular' }];
const statuses: SessionReferenceData['statuses'] = [
  { id: 'upcoming', name: 'Upcoming' },
  { id: 'completed', name: 'Completed' },
  { id: 'cancelled', name: 'Cancelled' },
];

const baseReferences: Parameters<typeof useSessionPreferences>[0] = {
  sessionData: { data: { programs, sessionTypes, statuses }, isLoading: false, error: null },
  cycleData: { data: cycles, isLoading: false, error: null },
};

describe('useSessionPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    preferenceApi.getPreference.mockResolvedValue(null);
    preferenceApi.setPreference.mockImplementation(async (_key: string, value: object) => value);
  });

  it('restores session filters, device view, and sibling cycle dateRange', async () => {
    localStorage.setItem('device-preferences:v1:user-1:view:session-preferences', JSON.stringify({ view: 'table' }));
    preferenceApi.getPreference.mockResolvedValue({
      search: 'workshop',
      filters: {
        programIds: ['program-1'],
        cycleIds: ['cycle-1'],
        sessionTypes: ['Regular'],
        statuses: ['completed'],
      },
    });
    const { result } = renderHook(() => useSessionPreferences(baseReferences), { wrapper: wrapper() });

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
    });
    expect(result.current.filters.definitions.find(definition => definition.id === 'statuses')?.options).toEqual([
      { id: 'upcoming', label: 'Upcoming' },
      { id: 'completed', label: 'Completed' },
      { id: 'cancelled', label: 'Cancelled' },
    ]);
  });

  it('waits for authoritative cycles before restoring a saved cycle', async () => {
    preferenceApi.getPreference.mockResolvedValue({ filters: { cycleIds: ['cycle-2'] } });
    const { result, rerender } = renderHook(({ loading }) => useSessionPreferences({
      ...baseReferences,
      cycleData: { data: loading ? undefined : cycles, isLoading: loading, error: null },
    }), { wrapper: wrapper(), initialProps: { loading: true } });

    expect(result.current.ready).toBe(false);
    rerender({ loading: false });

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.appliedFilters.cycleIds).toEqual(['cycle-2']);
  });

  it('preserves unverified option IDs during outages and repairs them independently on recovery', async () => {
    preferenceApi.getPreference.mockResolvedValue({
      filters: { programIds: ['saved-program'], cycleIds: ['saved-cycle'], sessionTypes: ['Regular'], statuses: ['cancelled'] },
    });
    const { result, rerender } = renderHook(({ optionsError, cyclesError }) => useSessionPreferences({
      sessionData: optionsError
        ? { data: undefined, isLoading: false, error: new Error('offline') }
        : { data: { programs: [], sessionTypes: [], statuses: [] }, isLoading: false, error: null },
      cycleData: cyclesError
        ? { data: undefined, isLoading: false, error: new Error('offline') }
        : { data: [], isLoading: false, error: null },
    }), { wrapper: wrapper(), initialProps: { optionsError: true, cyclesError: true } });

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.appliedFilters).toMatchObject({
      programIds: ['saved-program'], cycleIds: ['saved-cycle'], sessionTypes: ['Regular'], statuses: ['cancelled'],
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
});

function wrapper() {
  return createQueryClientWrapper(createTestQueryClient());
}
