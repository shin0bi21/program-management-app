import { useMemo } from 'react';
import useAccountPreferences from '../../../../../common/features/Preferences/account/useAccountPreferences';
import {
  preferenceOptions,
} from '../../../../../common/features/Preferences/preferences';
import {
  USER_ROLE_LABELS,
  USER_ROLES,
  USER_STATUSES,
  type UserFilters,
  type UserRole,
  type UserStatus,
} from '../../types';

/**
 * Restores saved account search and filters and supplies applied request filters.
 * @param isAdmin - Whether role filters are available.
 * @example search.apply('Alex') saves the applied account search alongside other preferences.
 */
export default function useUserPreferences(
  isAdmin: boolean,
) {
  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: 'account-filters',
    filters: {
      statuses: preferenceOptions<UserStatus>(USER_STATUSES),
      roles: preferenceOptions<UserRole>(isAdmin ? USER_ROLES : []),
    },
  });

  const filterDefinitions = useMemo(() => [
    { id: 'statuses' as const, label: 'Status', options: [
      { id: 'active', label: 'Active' },
      { id: 'invited', label: 'Invited' },
      { id: 'inactive', label: 'Inactive' },
    ] },
    ...(isAdmin ? [{
      id: 'roles' as const,
      label: 'Role',
      options: USER_ROLES.map(role => ({ id: role, label: USER_ROLE_LABELS[role] })),
    }] : []),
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
      apply: (search: string) => applyPreferences({ search }),
    },
    filters: {
      values: preferences.filters,
      definitions: filterDefinitions,
      apply: (filters: Partial<typeof preferences.filters>) => applyPreferences({ filters }),
    },
  };
}
