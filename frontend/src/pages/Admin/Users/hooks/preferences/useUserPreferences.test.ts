import { act, renderHook as renderHookBase, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';

import useUserPreferences from './useUserPreferences';

const preferenceApi = vi.hoisted(() => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
vi.mock('../../../../../common/features/Preferences/account/api/preferences.api', () => preferenceApi);
vi.mock('../../api/accounts.api', () => ({
  getAccountReferenceData: vi.fn().mockResolvedValue({
    roles: [
      { id: 'staff', name: 'Staff' },
      { id: 'project_manager', name: 'Project Manager' },
      { id: 'admin', name: 'Admin' },
      { id: 'youth', name: 'Youth' },
    ],
    statuses: [
      { id: 'invited', name: 'Invited' },
      { id: 'active', name: 'Active' },
      { id: 'inactive', name: 'Inactive' },
    ],
  }),
}));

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

describe('useUserPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    preferenceApi.getPreference.mockResolvedValue(null);
    preferenceApi.setPreference.mockImplementation((_key, value) => Promise.resolve(value));
  });

  it('restores and saves admin role and status filters', async () => {
    preferenceApi.getPreference.mockResolvedValue({
      filters: { statuses: ['active'], roles: ['staff', 'project_manager'] },
    });
    const { result } = renderHook(() => useUserPreferences(true));

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.appliedFilters.roles).toEqual(['staff', 'project_manager']);
    expect(result.current.appliedFilters.statuses).toEqual(['active']);

    act(() => result.current.filters.apply({ statuses: ['inactive'], roles: ['youth'] }));

    await waitFor(() => expect(preferenceApi.setPreference).toHaveBeenLastCalledWith(
      'account-preferences', {
        search: '',
        filters: { statuses: ['inactive'], roles: ['youth'] },
      },
    ));
  });

  it('removes admin-only role filters for staff', async () => {
    preferenceApi.getPreference.mockResolvedValue({
      filters: { statuses: ['active'], roles: ['admin'] },
    });
    const { result } = renderHook(() => useUserPreferences(false));

    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(result.current.filters.definitions.some(category => category.id === 'roles')).toBe(false);
    expect(result.current.appliedFilters.roles).toEqual([]);
    expect(result.current.appliedFilters.statuses).toEqual(['active']);
    await waitFor(() => expect(preferenceApi.setPreference).toHaveBeenLastCalledWith('account-preferences', {
      search: '',
      filters: { statuses: ['active'], roles: [] },
    }));
  });
});
