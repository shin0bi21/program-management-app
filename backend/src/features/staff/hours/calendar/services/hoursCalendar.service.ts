import { sql } from '../../../../../common/db/client.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { Hours } from '../../common/contracts/hours.schemas.ts';
import { buildHoursFilters, getHoursRows } from '../../common/services/hours.service.ts';
import type { HoursCalendarQuery } from '../contracts/hoursCalendar.schemas.ts';

/**
 * Lists hours matching the calendar filters.
 * @param user - User whose staff scope limits the results.
 * @param query - Validated calendar filters.
 * @example getHoursCalendarData(user, query) // matching entries
 */
export async function getHoursCalendarData(user: AccessTokenPayload, query: HoursCalendarQuery) {
  // 1. Load hours matching the calendar filters.
  return sql<Hours[]>`
    ${getHoursRows(user, sql`
      ${query.start && query.end
        ? sql`entry.date BETWEEN ${query.start}::date AND ${query.end}::date`
        : sql`TRUE`}
      AND ${buildHoursFilters(query)}
    `)}
    ORDER BY entry.date, staff.first_name, staff.last_name, entry.created_at, entry.id
  `;
}
