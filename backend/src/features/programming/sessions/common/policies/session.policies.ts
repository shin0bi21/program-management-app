import { sql } from '../../../../../common/db/client.ts';
import { NotFoundError } from '../../../../../common/errors.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';

export type SessionPermission =
  | 'read:sessions'
  | 'write:sessions'
  | 'read:attendance'
  | 'write:attendance';

// Route policies: check the record named in the URL, before the handler runs.

/**
 * Guards `/:sessionId` routes, which are reached through the session's program; a session the user can't reach is 404.
 * @example app.get('/:sessionId/notes', { preHandler: sessionAccessRouteGuard, ... }, handler)
 */
export async function sessionAccessRouteGuard({ user, params }: { user: SessionUser; params: { sessionId: string } }) {
  const sessions = await sql`
    SELECT 1
    FROM program_sessions session
    WHERE session.id = ${params.sessionId}
      AND ${programAccessScope(user, sql`session.program_id`)}
    LIMIT 1
  `;
  if (!sessions.length) throw new NotFoundError('Session not found');
}
