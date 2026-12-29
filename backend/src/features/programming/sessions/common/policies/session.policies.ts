import { sql } from '../../../../../common/db/client.ts';
import { ForbiddenError, NotFoundError } from '../../../../../common/errors.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';

export type SessionPermission =
  | 'read:sessions'
  | 'write:sessions'
  | 'read:attendance'
  | 'write:attendance';

// Route policies: check the record named in the URL, before the handler runs.

/**
 * Guards `/:sessionId` routes, which are reached through the session's program.
 * A missing session is 404 for administrators; for others it is 403, like a session they can't reach.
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
  if (sessions.length) return;
  if (user.role === 'admin') throw new NotFoundError('Session not found');

  throw new ForbiddenError('You do not have access to this session');
}
