import { getHoursTableData } from '../api/hoursTable.api';
import type { HoursFilters, Hours } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import type { HoursSortKey } from '../../../../../../../../backend/src/features/staff/hours/table/contracts/hoursTable.schemas';
import type { TableSortState } from '../../../../../../common/features/Preferences/device/hooks/useDevicePreferences/useDevicePreferences';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';

/**
 * Loads complete Hours rows for the applied table controls.
 * @param queryKey - Hours list-only key prefix.
 * @param filters - Applied page filters.
 * @param sorting - Selected TanStack sorting state.
 * @example useHoursTableData(['hours', 'table'], filters, sorting)
 */
export default function useHoursTableData(
  queryKey: readonly unknown[],
  filters: HoursFilters,
  sorting: TableSortState<HoursSortKey>,
  enabled = true,
) {
  const [{ id: key, desc }] = sorting;
  const direction = desc ? 'desc' : 'asc';

  return useInfiniteListQuery<Hours>({
    enabled,
    ordering: { direction, getValue: item => getHoursSortValue(item, key) },
    queryKey: [...queryKey, filters, sorting],
    queryFn: ({ signal, pageParam }) => getHoursTableData(
      filters,
      { signal },
      { key, direction, cursor: pageParam },
    ),
    errorMessage: 'Could not load hours',
  });
}

/**
 * Supplies the server-compatible value for the selected Hours table order.
 * @param item - Complete saved hours record.
 * @param key - Column selected for ordering.
 * @example getHoursSortValue(item, 'hours') // numeric hours
 */
function getHoursSortValue(item: Hours, key: HoursSortKey) {
  const value = item[key];
  return typeof value === 'string' ? value.toLowerCase() : value;
}
