import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import type { ProgramFilters } from '../../../types';
import type { ProgramTableRow } from '../../../../../../../../backend/src/contracts/programming/programs/program.schemas';
import { getProgramTableData } from '../api/programTable.api';

/**
 * Loads complete program table rows for the supplied scope.
 * @param queryKey - Program list-only key prefix.
 * @param filters - Assigned-program scope applied by the page.
 * @example useProgramTableData(['programs', 'table'], filters).rows
 */
export default function useProgramTableData(
  queryKey: readonly unknown[],
  filters: ProgramFilters,
) {
  return useInfiniteListQuery<ProgramTableRow>({
    ordering: { getValue: program => program.title.toLowerCase(), direction: 'asc' },
    queryKey: [...queryKey, filters],
    queryFn: ({ signal, pageParam }) => getProgramTableData(
      filters,
      { signal },
      { key: 'title', direction: 'asc', cursor: pageParam },
    ),
    errorMessage: 'Could not load programs',
  });
}
