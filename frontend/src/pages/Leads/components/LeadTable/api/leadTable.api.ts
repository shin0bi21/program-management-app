import { apiClient, type RequestOptions } from '../../../../../http/client';
import type { CursorRequest } from '../../../../../query/types';
import type { CursorPage } from '../../../../../../../backend/src/common/contracts/validation/queryParams';
import type { Lead, LeadFilters, LeadSortKey } from '../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';

/**
 * Loads one filtered lead page in the requested table order.
 * @param filters - Applied lead search and filter selections.
 * @param opts - Request cancellation options.
 * @param pagination - Required sort, direction, and optional continuation cursor.
 * @example getLeadTableData({}, { signal }, { key: 'created', direction: 'desc' })
 */
export function getLeadTableData(
  filters: Partial<LeadFilters>,
  opts: RequestOptions | undefined,
  pagination: CursorRequest<LeadSortKey>,
): Promise<CursorPage<Lead>> {
  const params = new URLSearchParams();
  if (filters.search?.trim()) params.set('search', filters.search.trim());
  if (filters.statuses?.length) params.set('statuses', filters.statuses.join(','));
  if (filters.programIds?.length) params.set('programIds', filters.programIds.join(','));
  if (filters.origins?.length) params.set('origins', filters.origins.join(','));
  if (filters.submitterRoles?.length) params.set('submitterRoles', filters.submitterRoles.join(','));

  params.set('sort', pagination.key);
  params.set('direction', pagination.direction);
  if (pagination.cursor) params.set('cursor', pagination.cursor);

  const path = `/leads?${params.toString()}`;
  return apiClient.get<CursorPage<Lead>>(path, opts);
}
