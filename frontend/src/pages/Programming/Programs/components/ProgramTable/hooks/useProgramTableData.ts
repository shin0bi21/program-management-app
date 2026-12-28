import type { TableSortState } from '../../../../../../common/features/Preferences/device/table/useTablePreferences';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import type { ProgramScope } from '../../../../../../../../backend/src/common/contracts/programScope.schemas';
import type { ProgramSortKey, ProgramTableRow } from '../../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import { getProgramTableData } from '../api/programTable.api';

/**
 * Loads complete program table rows for the supplied scope and sorting.
 * @param queryKey - Program list-only key prefix.
 * @param scope - Assignment scope selected by the page.
 * @param sorting - Selected TanStack sorting state.
 * @example useProgramTableData(['programs', 'table'], 'assigned', sorting).rows
 */
export default function useProgramTableData(
  queryKey: readonly unknown[],
  scope: ProgramScope | undefined,
  sorting: TableSortState<ProgramSortKey>,
) {
  const [{ id: key, desc }] = sorting;
  const direction = desc ? 'desc' : 'asc';

  return useInfiniteListQuery<ProgramTableRow>({
    ordering: { direction, getValue: program => getProgramSortValue(program, key) },
    queryKey: [...queryKey, scope, sorting],
    queryFn: ({ signal, pageParam }) => getProgramTableData(
      scope,
      { signal },
      { key, direction, cursor: pageParam },
    ),
    errorMessage: 'Could not load programs',
  });
}

/**
 * Supplies the server-compatible value for the selected program table order.
 * @param program - Complete saved program row.
 * @param key - Active table sort column.
 * @example getProgramSortValue(program, 'title') // lower-case title
 */
function getProgramSortValue(program: ProgramTableRow, key: ProgramSortKey) {
  return {
    title: program.title.toLowerCase(),
  }[key];
}
