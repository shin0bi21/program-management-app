import { act, renderHook as renderHookBase, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProgramReference } from '../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';
import useLeadPreferences from './useLeadPreferences';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../tests/queryClientTestUtils';

const preferenceApi = vi.hoisted(() => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
vi.mock('../../../../common/features/Preferences/account/api/preferences.api', () => preferenceApi);

/**
 * Mounts the supplied hook with an isolated preference query cache.
 * @param callback - Hook rendered for this scenario.
 * @param options - Initial props and rendering options.
 * @example renderHook(() => usePreferences()) restores controls in a fresh cache.
 */
const renderHook: typeof renderHookBase = (callback, options) => renderHookBase(callback, {
  ...options,
  wrapper: createQueryClientWrapper(createTestQueryClient()),
});

const programs: ProgramReference[] = [{ id: 'program-1', title: 'Future Ready' }];

describe('useLeadPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    preferenceApi.getPreference.mockResolvedValue(null);
    preferenceApi.setPreference.mockImplementation((_key, value) => Promise.resolve(value));
  });

  it('restricts internal leads to their origin and removes saved submitter roles', async () => {
    preferenceApi.getPreference.mockResolvedValue({
      filters: { origins: ['external'], submitterRoles: ['parent'] },
    });
    const { result } = renderHook(() => (
      useLeadPreferences({
        origin: 'internal',
        preferenceKey: 'outreach-internal-leads-filters',
        programData: { data: programs, isLoading: false, error: null },
      })
    ));

    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(result.current.filters.definitions).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'submitterRoles' }),
    ]));
    expect(result.current.appliedFilters.submitterRoles).toEqual([]);
    expect(result.current.appliedFilters.origins).toEqual(['internal']);
    await waitFor(() => expect(preferenceApi.setPreference).toHaveBeenLastCalledWith(
      'outreach-internal-leads-filters', {
        search: '',
        filters: { statuses: [], programIds: [], submitterRoles: [] },
      },
    ));
  });

  it('restores external lead statuses and submitter roles with the external origin', async () => {
    preferenceApi.getPreference.mockResolvedValue({
      search: 'school',
      filters: {
        statuses: ['contacted'], programIds: ['program-1'],
        origins: ['internal'], submitterRoles: ['parent'],
      },
    });
    const { result } = renderHook(() => (
      useLeadPreferences({
        origin: 'external',
        preferenceKey: 'outreach-external-leads-filters',
        programData: { data: programs, isLoading: false, error: null },
      })
    ));

    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(result.current.appliedFilters.search).toBe('school');
    expect(result.current.appliedFilters.statuses).toEqual(['contacted']);
    expect(result.current.appliedFilters.programIds).toEqual(['program-1']);
    expect(result.current.appliedFilters.submitterRoles).toEqual(['parent']);
    await waitFor(() => expect(preferenceApi.setPreference).toHaveBeenLastCalledWith(
      'outreach-external-leads-filters', {
        search: 'school',
        filters: {
          statuses: ['contacted'], programIds: ['program-1'], submitterRoles: ['parent'],
        },
      },
    ));
  });

  it('repairs program availability while preserving applied controls', async () => {
    preferenceApi.getPreference.mockResolvedValue({
      filters: { programIds: ['removed-program'] },
    });
    const { result, rerender } = renderHook(({ error }: { error: Error | null }) => (
      useLeadPreferences({
        origin: 'external',
        preferenceKey: 'outreach-external-leads-filters',
        programData: { data: programs, isLoading: false, error },
      })
    ), { initialProps: { error: new Error('offline') as Error | null } });
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.appliedFilters.programIds).toEqual(['removed-program']);

    act(() => result.current.filters.apply({ statuses: ['contacted'] }));
    rerender({ error: null });

    await waitFor(() => expect(result.current.appliedFilters.programIds).toEqual([]));
    expect(result.current.appliedFilters.statuses).toEqual(['contacted']);
    expect(result.current.appliedFilters.search).toBe('');
    await waitFor(() => expect(preferenceApi.setPreference).toHaveBeenLastCalledWith(
      'outreach-external-leads-filters', {
        search: '',
        filters: {
          statuses: ['contacted'], programIds: [], submitterRoles: [],
        },
      },
    ));
  });
});
