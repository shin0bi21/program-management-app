import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import type { Lead } from '../../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { LeadTableQuery } from '../../../../../../../../backend/src/features/outreach/leads/table/contracts/leadTable.schemas';

/**
 * Loads one filtered lead page in the requested table order.
 * @param query - Applied filters, sort, direction, and optional continuation cursor.
 * @param opts - Request cancellation options.
 * @example getLeadTableData({ ...filters, sort: 'created', direction: 'desc' }, { signal })
 */
export function getLeadTableData(
  query: LeadTableQuery,
  opts?: RequestOptions,
): Promise<CursorPage<Lead>> {
  const params = new URLSearchParams({ sort: query.sort, direction: query.direction });
  if (query.cursor) params.set('cursor', query.cursor);
  if (query.search.trim()) params.set('search', query.search.trim());
  if (query.statuses.length) params.set('statuses', query.statuses.join(','));
  if (query.programIds.length) params.set('programIds', query.programIds.join(','));
  if (query.submitterRoles.length) params.set('submitterRoles', query.submitterRoles.join(','));

  return apiClient.get<CursorPage<Lead>>(`/leads?${params}`, opts);
}
