import type { ListSort } from '../../../../../../common/components/Table/Table.types';
import type { Session } from '../../../../../../common/features/programming/sessions/types';
import type { DateRange } from '../../../../../../common/utils/dateRange';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import type { SessionFilters, SessionSortKey } from '../../../types';
import { getSessionsTableData } from '../api/sessionTable.api';

type SessionTableData = ReturnType<typeof useInfiniteListQuery<Session>>;

/**
 * Loads complete paginated session rows.
 * @param queryKey - List-only session query prefix.
 * @param filters - Applied page filters.
 * @param dateRange - Date bounds derived from cycles.
 * @param sorting - Server-compatible table order.
 * @example useSessionTableData(['sessions', 'table'], filters, dateRange, sorting)
 */
export default function useSessionTableData(
  queryKey: readonly unknown[],
  filters: SessionFilters,
  dateRange: DateRange | undefined,
  sorting: ListSort<SessionSortKey>,
): SessionTableData {
  return useInfiniteListQuery<Session>({
    ordering: { direction: sorting.direction, getValue: session => getSessionSortValue(session, sorting.key) },
    queryKey: [...queryKey, filters, dateRange, sorting],
    queryFn: ({ signal, pageParam }) => getSessionsTableData(
      { filters, dateRange },
      { signal },
      { ...sorting, cursor: pageParam ?? undefined },
    ),
    errorMessage: 'Could not load sessions.',
  });
}

/**
 * Supplies the server-compatible sort key value for a session row.
 * @param session - Complete saved session record.
 * @param key - Active table sort column.
 * @example getSessionSortValue(session, 'date') // session.date
 */
export function getSessionSortValue(session: Session, key: SessionSortKey): string {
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
