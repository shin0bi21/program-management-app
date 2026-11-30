import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorPage, CursorRequest } from '../../../../../../query/types';
import { applyHoursFilters, type HoursQueryInput } from '../../../api/hours.api';
import type { Hours } from '../../../types';

/**
 * Loads one filtered, sorted Hours page.
 * @param input - Selected filters and the date bounds derived from cycles.
 * @param opts - Request cancellation options.
 * @param pagination - Server sort field, direction, and optional continuation cursor.
 * @example getHoursTableData({ filters, dateRange }, { signal }, pagination)
 */
export function getHoursTableData(
  { filters, dateRange }: HoursQueryInput,
  opts: RequestOptions | undefined,
  pagination: CursorRequest,
): Promise<CursorPage<Hours>> {
  const params = new URLSearchParams({
    sort: pagination.key, direction: pagination.direction,
  });
  if (pagination.cursor) params.set('cursor', pagination.cursor);
  applyHoursFilters(params, filters);
  if (dateRange) {
    params.set('start', dateRange.start);
    params.set('end', dateRange.end);
  }
  return apiClient.get<CursorPage<Hours>>(`/hours/table?${params}`, opts);
}
