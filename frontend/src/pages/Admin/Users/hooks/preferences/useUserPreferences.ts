import { useMemo } from 'react';
import useFilterPreferences from '../../../../../common/features/Preferences/account/filters/useFilterPreferences';
import useSearchPreference from '../../../../../common/features/Preferences/account/search/useSearchPreference';
import useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import { preferenceList } from '../../../../../common/features/Preferences/preferences.utils';
import { accountRoleSchema, accountStatusSchema, type AccountFilters } from '../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import { accountSortKeySchema } from '../../../../../../../backend/src/features/admin/accounts/table/contracts/accountTable.schemas';
import useAccountReferences from '../data/useAccountReferences';

/**
 * Restores saved account search and filters and supplies applied request filters.
 * @param isAdmin - Whether role filters are available.
 * @example search.apply('Alex') saves the applied account search alongside other preferences.
 */
export default function useUserPreferences(
  isAdmin: boolean,
) {
  const table = useTablePreferences({
    key: 'account-preferences',
    sortKeys: accountSortKeySchema.options,
    defaultSorting: [{ id: 'name', desc: false }],
  });
  const search = useSearchPreference('account-preferences');
  const filters = useFilterPreferences({
    key: 'account-preferences',
    filters: {
      statuses: preferenceList({ allowed: accountStatusSchema.options }),
      roles: preferenceList({ allowed: isAdmin ? accountRoleSchema.options : [] }),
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
    () => ({ search: search.appliedValue, ...filters.values }),
    [filters.values, search.appliedValue],
  );

  return {
    ready: search.ready && filters.ready,
    error: search.error ?? filters.error,
    table,
    appliedFilters,
    search: {
      appliedValue: search.appliedValue,
      apply: search.apply,
    },
    filters: {
      values: filters.values,
      definitions: filterDefinitions,
      apply: filters.apply,
    },
  };
}
