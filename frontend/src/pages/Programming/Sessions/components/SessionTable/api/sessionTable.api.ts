import type { Session, SessionFilters } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionSortKey } from '../../../../../../../../backend/src/features/programming/sessions/table/contracts/sessionTable.schemas';
import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorRequest } from '../../../../../../query/types';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import { applySessionFilters } from '../../../api/sessions.api';

/**
 * Loads one filtered, sorted page of sessions.
 * @param filters - Applied page filters, including optional cycles.
 * @param opts - Request cancellation options.
 * @param pagination - Server sort field, direction, and optional continuation cursor.
 * @example getSessionTableData(filters, { signal }, pagination)
 */
export function getSessionTableData(
  filters: SessionFilters,
  opts: RequestOptions | undefined,
  pagination: CursorRequest<SessionSortKey>,
): Promise<CursorPage<Session>> {
  const params = new URLSearchParams();
  applySessionFilters(params, filters);
  params.set('sort', pagination.key);
  params.set('direction', pagination.direction);
  if (pagination.cursor) params.set('cursor', pagination.cursor);

  return apiClient.get<CursorPage<Session>>(`/sessions?${params}`, opts);
}
