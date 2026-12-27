import type { TableSortState } from '../../../../../../common/features/Preferences/device/hooks/useDevicePreferences/useDevicePreferences';
import type { Session, SessionFilters } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionSortKey } from '../../../../../../../../backend/src/features/programming/sessions/table/contracts/sessionTable.schemas';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import { getSessionTableData } from '../api/sessionTable.api';

/**
 * Loads complete paginated session rows.
 * @param queryKey - List-only session query prefix.
 * @param filters - Applied page filters.
 * @param sorting - Selected TanStack sorting state.
 * @example useSessionTableData(['sessions', 'table'], filters, sorting)
 */
export default function useSessionTableData(
  queryKey: readonly unknown[],
  filters: SessionFilters,
  sorting: TableSortState<SessionSortKey>,
  enabled = true,
) {
  const [{ id: key, desc }] = sorting;
  const direction = desc ? 'desc' : 'asc';

  return useInfiniteListQuery<Session>({
    enabled,
    ordering: { direction, getValue: session => getSessionSortValue(session, key) },
    queryKey: [...queryKey, filters, sorting],
    queryFn: ({ signal, pageParam }) => getSessionTableData(
      filters,
      { signal },
      { key, direction, cursor: pageParam },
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
