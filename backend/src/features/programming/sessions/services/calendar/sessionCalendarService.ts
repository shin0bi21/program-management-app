import { sql } from '../../../../../common/db/client.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { SessionCalendarQuery } from '../../../../../contracts/programming/sessions/session.schemas.ts';
import { buildSessionFilters, getSessionRows, type SessionRow } from '../sessionRowQuery.ts';

/**
 * Lists the accessible sessions in one calendar range, earliest first.
 * @param user - User whose program access scopes the rows; callers enforce route permissions.
 * @param filterValues - Validated calendar range and page filters.
 * @example getSessionCalendarData(user, { ...filters, start: '2026-09-01', end: '2026-09-30' }) // September sessions
 */
export function getSessionCalendarData(user: AccessTokenPayload, filterValues: SessionCalendarQuery) {
  return sql<SessionRow[]>`
    SELECT "row".*
    FROM (${buildSessionFilters(getSessionRows(user), filterValues)}) "row"
    ORDER BY "row".date, "row".id
  `;
}
