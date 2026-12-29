import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthSession } from '../../features/auth/contracts/auth.schemas.ts';
import { authenticateSession } from '../../features/auth/services/session.service.ts';
import { UnauthorizedError, ForbiddenError } from '../errors.ts';
import type { Permission, SessionUser } from '../types/auth.ts';
import { clearSessionCookie, SESSION_COOKIE, setSessionCookie } from './sessionCookie.ts';

declare module 'fastify' {
  interface FastifyRequest {
    /** Signed-in identity; present on every route that runs `authenticate`. */
    user: SessionUser;
    /** Public session payload; present on every route that runs `authenticate`. */
    session: AuthSession;
  }
}

/**
 * Requires an active session and account, and attaches the user's current role, permissions, and session payload.
 * Refreshes the cookie on renewal, and clears a rejected session cookie on 401 so the browser stops resending it.
 * @example app.get('/', { preValidation: [authenticate] }, handler);
 */
export async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = request.cookies[SESSION_COOKIE];
  if (!token) throw new UnauthorizedError('Please sign in to continue.');

  const { session, renewed } = await authenticateSession(token).catch(error => {
    if (error instanceof UnauthorizedError) clearSessionCookie(reply);
    throw error;
  });
  const { user, role, permissions } = session;
  request.session = { user, role, permissions };
  request.user = { userId: user.id, email: user.email, role, permissions };

  if (renewed) setSessionCookie(reply, token);
}

/**
 * Lets the request through only when the user has every listed permission; otherwise 403.
 * @example app.get('/', { preValidation: [authenticate, requirePermission('read:accounts')] }, handler);
 */
export function requirePermission(...required: Permission[]) {
  return async (request: FastifyRequest): Promise<void> => {
    const permissions = authenticatedUser(request).permissions;
    if (!required.every(permission => permissions.includes(permission))) {
      throw new ForbiddenError('Insufficient permissions');
    }
  };
}

/**
 * Reads the identity attached by `authenticate`, rejecting requests that skipped it.
 * @example authenticatedUser(request).userId // signed-in account ID
 */
function authenticatedUser(request: FastifyRequest): SessionUser {
  if (!request.user) throw new UnauthorizedError('Not authenticated');
  return request.user;
}
