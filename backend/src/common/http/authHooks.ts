import type { FastifyRequest } from 'fastify';
import jwt from 'jsonwebtoken';
import type { AccessTokenPayload, Permission } from '../types/auth.ts';
import { requireEnv } from '../utils/env.ts';
import { isBlacklisted } from '../../features/auth/common/services/tokenRevocation.service.ts';
import { isAccountActive } from '../../features/auth/common/services/accountStatus.service.ts';
import { UnauthorizedError, ForbiddenError } from '../errors.ts';

declare module 'fastify' {
  interface FastifyRequest {
    /** Access-token identity; present on every route that runs `authenticate`. */
    user: AccessTokenPayload;
  }
}

const JWT_SECRET = requireEnv('JWT_SECRET');

/**
 * Verifies an access token, rejects revoked tokens or inactive accounts, and attaches its identity.
 * Account status and revocation are read through auth services; failures reach the global handler.
 * @example app.get('/', { preValidation: [authenticate] }, handler);
 */
export async function authenticate(request: FastifyRequest): Promise<void> {
  const token = request.headers.authorization?.split(' ')[1];
  if (!token) throw new UnauthorizedError('Access denied. No token provided.');

  let verified: AccessTokenPayload;
  try {
    verified = jwt.verify(token, JWT_SECRET) as AccessTokenPayload;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) throw new UnauthorizedError('Token expired');
    if (error instanceof jwt.JsonWebTokenError) throw new ForbiddenError('Invalid token');
    throw error;
  }

  if (verified.tokenType !== 'access') throw new ForbiddenError('Invalid token type');
  if (verified.jti && await isBlacklisted(verified.jti)) throw new UnauthorizedError('Token has been revoked');
  if (!(await isAccountActive(verified.userId))) throw new ForbiddenError('Account is inactive');

  request.user = verified;
}

/**
 * Requires every listed endpoint capability after authentication; missing capabilities are 403.
 * @param required - Permissions the authenticated user must all hold.
 * @returns A hook rejecting unauthenticated requests with 401 and continuing authorized requests.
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
 * Requires at least one listed endpoint capability after authentication; missing capabilities are 403.
 * Reference lookups may serve several independently authorized page capabilities.
 * @param required - Alternative permissions, any one of which permits the request.
 * @returns A hook rejecting unauthenticated requests with 401 and continuing authorized requests.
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
function authenticatedUser(request: FastifyRequest): AccessTokenPayload {
  if (!request.user) throw new UnauthorizedError('Not authenticated');
  return request.user;
}
