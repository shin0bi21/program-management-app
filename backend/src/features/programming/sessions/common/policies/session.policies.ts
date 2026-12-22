import { sql } from '../../../../../common/db/client.ts';
import { ForbiddenError, NotFoundError } from '../../../../../common/errors.ts';
import { assertProgramAccess, hasGlobalProgramAccess, programAccessScope } from '../../../../../common/policies/program.policies.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';

export type SessionPermission =
  | 'read:sessions'
  | 'write:sessions'
  | 'read:attendance'
  | 'write:attendance';

/**
 * Route guard: new sessions require access to their program; denied scope is 403 and a missing program is 404.
 * @example app.post('/', { preHandler: sessionProgramGuard, ... }, handler)
 */
export function sessionProgramGuard(request: { user: AccessTokenPayload; body: { programId: string } }) {
  return assertProgramAccess(request.user, request.body.programId);
}

/**
 * Authorizes a session through its program. A missing session has no discoverable parent:
 * global program readers get 404; scoped users get 403.
 * @example await assertSessionAccess(admin, missingSessionId) // 404
 */
export async function assertSessionAccess(user: AccessTokenPayload, sessionId: string) {
  const sessions = await sql`
    SELECT 1 FROM program_sessions session
    WHERE session.id = ${sessionId}
      AND ${programAccessScope(user, sql`session.program_id`)}
    LIMIT 1
  `;
  if (sessions.length) return;
  if (hasGlobalProgramAccess(user)) throw new NotFoundError('Session not found');
  throw new ForbiddenError('You do not have access to this session');
}

/**
 * Route guard for `/:sessionId` resources.
 * @example app.get('/:sessionId/notes', { preHandler: sessionGuard, ... }, handler)
 */
export function sessionGuard(request: { user: AccessTokenPayload; params: { sessionId: string } }) {
  return assertSessionAccess(request.user, request.params.sessionId);
}
