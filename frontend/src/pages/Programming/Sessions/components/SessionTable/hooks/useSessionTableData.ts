import { getSessions } from '../../../sessions.api';
import type { Session } from '../../../../../../common/features/programming/sessions/types';
import type { SessionListFilters, SessionSortKey } from '../../../types';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import type { ListSort } from '../../../../../../common/components/Table/Table.types';

type SessionTableData = ReturnType<typeof useInfiniteListQuery<Session>>;

/**
 * Loads complete paginated session rows.
 * @param queryKey - List-only session query prefix.
 * @param filters - Applied page filters.
 * @param sorting - Server-compatible table order.
 * @param enabled - Whether the query is allowed to run.
 * @example useSessionTableData(['sessions', 'table'], filters, sorting)
 */
export function useSessionTableData(
  queryKey: readonly unknown[],
  {
    dateRange,
    programIds = [],
    cycleIds,
    sessionTypes = [],
    statuses = [],
    search,
  }: SessionListFilters,
  sorting: ListSort<SessionSortKey>,
  enabled = true,
): SessionTableData {
  const filters = {
    dateRange,
    programIds,
    cycleIds,
    sessionTypes,
    statuses,
    search,
  };

  return useInfiniteListQuery<Session>({
    ordering: { direction: sorting.direction, getValue: session => getSessionSortValue(session, sorting.key) },
    queryKey: [...queryKey, filters, sorting],
    queryFn: ({ signal, pageParam }) => getSessions(filters, { signal }, {
      ...sorting, cursor: pageParam ?? undefined,
    }),
    errorMessage: 'Could not load sessions',
    enabled,
  });
}

function getSessionSortValue(session: Session, key: SessionSortKey): string {
  switch (key) {
    case 'program':
      return session.program.toLowerCase();
    case 'cycle':
      return session.cycle.toLowerCase();
    case 'title':
      return session.title.toLowerCase();
    case 'date':
      return session.date;
    case 'time':
      return session.startTime;
    case 'type':
      return session.sessionType.toLowerCase();
    case 'status':
      return session.state;
  }
}
