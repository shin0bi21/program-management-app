import { sql } from '../../../../../common/db/client.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';
import { getProgramCycleRows } from '../../common/services/programCycles.service.ts';
import type { ProgramOverview } from '../contracts/programDashboard.schemas.ts';

/**
 * Loads a program's current cycle with its enrollment count and average attendance.
 * When active cycles overlap, the one that started last is current.
 * @param user - User whose program access and attendance permission limit the result.
 * @param programId - Program to summarize.
 * @example getProgramOverview(user, programId) // { currentCycle: { cycle: 'Fall', enrolledCount: 12, averageAttendance: 75, ... } }
 */
export async function getProgramOverview(user: SessionUser, programId: string): Promise<ProgramOverview> {
  // 1. Average the marks from finished sessions, only for users who can read attendance.
  const averageAttendance = user.permissions.includes('read:attendance') ? sql`
    (
      SELECT ROUND(
        100.0 * COUNT(*) FILTER (WHERE attendance.status IN ('present', 'late')) / NULLIF(COUNT(*), 0),
        1
      )::float8
      FROM attendance_records attendance
      INNER JOIN program_sessions session ON session.id = attendance.session_id
      WHERE session.program_id = assignment.program_id
        AND session.date BETWEEN assignment.starts_on AND assignment.ends_on
        AND session.date < CURRENT_DATE
        AND session.cancelled_at IS NULL
    )
  ` : sql`NULL::float8`;

  // 2. Read the current cycle.
  const [currentCycle] = await sql<NonNullable<ProgramOverview['currentCycle']>[]>`
    SELECT
      assignment.*,

      ${averageAttendance} AS average_attendance
    FROM (${getProgramCycleRows(sql`
      ${programAccessScope(user, sql`pc.program_id`)}
      AND pc.program_id = ${programId}
      AND CURRENT_DATE BETWEEN cycle.starts_on AND cycle.ends_on
    `)}) assignment
    ORDER BY assignment.starts_on DESC, assignment.cycle_id
    LIMIT 1
  `;

  return { currentCycle: currentCycle ?? null };
}
