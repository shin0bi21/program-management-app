import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorRequest } from '../../../../../../query/types';
import type { CursorPage } from '../../../../../../../../backend/src/contracts/common/validation/queryParams';
import type { User, UserFilters, UserSortKey } from '../../../types';

/**
 * Loads one filtered account page in the requested table order.
 * @param filters - Applied account search, role, and status selections.
 * @param opts - Request cancellation options.
 * @param pagination - Required sort, direction, and optional continuation cursor.
 * @example getUserTableData({}, { signal }, { key: 'name', direction: 'asc' }) // { rows, nextCursor }
 */
export function getUserTableData(
  filters: Partial<UserFilters>,
  opts: RequestOptions | undefined,
  pagination: CursorRequest<UserSortKey>,
): Promise<CursorPage<User>> {
  const params = new URLSearchParams();
  if (filters.search?.trim()) params.set('search', filters.search.trim());
  if (filters.roles?.length) params.set('roles', filters.roles.join(','));
  if (filters.statuses?.length) params.set('statuses', filters.statuses.join(','));

  params.set('sort', pagination.key);
  params.set('direction', pagination.direction);
  if (pagination.cursor) params.set('cursor', pagination.cursor);

  const path = `/accounts?${params.toString()}`;
  return apiClient.get<CursorPage<User>>(path, opts);
}
