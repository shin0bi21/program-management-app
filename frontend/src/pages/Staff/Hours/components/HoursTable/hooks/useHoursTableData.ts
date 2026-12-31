import { getHoursTableData } from '../api/hoursTable.api';
import type { HoursFilters, Hours } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import type { HoursSortKey } from '../../../../../../../../backend/src/features/staff/hours/table/contracts/hoursTable.schemas';
import type { TableSortState } from '../../../../../../common/features/Preferences/device/table/useTablePreferences';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';

/**
 * Loads complete Hours rows for the applied table controls.
 * @param hoursQueryKey - Page namespace for Hours queries.
 * @param filters - Applied page filters.
 * @param sorting - Selected TanStack sorting state.
 * @example useHoursTableData(['hours'], filters, sorting)
 */
export default function useHoursTableData(
  hoursQueryKey: readonly unknown[],
  filters: HoursFilters,
  sorting: TableSortState<HoursSortKey>,
  enabled = true,
) {
  const [{ id: sort, desc }] = sorting;
  const direction = desc ? 'desc' : 'asc';

  return useInfiniteListQuery<Hours>({
    enabled,
    ordering: { direction, getValue: entry => getHoursSortValue(entry, sort) },
    queryKey: [...hoursQueryKey, 'table', filters, sorting],
    queryFn: ({ signal, pageParam }) => getHoursTableData(
      { ...filters, sort, direction, cursor: pageParam ?? undefined },
      { signal },
    ),
    errorMessage: 'Could not load hours',
  });
}

/**
 * Supplies the server-compatible value for the selected Hours table order.
 * @param entry - Complete saved hours record.
 * @param key - Column selected for ordering.
 * @example getHoursSortValue(entry, 'hours') // numeric hours
 */
function getHoursSortValue(entry: Hours, key: HoursSortKey) {
  const value = entry[key];
  return typeof value === 'string' ? value.toLowerCase() : value;
}
