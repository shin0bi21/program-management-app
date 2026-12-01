import { useMemo } from 'react';
import usePreferences from '../../../../../common/features/Preferences/hooks/usePreferences';
import useTableLayout from '../../../../../common/features/Preferences/hooks/useTableLayout';
import {
  preferenceText,
  preferenceOptions,
  preferenceSorting,
} from '../../../../../common/features/Preferences/preferences';
import type { PageFilterPreferences, PageSearchPreferences } from '../../../../../common/components/PageContainer/PageContainer.types';
import type { ListSort } from '../../../../../common/components/Table/Table.types';
import type { UserFilters, UserRole, UserSortKey, UserStatus } from '../../types';

const DEFAULT_SORTING: ListSort<UserSortKey> = { key: 'name', direction: 'asc' };


export interface UserPreferences {
  ready: boolean;
  error: string | null;
  appliedFilters: UserFilters;
  search: PageSearchPreferences;
  filters: PageFilterPreferences<Omit<UserFilters, 'search'>>;
  table: ReturnType<typeof useTableLayout> & {
    sorting: ListSort<UserSortKey>;
    setSorting: (sorting: ListSort<UserSortKey>) => void;
  };
}

/**
 * Restores saved account search, filters, and layout and supplies applied request filters.
 * @param isAdmin - Whether role filters are available.
 * @param tableKeys - Supported sorting and layout columns.
 * @example search.apply('Alex') saves the applied account search alongside other preferences.
 */
export function useUserPreferences(
  isAdmin: boolean,
  tableKeys: readonly UserSortKey[],
): UserPreferences {
  const layout = useTableLayout({ key: 'account-filters', tableKeys });
  const { preferences, applyPreferences, ready, error } = usePreferences({
    key: 'account-filters',
    fields: {
      search: preferenceText(),
      statuses: preferenceOptions<UserStatus>(['invited', 'active', 'inactive']),
      roles: preferenceOptions<UserRole>(isAdmin ? ['admin', 'project_manager', 'staff', 'youth'] : []),
      sorting: preferenceSorting(tableKeys, DEFAULT_SORTING),
    },
  });

  const filterCategories = useMemo(() => [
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

  const appliedFilters: UserFilters = {
    search: preferences.search,
    roles: preferences.roles,
    statuses: preferences.statuses,
  };

  return {
    ready,
    error,
    appliedFilters,
    search: {
      appliedValue: preferences.search,
      apply: (search: string) => applyPreferences({ search }),
    },
    filters: {
      values: {
        statuses: preferences.statuses,
        roles: preferences.roles,
      },
      definitions: filterCategories,
      apply: applyPreferences,
    },
    table: {
      sorting: preferences.sorting,
      setSorting: (sorting: ListSort<UserSortKey>) => applyPreferences({ sorting }),
      columnWidths: layout.columnWidths,
      setColumnWidths: layout.setColumnWidths,
      hiddenColumns: layout.hiddenColumns,
      setHiddenColumns: layout.setHiddenColumns,
    },
  };
}
