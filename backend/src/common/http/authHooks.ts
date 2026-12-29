import type { FastifyReply, FastifyRequest } from 'fastify';
import { extendSession, getSession, SESSION_LIFETIME_MS } from '../../features/auth/services/session.service.ts';
import { UnauthorizedError, ForbiddenError } from '../errors.ts';
import type { Permission, SessionUser } from '../types/auth.ts';
import { SESSION_COOKIE, setSessionCookie } from './sessionCookie.ts';

const SESSION_RENEWAL_INTERVAL_MS = 15 * 60 * 1000;

declare module 'fastify' {
  interface FastifyRequest {
    /** Signed-in identity; present on every route that runs `authenticate`. */
    user: SessionUser;
  }
}

/**
 * Requires an active session and account, and attaches the user's current role and permissions.
 * Renews an active session and its cookie when the 15-minute renewal interval has elapsed.
 * @example app.get('/', { preValidation: [authenticate] }, handler);
 */
export async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = request.cookies[SESSION_COOKIE];
  if (!token) throw new UnauthorizedError('Please sign in to continue.');

  const session = await getSession(token);
  if (!session) throw new UnauthorizedError('Your session has expired. Please sign in again.');
  if (session.status !== 'active') throw new ForbiddenError('Account is inactive');

  const { user, role, permissions } = session;
  request.user = { userId: user.id, email: user.email, role, permissions };

  const lastRenewalMs = Date.parse(session.expiresAt) - SESSION_LIFETIME_MS;
  if (Date.now() - lastRenewalMs >= SESSION_RENEWAL_INTERVAL_MS) {
    await extendSession(token);
    setSessionCookie(reply, token);
  }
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
 * Lets the request through when the user has at least one of the listed permissions; otherwise 403.
 * For lookups several pages share: the program list opens with program access or session access.
 * @example app.get('/', { preValidation: [authenticate, requireAnyPermission('read:programs', 'read:sessions')] }, handler);
 */
export function requireAnyPermission(...required: Permission[]) {
  return async (request: FastifyRequest): Promise<void> => {
    const permissions = authenticatedUser(request).permissions;
    if (!required.some(permission => permissions.includes(permission))) {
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
