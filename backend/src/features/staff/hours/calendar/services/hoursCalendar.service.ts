import { sql } from '../../../../../common/db/client.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';
import type { Hours } from '../../common/contracts/hours.schemas.ts';
import { buildHoursFilters, getHoursRows } from '../../common/services/hours.service.ts';
import type { HoursCalendarQuery } from '../contracts/hoursCalendar.schemas.ts';

/**
 * Lists hours logged in the requested calendar range that match the filters.
 * @param user - User whose staff scope limits the results.
 * @param query - Validated date range and hours filters.
 * @example getHoursCalendarData(user, query) // matching entries
 */
export function getHoursCalendarData(user: SessionUser, query: HoursCalendarQuery) {
  return sql<Hours[]>`
    ${getHoursRows(user, sql`
      entry.date BETWEEN ${query.start}::date AND ${query.end}::date
      AND ${buildHoursFilters(query)}
    `)}
    ORDER BY entry.date, staff.first_name, staff.last_name, entry.created_at, entry.id
  `;
}
