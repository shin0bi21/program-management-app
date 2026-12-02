import { useMemo } from 'react';
import useAccountPreferences from '../../../../../common/features/Preferences/account/useAccountPreferences';
import {
  preferenceOptions,
  type PagePreferences,
} from '../../../../../common/features/Preferences/preferences';
import type { UserFilters, UserRole, UserStatus } from '../../types';

export type UserPreferences = PagePreferences<UserFilters>;

/**
 * Restores saved account search and filters and supplies applied request filters.
 * @param isAdmin - Whether role filters are available.
 * @example search.apply('Alex') saves the applied account search alongside other preferences.
 */
export default function useUserPreferences(
  isAdmin: boolean,
): UserPreferences {
  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: 'account-filters',
    filters: {
      statuses: preferenceOptions<UserStatus>(['invited', 'active', 'inactive']),
      roles: preferenceOptions<UserRole>(isAdmin ? ['admin', 'project_manager', 'staff', 'youth'] : []),
    },
  });

  const filterDefinitions = useMemo(() => [
    { id: 'statuses' as const, label: 'Status', options: [
      { id: 'active', label: 'Active' },
      { id: 'invited', label: 'Invited' },
      { id: 'inactive', label: 'Inactive' },
    ] },
    ...(isAdmin ? [{ id: 'roles' as const, label: 'Role', options: [
      { id: 'admin', label: 'Admin' },
      { id: 'project_manager', label: 'Project Manager' },
      { id: 'staff', label: 'Staff' },
      { id: 'youth', label: 'Youth' },
    ] }] : []),
  ], [isAdmin]);

  const appliedFilters = useMemo<UserFilters>(
    () => ({ search: preferences.search, ...preferences.filters }),
    [preferences.filters, preferences.search],
  );

  return {
    ready,
    error,
    appliedFilters,
    search: {
      appliedValue: preferences.search,
      apply: search => applyPreferences({ search }),
    },
    filters: {
      values: preferences.filters,
      definitions: filterDefinitions,
      apply: filters => applyPreferences({ filters }),
    },
  };
}
