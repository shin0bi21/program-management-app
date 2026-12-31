import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import { applyHoursFilters } from '../../../api/hours.api';
import type { Hours } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import type { HoursTableQuery } from '../../../../../../../../backend/src/features/staff/hours/table/contracts/hoursTable.schemas';

/**
 * Loads one filtered, sorted Hours page.
 * @param query - Applied filters, sort, direction, and optional continuation cursor.
 * @param opts - Request cancellation options.
 * @example getHoursTableData({ ...filters, sort: 'date', direction: 'desc' }, { signal })
 */
export function getHoursTableData(
  query: HoursTableQuery,
  opts?: RequestOptions,
): Promise<CursorPage<Hours>> {
  const params = new URLSearchParams({ sort: query.sort, direction: query.direction });
  if (query.cursor) params.set('cursor', query.cursor);
  applyHoursFilters(params, query);

  return apiClient.get<CursorPage<Hours>>(`/hours?${params}`, opts);
}
