import type { sql } from '../../../../../common/db/client.ts';
import { ConflictError, NotFoundError } from '../../../../../common/errors.ts';

/**
 * Requires the session to exist and rejects youth outside its enrollment window or open-session attendance.
 * @param trx - Transaction owning the note or attachment write.
 * @param sessionId - Session receiving the youth links.
 * @param youthIds - Distinct youth IDs to check; an empty list still checks that the session exists.
 * @param conflictMessage - 409 message when one or more youth are ineligible for the session.
 * @param options.lockSession - Hold the session row lock when creating a child record before its own row exists.
 * @example await assertSessionRosterYouth(trx, sessionId, [], 'Ineligible youth', { lockSession: true })
 */
export async function assertSessionRosterYouth(
  trx: typeof sql,
  sessionId: string,
  youthIds: string[],
  conflictMessage: string,
  { lockSession = false }: { lockSession?: boolean } = {},
): Promise<void> {
  // 1. Load the session's attendance mode, locking the session when requested.
  const [session] = await trx<{ enrollmentRequired: boolean }[]>`
    SELECT program.enrollment_required
    FROM program_sessions session
    INNER JOIN programs program ON program.id = session.program_id
    WHERE session.id = ${sessionId}
    ${lockSession ? trx`FOR UPDATE OF session` : trx``}
  `;
  if (!session) throw new NotFoundError('Session not found');
  if (!youthIds.length) return;

  // 2. Match open-session attendees or enrolled youth active on the session date.
  const eligible = !session.enrollmentRequired
    ? await trx<{ youthId: string }[]>`
        SELECT attendance.youth_id
        FROM attendance_records attendance
        WHERE attendance.session_id = ${sessionId}
          AND attendance.status = 'present'
          AND attendance.youth_id = ANY(${trx.array(youthIds)}::uuid[])
      `
    : await trx<{ youthId: string }[]>`
        SELECT enrollment.youth_id
        FROM program_sessions session
        INNER JOIN program_enrollments enrollment
          ON enrollment.program_id = session.program_id
          AND enrollment.cycle_id = session.cycle_id
        WHERE session.id = ${sessionId}
          AND enrollment.youth_id = ANY(${trx.array(youthIds)}::uuid[])
          AND enrollment.enrolled_on <= session.date
          AND (
            enrollment.withdrawn_on IS NULL
            OR enrollment.withdrawn_on > session.date
          )
      `;
  if (eligible.length !== youthIds.length) {
    throw new ConflictError(conflictMessage);
  }
}
