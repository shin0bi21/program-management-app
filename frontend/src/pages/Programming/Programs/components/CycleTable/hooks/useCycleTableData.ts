import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import type { CycleReference } from '../../../../../../common/features/referenceData/api/referenceData.api';
import { getCycleTableData } from '../api/cycleTable.api';
import { CYCLE_TABLE_QUERY_KEY } from '../queryKeys';

/**
 * Loads complete cycle table rows while the management session is active.
 * @example useCycleTableData().rows
 */
export default function useCycleTableData() {
  return useInfiniteListQuery<CycleReference>({
    ordering: { getValue: cycle => cycle.startsOn, direction: 'desc' },
    queryKey: [...CYCLE_TABLE_QUERY_KEY, { key: 'startsOn', direction: 'desc' }],
    queryFn: ({ signal, pageParam }) => getCycleTableData(
      { signal },
      { key: 'startsOn', direction: 'desc', cursor: pageParam ?? undefined },
    ),
    errorMessage: 'Could not load cycles',
  });
}
