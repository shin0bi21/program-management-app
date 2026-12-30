import type { Session, SessionFilters } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { DateRange } from '../../../../../../common/utils/dateRange';
import { apiClient, type RequestOptions } from '../../../../../../http/client';
import { applySessionFilters } from '../../../api/sessions.api';

/**
 * Loads complete sessions within an inclusive calendar range and applied filters.
 * @param filters - Applied page controls shared with the table.
 * @param range - Inclusive YYYY-MM-DD viewport bounds; the backend intersects selected cycles.
 * @param opts - Request cancellation options supplied by the calendar buffer.
 * @example getSessionCalendarData(filters, { start: '2026-08-10', end: '2026-08-12' }, { signal })
 */
export function getSessionCalendarData(
  filters: SessionFilters,
  range: DateRange,
  opts?: RequestOptions,
): Promise<Session[]> {
  const params = new URLSearchParams({ ...range });
  applySessionFilters(params, filters);

  return apiClient.get<Session[]>(`/sessions/calendar?${params}`, opts);
}
