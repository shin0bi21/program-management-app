import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorRequest } from '../../../../../../query/types';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import { applyHoursFilters } from '../../../api/hours.api';
import type { Hours, HoursFilters } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import type { HoursSortKey } from '../../../../../../../../backend/src/features/staff/hours/table/contracts/hoursTable.schemas';

/**
 * Loads one filtered, sorted Hours page.
 * @param filters - Selected table filters, including optional cycles.
 * @param opts - Request cancellation options.
 * @param pagination - Server sort field, direction, and optional continuation cursor.
 * @example getHoursTableData(filters, { signal }, pagination)
 */
export function getHoursTableData(
  filters: HoursFilters,
  opts: RequestOptions | undefined,
  pagination: CursorRequest<HoursSortKey>,
): Promise<CursorPage<Hours>> {
  const params = new URLSearchParams({
    sort: pagination.key, direction: pagination.direction,
  });
  if (pagination.cursor) params.set('cursor', pagination.cursor);
  applyHoursFilters(params, filters);
  return apiClient.get<CursorPage<Hours>>(`/hours/table?${params}`, opts);
}
