import { sql } from '../../../../../common/db/client.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';
import type { ProgramCycleKey } from '../../common/contracts/programCycle.schemas.ts';
import type { ProgramAttendanceYouth } from '../contracts/programAttendance.schemas.ts';

/**
 * Lists every youth marked in a program cycle, with the finished sessions they attended by type.
 * Today's and cancelled sessions are not counted.
 * @param user - User whose program access limits the result.
 * @param programCycle - Program and the cycle whose dates the report covers.
 * @example getProgramAttendance(user, { programId, cycleId }) // [{ youthId, sessionCounts: { Regular: 4, ... }, ... }]
 */
export function getProgramAttendance(user: SessionUser, { programId, cycleId }: ProgramCycleKey) {
  return sql<ProgramAttendanceYouth[]>`
    SELECT
      youth.id AS youth_id,
      youth.first_name,
      youth.last_name,

      JSON_BUILD_OBJECT(
        'Regular', COUNT(*) FILTER (WHERE mark.attended AND session.session_type = 'Regular'),
        'Guest Speaker', COUNT(*) FILTER (WHERE mark.attended AND session.session_type = 'Guest Speaker'),
        'Field Trip', COUNT(*) FILTER (WHERE mark.attended AND session.session_type = 'Field Trip')
      ) AS session_counts
    FROM attendance_records attendance
    INNER JOIN program_sessions session ON session.id = attendance.session_id
    INNER JOIN program_cycles cycle ON session.date BETWEEN cycle.starts_on AND cycle.ends_on
    INNER JOIN users youth ON youth.id = attendance.youth_id
    CROSS JOIN LATERAL (
      SELECT attendance.status IN ('present', 'late')
        AND session.date < CURRENT_DATE
        AND session.cancelled_at IS NULL AS attended
    ) mark
    WHERE ${programAccessScope(user, sql`session.program_id`)}
      AND session.program_id = ${programId}
      AND cycle.id = ${cycleId}
    GROUP BY youth.id
    ORDER BY youth.first_name, youth.last_name, youth.id
  `;
}
