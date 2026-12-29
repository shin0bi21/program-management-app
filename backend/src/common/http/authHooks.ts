import type { FastifyReply, FastifyRequest } from 'fastify';
import { authenticateSession } from '../../features/auth/services/session.service.ts';
import { UnauthorizedError, ForbiddenError } from '../errors.ts';
import type { Permission, SessionUser } from '../types/auth.ts';
import { SESSION_COOKIE, setSessionCookie } from './sessionCookie.ts';

declare module 'fastify' {
  interface FastifyRequest {
    /** Signed-in identity; present on every route that runs `authenticate`. */
    user: SessionUser;
  }
}

/**
 * Requires an active session and account, and attaches the user's current role and permissions.
 * Refreshes the cookie when the auth service renews the session.
 * @example app.get('/', { preValidation: [authenticate] }, handler);
 */
export async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = request.cookies[SESSION_COOKIE];
  if (!token) throw new UnauthorizedError('Please sign in to continue.');

  const { session, renewed } = await authenticateSession(token);
  const { user, role, permissions } = session;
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
