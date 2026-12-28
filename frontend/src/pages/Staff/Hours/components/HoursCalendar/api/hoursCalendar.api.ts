import { intersectDateRanges, type DateRange } from '../../../../../../common/utils/dateRange';
import { apiClient, type RequestOptions } from '../../../../../../http/client';
import { applyHoursFilters } from '../../../api/hours.api';
import type { Hours, HoursFilters } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';

/**
 * Loads Hours entries within the visible and applied date ranges.
 * @param input - Selected filters and the date bounds derived from cycles.
 * @param range - Inclusive calendar buffer dates; requests are clipped to the applied range.
 * @param opts - Request cancellation options.
 * @example getHoursCalendarData({ filters, dateRange }, range, { signal })
 */
export function getHoursCalendarData(
  { filters, dateRange }: { filters: HoursFilters; dateRange: DateRange },
  range: DateRange,
  opts?: RequestOptions,
): Promise<Hours[]> {
  const requestedRange = intersectDateRanges(range, dateRange);
  if (!requestedRange) return Promise.resolve([]);

  const params = new URLSearchParams({ ...requestedRange });
  applyHoursFilters(params, filters);
  return apiClient.get<Hours[]>(`/hours/calendar?${params}`, opts);
}
