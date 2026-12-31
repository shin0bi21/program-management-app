import type { Session } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionTableQuery } from '../../../../../../../../backend/src/features/programming/sessions/table/contracts/sessionTable.schemas';
import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import { applySessionFilters } from '../../../api/sessions.api';

/**
 * Loads one filtered, sorted page of sessions.
 * @param query - Applied filters, sort, direction, and optional continuation cursor.
 * @param opts - Request cancellation options.
 * @example getSessionTableData({ ...filters, sort: 'date', direction: 'desc' }, { signal })
 */
export function getSessionTableData(
  query: SessionTableQuery,
  opts?: RequestOptions,
): Promise<CursorPage<Session>> {
  const params = new URLSearchParams({ sort: query.sort, direction: query.direction });
  if (query.cursor) params.set('cursor', query.cursor);
  applySessionFilters(params, query);

  return apiClient.get<CursorPage<Session>>(`/sessions?${params}`, opts);
}
