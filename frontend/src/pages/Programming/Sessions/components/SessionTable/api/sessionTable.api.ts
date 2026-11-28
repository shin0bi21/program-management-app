import type { Session } from '../../../../../../common/features/programming/sessions/types';
import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorPage, CursorRequest } from '../../../../../../query/types';
import { applySessionFilters, type SessionQueryInput } from '../../../api/sessions.api';
import type { SessionSortKey } from '../../../types';

/**
 * Loads one filtered, sorted page of sessions.
 * @param input - Applied page filters and date bounds derived from cycles.
 * @param opts - Request cancellation options.
 * @param pagination - Server sort field, direction, and optional continuation cursor.
 * @example getSessionsTableData({ filters, dateRange }, { signal }, pagination)
 */
export function getSessionsTableData(
  { filters, dateRange }: SessionQueryInput,
  opts: RequestOptions | undefined,
  pagination: CursorRequest<SessionSortKey>,
): Promise<CursorPage<Session>> {
  const params = new URLSearchParams();
  if (dateRange) {
    params.set('start', dateRange.start);
    params.set('end', dateRange.end);
  }
  applySessionFilters(params, filters);
  params.set('sort', pagination.key);
  params.set('direction', pagination.direction);
  params.set('paginate', 'true');
  if (pagination.cursor) params.set('cursor', pagination.cursor);

  return apiClient.get<CursorPage<Session>>(`/sessions?${params}`, opts);
}
