import type { DateRange } from '../../../../../../common/utils/dateRange';
import { apiClient, type RequestOptions } from '../../../../../../http/client';
import { applyHoursFilters } from '../../../api/hours.api';
import type { Hours, HoursFilters } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';

/**
 * Loads complete hours entries within an inclusive calendar range and applied filters.
 * @param filters - Applied page controls shared with the table.
 * @param range - Inclusive YYYY-MM-DD viewport bounds; the backend intersects selected cycles.
 * @param opts - Request cancellation options supplied by the calendar buffer.
 * @example getHoursCalendarData(filters, { start: '2026-08-10', end: '2026-08-12' }, { signal })
 */
export function getHoursCalendarData(
  filters: HoursFilters,
  range: DateRange,
  opts?: RequestOptions,
): Promise<Hours[]> {
  const params = new URLSearchParams({ ...range });
  applyHoursFilters(params, filters);

  return apiClient.get<Hours[]>(`/hours/calendar?${params}`, opts);
}
