import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthSession } from '../../features/auth/contracts/auth.schemas.ts';
import { authenticateSession } from '../../features/auth/services/session.service.ts';
import { hasAccess, type Access } from '../contracts/access.schemas.ts';
import { UnauthorizedError, ForbiddenError } from '../errors.ts';
import type { SessionUser } from '../types/auth.ts';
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
 * Requires an active session and account, and attaches the user's current role and session payload.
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
  const { user, role } = session;
  request.session = { user, role };
  request.user = { userId: user.id, role };

  if (renewed) setSessionCookie(reply, token);
}

/**
 * Lets the request through only when the user's role has the access; otherwise 403.
 * @example app.get('/', { preValidation: [authenticate, requireAccess('staff')] }, handler);
 */
export function requireAccess(access: Access) {
  return async (request: FastifyRequest): Promise<void> => {
    if (!hasAccess(authenticatedUser(request).role, access)) {
      throw new ForbiddenError('Your role does not have access');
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
