import { sql } from '../../../../../common/db/client.ts';
import type { SessionRow } from '../../../../programming/sessions/services/sessionRowQuery.ts';
import type { HoursSessionQuery } from '../../../../../contracts/staff/hours/hours.schemas.ts';
import { assertStaffActive } from '../../../staffChecks.ts';

/**
 * Lists assigned sessions available for logging hours.
 * @param query - Staff member and work date.
 * @example getHoursSessions(query) // matching session options
 */
export async function getHoursSessions(query: HoursSessionQuery) {
  // 1. Require an active staff member.
  await assertStaffActive(query.staffId);

  // 2. Load assigned sessions for the work date.
  return sql<Pick<SessionRow, 'id' | 'title' | 'date'>[]>`
    SELECT
      session.id,
      session.title,
      session.date
    FROM program_sessions session
    INNER JOIN programs program ON program.id = session.program_id
    INNER JOIN users target_staff ON target_staff.id = ${query.staffId}
    WHERE session.cancelled_at IS NULL
      AND session.date = ${query.date}::date
      AND EXISTS (
        SELECT 1
        FROM user_program_assignments assignment
        WHERE assignment.program_id = program.id
          AND assignment.user_id = target_staff.id
      )
    ORDER BY session.start_time, session.id
  `;
}
