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
  // 1. Lock the session when requested before creating a child record.
  const [session] = await trx<{ id: string }[]>`
    SELECT id
    FROM program_sessions
    WHERE id = ${sessionId}
    ${lockSession ? trx`FOR UPDATE` : trx``}
  `;
  if (!session) throw new NotFoundError('Session not found');
  if (!youthIds.length) return;

  // 2. Use the same roster rule as the database link constraints.
  const eligible = await trx<{ youthId: string }[]>`
    SELECT youth_id
    FROM UNNEST(${trx.array(youthIds)}::uuid[]) AS requested(youth_id)
    WHERE session_has_roster_youth(${sessionId}, youth_id)
  `;
  if (eligible.length !== youthIds.length) {
    throw new ConflictError(conflictMessage);
  }
}
