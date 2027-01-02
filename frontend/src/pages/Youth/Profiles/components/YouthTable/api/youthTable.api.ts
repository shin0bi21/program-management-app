import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import type { YouthProfile } from '../../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import type { YouthTableQuery } from '../../../../../../../../backend/src/features/youth/table/contracts/youthTable.schemas';

/**
 * Loads one filtered Youth profile page in the requested table order.
 * @param query - Applied filters, sort, direction, and optional continuation cursor.
 * @param opts - Request cancellation options.
 * @example getYouthTableData({ ...filters, sort: 'firstName', direction: 'asc' }, { signal }) // first page
 */
export function getYouthTableData(
  query: YouthTableQuery,
  opts?: RequestOptions,
): Promise<CursorPage<YouthProfile>> {
  const params = new URLSearchParams({ sort: query.sort, direction: query.direction });
  if (query.cursor) params.set('cursor', query.cursor);
  if (query.search.trim()) params.set('search', query.search.trim());
  if (query.programIds.length) params.set('programIds', query.programIds.join(','));
  if (query.cycleIds.length) params.set('cycleIds', query.cycleIds.join(','));
  if (query.schoolIds.length) params.set('schoolIds', query.schoolIds.join(','));

  return apiClient.get<CursorPage<YouthProfile>>(`/youth?${params}`, opts);
}
