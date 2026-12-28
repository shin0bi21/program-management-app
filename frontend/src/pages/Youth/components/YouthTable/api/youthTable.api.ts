import { apiClient, type RequestOptions } from '../../../../../http/client';
import type { CursorRequest } from '../../../../../query/types';
import type { CursorPage } from '../../../../../../../backend/src/common/contracts/validation/queryParams';
import type { YouthFilters, YouthProfile } from '../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import type { YouthSortKey } from '../../../../../../../backend/src/features/youth/table/contracts/youthTable.schemas';

/**
 * Loads one filtered Youth profile page in the requested table order.
 * @param filters - Applied search and selected program, cycle, and school IDs.
 * @param opts - Request cancellation options.
 * @param pagination - Required sort, direction, and optional continuation cursor.
 * @example getYouthTableData(filters, { signal }, { key: 'firstName', direction: 'asc' }) // first page
 */
export function getYouthTableData(
  filters: YouthFilters,
  opts: RequestOptions | undefined,
  pagination: CursorRequest<YouthSortKey>,
): Promise<CursorPage<YouthProfile>> {
  const params = new URLSearchParams();
  if (filters.search.trim()) params.set('search', filters.search.trim());
  if (filters.programIds.length) params.set('programIds', filters.programIds.join(','));
  if (filters.cycleIds.length) params.set('cycleIds', filters.cycleIds.join(','));
  if (filters.schoolIds.length) params.set('schoolIds', filters.schoolIds.join(','));

  params.set('sort', pagination.key);
  params.set('direction', pagination.direction);
  if (pagination.cursor) params.set('cursor', pagination.cursor);

  return apiClient.get<CursorPage<YouthProfile>>(`/youth?${params}`, opts);
}
