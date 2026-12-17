import type { PendingQuery } from 'postgres';
import type { SessionType } from '../../../../contracts/common/validation/programming.ts';
import { sql } from '../../../../common/db/client.ts';
import { programAccessScope } from '../../../../common/policies/program.policies.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import type { SessionTableQuery } from '../../../../contracts/programming/sessions/session.schemas.ts';
import { normalizeSearch } from '../../../../common/utils/normalizeSearch.ts';

/** Session details shared by table, calendar, and mutation responses. */
export interface SessionRow {
  id: string;
  cycleId: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  sessionType: SessionType;
  cancelledAt: Date | null;
  description: string | null;

  cycle: string;

  programId: string;
  program: string;
  enrollmentRequired: boolean;

  state: 'upcoming' | 'completed' | 'cancelled';
  movable: boolean;
}

/**
 * Builds rows for table and calendar items.
 * @param user - User requesting the rows.
 * @param query - Database client; pass trx inside a transaction.
 * @example getSessionRows(user, trx)
 */
export function getSessionRows(
  user: AccessTokenPayload,
  query = sql,
) {
  return query<SessionRow[]>`
    SELECT
      session.id,
      session.cycle_id,
      session.title,
      session.date,
      to_char(session.start_time, 'HH24:MI') AS start_time,
      to_char(session.end_time, 'HH24:MI') AS end_time,
      session.session_type,
      session.cancelled_at,
      session.description,

      cycle.title AS cycle,

      program.id AS program_id,
      program.title AS program,
      program.enrollment_required,

      CASE
        WHEN session.cancelled_at IS NOT NULL THEN 'cancelled'
        WHEN session.date < CURRENT_DATE THEN 'completed'
        ELSE 'upcoming'
      END AS state,
      session.cancelled_at IS NULL
        AND session.date > CURRENT_DATE AS movable
    FROM program_sessions session
    INNER JOIN program_cycles cycle ON cycle.id = session.cycle_id
    INNER JOIN programs program ON program.id = session.program_id
    WHERE ${programAccessScope(user, query`session.program_id`)}
  `;
}

interface SessionRowFilters extends Partial<Pick<SessionTableQuery,
  'start' | 'end' | 'programIds' | 'cycleIds' | 'sessionTypes' | 'statuses' | 'search'
>> {
  ids?: readonly string[];
}

/**
 * Builds filters for table and calendar items.
 * @param rowsQuery - Unexecuted, access-scoped session rows.
 * @param filterValues - Validated session filters; date bounds must be supplied together.
 * @param query - Defaults to the shared client; pass trx to join an existing transaction.
 * @returns A composable filtered query without ordering or pagination.
 * @example buildSessionFilters(getSessionRows(user), { ids: [sessionId] }) // only that accessible session
 */
export function buildSessionFilters(
  rowsQuery: PendingQuery<SessionRow[]>,
  filterValues: SessionRowFilters,
  query = sql,
) {
  // 1. Collect restrictions without changing the source rows or access scope.
  const filters = [];
  if (filterValues.ids !== undefined) {
    filters.push(query`session.id = ANY(${query.array([...filterValues.ids])}::uuid[])`);
  }
  if (filterValues.start && filterValues.end) {
    filters.push(query`
      session.date BETWEEN ${filterValues.start}::date AND ${filterValues.end}::date
    `);
  }
  if (filterValues.programIds?.length) {
    filters.push(query`session.program_id = ANY(${query.array(filterValues.programIds)}::uuid[])`);
  }
  if (filterValues.cycleIds?.length) {
    filters.push(query`session.cycle_id = ANY(${query.array(filterValues.cycleIds)}::uuid[])`);
  }
  if (filterValues.sessionTypes?.length) {
    filters.push(query`session.session_type = ANY(${query.array(filterValues.sessionTypes)}::session_type[])`);
  }
  if (filterValues.statuses?.length === 1) {
    if (filterValues.statuses[0] === 'completed') {
      filters.push(query`session.date < CURRENT_DATE`);
    } else {
      filters.push(query`session.date >= CURRENT_DATE`);
    }
  }
  if (filterValues.search) {
    const search = normalizeSearch(filterValues.search);
    filters.push(query`(
      COALESCE(session.title, '') ILIKE ${search} ESCAPE '\\'
      OR COALESCE(session.description, '') ILIKE ${search} ESCAPE '\\'
      OR session.cycle ILIKE ${search} ESCAPE '\\'
      OR session.program ILIKE ${search} ESCAPE '\\'
      OR session.session_type::text ILIKE ${search} ESCAPE '\\'
    )`);
  }

  // 2. Combine selected filters and return the composable query.
  let appliedFilters = query`TRUE`;
  for (const filter of filters) {
    appliedFilters = query`
      ${appliedFilters}
      AND ${filter}
    `;
  }

  return query<SessionRow[]>`
    SELECT session.*
    FROM (${rowsQuery}) session
    WHERE ${appliedFilters}
  `;
}
