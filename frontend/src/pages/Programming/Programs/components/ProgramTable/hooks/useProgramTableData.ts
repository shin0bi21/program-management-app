import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import type { Program, ProgramFilters } from '../../../types';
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
  return useInfiniteListQuery<Program>({
    ordering: { getValue: program => program.title.toLowerCase(), direction: 'asc' },
    queryKey: [...queryKey, filters],
    queryFn: ({ signal, pageParam }) => getProgramTableData(
      filters,
      { signal },
      { key: 'title', direction: 'asc', cursor: pageParam ?? undefined },
    ),
    errorMessage: 'Could not load programs',
  });
}
