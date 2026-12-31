import type { TableSortState } from '../../../../../../common/features/Preferences/device/table/useTablePreferences';
import type { Session, SessionFilters } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionSortKey } from '../../../../../../../../backend/src/features/programming/sessions/table/contracts/sessionTable.schemas';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import { getSessionTableData } from '../api/sessionTable.api';

/**
 * Loads complete paginated session rows.
 * @param sessionQueryKey - Page namespace for session queries.
 * @param filters - Applied page filters.
 * @param sorting - Selected TanStack sorting state.
 * @example useSessionTableData(['sessions'], filters, sorting)
 */
export default function useSessionTableData(
  sessionQueryKey: readonly unknown[],
  filters: SessionFilters,
  sorting: TableSortState<SessionSortKey>,
  enabled = true,
) {
  const [{ id: sort, desc }] = sorting;
  const direction = desc ? 'desc' : 'asc';

  return useInfiniteListQuery<Session>({
    enabled,
    ordering: { direction, getValue: session => getSessionSortValue(session, sort) },
    queryKey: [...sessionQueryKey, 'table', filters, sorting],
    queryFn: ({ signal, pageParam }) => getSessionTableData(
      { ...filters, sort, direction, cursor: pageParam ?? undefined },
      { signal },
    ),
    errorMessage: 'Could not load sessions',
  });
}

/**
 * Supplies the server-compatible sort key value for a session row.
 * @param session - Complete saved session record.
 * @param key - Active table sort column.
 * @example getSessionSortValue(session, 'date') // session.date
 */
function getSessionSortValue(session: Session, key: SessionSortKey) {
  switch (key) {
    case 'program':
      return session.program.toLowerCase();
    case 'cycle':
      return session.cycle?.toLowerCase() ?? null;
    case 'title':
      return session.title.toLowerCase();
    case 'date':
      return session.date;
    case 'startTime':
      return session.startTime;
    case 'endTime':
      return session.endTime;
    case 'type':
      return session.sessionType.toLowerCase();
    case 'status':
      return session.status;
  }
}
