import { getYouthTableData } from '../api/youthTable.api';
import type { ListSort } from '../../../../../common/components/Table/Table.types';
import type { YouthFilters, YouthSortKey, YouthProfile } from '../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import useInfiniteListQuery from '../../../../../query/hooks/useInfiniteListQuery';

/**
 * Loads complete Youth profiles for the table.
 * @param queryKey - Youth table query prefix shared with the page's save reconciliation.
 * @param filters - Applied search and program, cycle, and school selections.
 * @param sorting - Selected column and direction, also used to reconcile saved rows in the cache.
 * @returns Loaded profiles, request feedback, and actions to load or retry pages.
 * @example useYouthTableData(YOUTH_TABLE_QUERY_KEY, filters, { key: 'firstName', direction: 'asc' })
 */
export default function useYouthTableData(
  queryKey: readonly unknown[],
  filters: YouthFilters,
  sorting: ListSort<YouthSortKey>,
) {
  return useInfiniteListQuery<YouthProfile>({
    ordering: { direction: sorting.direction, getValue: profile => getYouthSortValue(profile, sorting.key) },
    queryKey: [...queryKey, filters, sorting],
    queryFn: ({ signal, pageParam }) => getYouthTableData(
      filters,
      { signal },
      { ...sorting, cursor: pageParam },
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
    activeProgram: profile.activeProgram?.program.toLowerCase() ?? null,
  }[key];
}
