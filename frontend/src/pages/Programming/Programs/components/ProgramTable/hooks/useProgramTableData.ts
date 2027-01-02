import type { TableSortState } from '../../../../../../common/features/Preferences/device/table/useTablePreferences';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import type { ProgramSortKey, ProgramTableRow } from '../../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import { getProgramTableData } from '../api/programTable.api';

/**
 * Loads complete program table rows in the selected order.
 * @param programsQueryKey - Page namespace for program queries.
 * @param sorting - Selected TanStack sorting state.
 * @example useProgramTableData(['programs'], sorting).rows
 */
export default function useProgramTableData(
  programsQueryKey: readonly unknown[],
  sorting: TableSortState<ProgramSortKey>,
) {
  const [{ id: sort, desc }] = sorting;
  const direction = desc ? 'desc' : 'asc';

  return useInfiniteListQuery<ProgramTableRow>({
    ordering: { direction, getValue: program => getProgramSortValue(program, sort) },
    queryKey: [...programsQueryKey, 'table', sorting],
    queryFn: ({ signal, pageParam }) => getProgramTableData(
      { sort, direction, cursor: pageParam ?? undefined },
      { signal },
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
