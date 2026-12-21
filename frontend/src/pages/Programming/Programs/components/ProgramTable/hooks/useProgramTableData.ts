import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import type { ProgramScope } from '../../../../../../../../backend/src/common/contracts/programScope.schemas';
import type { ProgramTableRow } from '../../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import { getProgramTableData } from '../api/programTable.api';

/**
 * Loads complete program table rows for the supplied scope in title order.
 * @param queryKey - Program list-only key prefix.
 * @param scope - Assignment scope selected by the page.
 * @example useProgramTableData(['programs', 'table'], 'assigned').rows
 */
export default function useProgramTableData(
  queryKey: readonly unknown[],
  scope: ProgramScope | undefined,
) {
  return useInfiniteListQuery<ProgramTableRow>({
    ordering: { direction: 'asc', getValue: program => program.title.toLowerCase() },
    queryKey: [...queryKey, scope],
    queryFn: ({ signal, pageParam }) => getProgramTableData(scope, { signal }, pageParam),
    errorMessage: 'Could not load programs',
  });
}
