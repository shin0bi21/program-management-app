import type { Session } from '../../../../../../../../backend/src/contracts/programming/sessions/session.schemas';
import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorRequest } from '../../../../../../query/types';
import type { CursorPage } from '../../../../../../../../backend/src/contracts/common/validation/queryParams';
import { applySessionFilters, type SessionQueryInput } from '../../../api/sessions.api';
import type { SessionSortKey } from '../../../types';

/**
 * Loads one filtered, sorted page of sessions.
 * @param input - Applied page filters and date bounds derived from cycles.
 * @param opts - Request cancellation options.
 * @param pagination - Server sort field, direction, and optional continuation cursor.
 * @example getSessionTableData({ filters, dateRange }, { signal }, pagination)
 */
export function getSessionTableData(
  { filters, dateRange }: SessionQueryInput,
  opts: RequestOptions | undefined,
  pagination: CursorRequest<SessionSortKey>,
): Promise<CursorPage<Session>> {
  const params = new URLSearchParams({
    start: dateRange.start,
    end: dateRange.end,
  });
  applySessionFilters(params, filters);
  params.set('sort', pagination.key);
  params.set('direction', pagination.direction);
  if (pagination.cursor) params.set('cursor', pagination.cursor);

  return apiClient.get<CursorPage<Session>>(`/sessions?${params}`, opts);
}
