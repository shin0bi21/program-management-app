import { getYouth } from '../../../api/youth.api';
import type { ListSort } from '../../../../../common/components/Table/Table.types';
import type { YouthFilters, YouthSortKey, YouthProfile } from '../../../types';
import useInfiniteListQuery from '../../../../../query/hooks/useInfiniteListQuery';

/**
 * Loads complete Youth profiles for the table.
 * @param filters - Applied search, program, and cycle selections.
 * @param sorting - Selected column and direction, also used to reconcile saved rows in the cache.
 * @returns Loaded profiles, request feedback, and actions to load or retry pages.
 * @example useYouthTableData({ search: 'Jamie' }, { key: 'firstName', direction: 'asc' })
 */
export default function useYouthTableData(
  filters: YouthFilters,
  sorting: ListSort<YouthSortKey>,
) {
  return useInfiniteListQuery<YouthProfile>({
    ordering: { direction: sorting.direction, getValue: profile => getYouthSortValue(profile, sorting.key) },
    queryKey: ['youth', 'table', filters, sorting],
    queryFn: ({ signal, pageParam }) => getYouth(
      undefined,
      filters,
      { signal },
      { ...sorting, cursor: pageParam ?? undefined },
    ),
    errorMessage: 'Failed to load youth profiles',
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
