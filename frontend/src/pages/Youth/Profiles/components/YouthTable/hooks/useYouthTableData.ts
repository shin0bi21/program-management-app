import { getYouthTableData } from '../api/youthTable.api';
import type { TableSortState } from '../../../../../../common/features/Preferences/device/table/useTablePreferences';
import type { YouthFilters, YouthProfile } from '../../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import type { YouthSortKey } from '../../../../../../../../backend/src/features/youth/table/contracts/youthTable.schemas';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';

/**
 * Loads complete Youth profiles for the table.
 * @param youthQueryKey - Page namespace for Youth queries.
 * @param filters - Applied search and program, cycle, and school selections.
 * @param sorting - Selected TanStack sorting state, also used to reconcile saved rows in the cache.
 * @returns Loaded profiles, request feedback, and actions to load or retry pages.
 * @example useYouthTableData(['youth'], filters, [{ id: 'firstName', desc: false }])
 */
export default function useYouthTableData(
  youthQueryKey: readonly unknown[],
  filters: YouthFilters,
  sorting: TableSortState<YouthSortKey>,
  enabled = true,
) {
  const [{ id: sort, desc }] = sorting;
  const direction = desc ? 'desc' : 'asc';

  return useInfiniteListQuery<YouthProfile>({
    enabled,
    ordering: { direction, getValue: profile => getYouthSortValue(profile, sort) },
    queryKey: [...youthQueryKey, 'table', filters, sorting],
    queryFn: ({ signal, pageParam }) => getYouthTableData(
      { ...filters, sort, direction, cursor: pageParam ?? undefined },
      { signal },
    ),
    errorMessage: 'Could not load youth profiles',
  });
}

/**
 * Supplies the server-compatible value for a Youth table order.
 * @param profile - Complete saved Youth profile.
 * @param key - Column selected for ordering.
 * @example getYouthSortValue(profile, 'firstName') // lower-case first name
 */
function getYouthSortValue(profile: YouthProfile, key: YouthSortKey) {
  return {
    firstName: profile.firstName.toLowerCase(),
    lastName: profile.lastName.toLowerCase(),
    dateOfBirth: profile.dateOfBirth,
    school: profile.schoolName?.toLowerCase() ?? null,
  }[key];
}
