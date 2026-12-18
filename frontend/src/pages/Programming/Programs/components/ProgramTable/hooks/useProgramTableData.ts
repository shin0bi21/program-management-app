import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import type { ListSort } from '../../../../../../common/components/Table/Table.types';
import type { ProgramScope } from '../../../../../../../../backend/src/common/contracts/programScope.schemas';
import type { ProgramSortKey, ProgramTableRow } from '../../../../../../../../backend/src/features/programming/programs/contracts/program.schemas';
import { getProgramTableData } from '../api/programTable.api';

/**
 * Loads complete program table rows for the supplied scope in the selected server order.
 * @param queryKey - Program list-only key prefix.
 * @param scope - Assignment scope selected by the page.
 * @param sorting - Server-compatible table order.
 * @example useProgramTableData(['programs', 'table'], 'assigned', sorting).rows
 */
export default function useProgramTableData(
  queryKey: readonly unknown[],
  scope: ProgramScope | undefined,
  sorting: ListSort<ProgramSortKey>,
) {
  return useInfiniteListQuery<ProgramTableRow>({
    ordering: { direction: sorting.direction, getValue: program => getProgramSortValue(program, sorting.key) },
    queryKey: [...queryKey, scope, sorting],
    queryFn: ({ signal, pageParam }) => getProgramTableData(
      scope,
      { signal },
      { ...sorting, cursor: pageParam },
    ),
    errorMessage: 'Could not load programs',
  });
}

/**
 * Supplies the server-compatible value for the selected program table order.
 * @param program - Complete saved program whose fields match the server's table order.
 * @param key - Selected table column.
 * @example getProgramSortValue(program, 'title') // lower-case title
 */
function getProgramSortValue(program: ProgramTableRow, key: ProgramSortKey) {
  return {
    title: program.title.toLowerCase(),
  }[key];
}
