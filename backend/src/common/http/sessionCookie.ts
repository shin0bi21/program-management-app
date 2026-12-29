import type { FastifyReply } from 'fastify';
import { SESSION_LIFETIME_MS } from '../../features/auth/services/session.service.ts';

export const SESSION_COOKIE = 'session';

/**
 * Sends the session token in a cookie that page scripts can't read and other sites can't trigger.
 * @example setSessionCookie(reply, token) // lasts as long as the stored session
 */
export function setSessionCookie(reply: FastifyReply, token: string): void {
  reply.setCookie(SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: SESSION_LIFETIME_MS / 1000,
  });
}
