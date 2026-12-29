import type { FastifyReply } from 'fastify';
import { SESSION_LIFETIME_MS } from '../../features/auth/services/session.service.ts';

const isProduction = process.env.NODE_ENV === 'production';

/** Uses `__Host-` in production so browsers require HTTPS, `Path=/`, and reject subdomain overrides. */
export const SESSION_COOKIE = isProduction ? '__Host-session' : 'session';

const SESSION_COOKIE_OPTIONS = {
  path: '/',
  httpOnly: true,
  secure: isProduction,
  sameSite: 'strict',
} as const;

/**
 * Sends the session token in a cookie that page scripts can't read and other sites can't trigger.
 * @param reply - Reply receiving the Set-Cookie header.
 * @param token - Raw session secret issued by the auth service.
 * @example setSessionCookie(reply, token) // lasts as long as the stored session
 */
export function setSessionCookie(reply: FastifyReply, token: string): void {
  reply.setCookie(SESSION_COOKIE, token, {
    ...SESSION_COOKIE_OPTIONS,
    maxAge: SESSION_LIFETIME_MS / 1000,
  });
}

/**
 * Expires the session cookie using the same attributes that created it.
 * @param reply - Reply receiving the clearing Set-Cookie header.
 * @example clearSessionCookie(reply) // instructs the browser to drop the session cookie
 */
export function clearSessionCookie(reply: FastifyReply): void {
  reply.clearCookie(SESSION_COOKIE, SESSION_COOKIE_OPTIONS);
}
