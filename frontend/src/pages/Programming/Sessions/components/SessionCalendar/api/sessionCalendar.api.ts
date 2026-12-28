import type { Session, SessionFilters } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { intersectDateRanges, type DateRange } from '../../../../../../common/utils/dateRange';
import { apiClient, type RequestOptions } from '../../../../../../http/client';
import { applySessionFilters } from '../../../api/sessions.api';

/**
 * Loads sessions within the visible calendar buffer clipped to the applied cycle date bounds.
 * @param input - Applied page filters and date bounds derived from cycles.
 * @param range - Inclusive calendar buffer dates; disjoint ranges skip the request.
 * @param opts - Request cancellation options.
 * @example getSessionsCalendarData({ filters, dateRange }, range, { signal })
 */
export function getSessionsCalendarData(
  { filters, dateRange }: { filters: SessionFilters; dateRange: DateRange },
  range: DateRange,
  opts?: RequestOptions,
): Promise<Session[]> {
  const requestedRange = intersectDateRanges(range, dateRange);
  if (!requestedRange) return Promise.resolve([]);

  const params = new URLSearchParams({ ...requestedRange });
  applySessionFilters(params, filters);
  return apiClient.get<Session[]>(`/sessions/calendar?${params}`, opts);
}
