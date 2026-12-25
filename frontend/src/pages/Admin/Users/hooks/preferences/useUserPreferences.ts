import { useMemo } from 'react';
import useAccountPreferences from '../../../../../common/features/Preferences/account/useAccountPreferences';
import {
  preferenceOptions,
} from '../../../../../common/features/Preferences/preferences';
import { accountRoleSchema, accountStatusSchema, type AccountFilters } from '../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import useAccountReferences from '../data/useAccountReferences';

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
      statuses: preferenceOptions(accountStatusSchema.options),
      roles: preferenceOptions(isAdmin ? accountRoleSchema.options : []),
    },
  });

  const accountReferences = useAccountReferences();
  const roles = accountReferences.data?.roles;
  const statuses = accountReferences.data?.statuses;

  const filterDefinitions = useMemo(() => [
    {
      id: 'statuses' as const,
      label: 'Status',
      options: (statuses ?? []).map(option => ({ id: option.id, label: option.name })),
    },
    ...(isAdmin ? [{
      id: 'roles' as const,
      label: 'Role',
      options: (roles ?? []).map(option => ({ id: option.id, label: option.name })),
    }] : []),
  ], [isAdmin, roles, statuses]);

  const appliedFilters = useMemo<AccountFilters>(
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
