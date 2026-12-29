import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { UnauthorizedError } from '../../../common/errors.ts';
import { authenticate } from '../../../common/http/authHooks.ts';
import { SESSION_COOKIE, setSessionCookie } from '../../../common/http/sessionCookie.ts';
import {
  loginUser,
  logoutUser,
  requestPasswordReset,
  resend2FACode,
  resetUserPassword,
  verify2FACode,
} from '../services/auth.service.ts';
import { getSession } from '../services/session.service.ts';
import {
  currentSessionSchema,
  forgotPasswordSchema,
  loginSchema,
  logoutSchema,
  resend2FASchema,
  resetPasswordSchema,
  verify2FASchema,
  type LoginResponse,
} from '../contracts/auth.schemas.ts';

/**
 * Sign-in, verification codes, the current session, logout, and password reset under `/api/auth`.
 * Signing in sets the httpOnly session cookie; logout clears it once the session has ended, so a failed logout can be retried.
 * @example await app.register(authRoutes, { prefix: '/api/auth' });
 */
const authRoutes: FastifyPluginAsyncZod = async app => {
  app.post('/login', { preValidation: [app.limits.auth], schema: loginSchema }, async (request, reply) => {
    const { email, password, deviceFingerprint } = request.body;
    const result = await loginUser(email, password, deviceFingerprint, request.ip);

    if (result.type === 'success') {
      setSessionCookie(reply, result.token);
      return result.session;
    }
    return { message: '2FA code sent to your email', requiresVerification: true, userId: result.userId } satisfies LoginResponse;
  });

  app.post('/verify', { preValidation: [app.limits.auth], schema: verify2FASchema }, async (request, reply) => {
    const { userId, code, trustDevice, deviceFingerprint, deviceName } = request.body;
    const { token, session } = await verify2FACode(userId, code, trustDevice === true, deviceFingerprint, deviceName, request.ip);
    setSessionCookie(reply, token);
    return session;
  });

  app.post('/resend', { preValidation: [app.limits.auth], schema: resend2FASchema }, async request => {
    await resend2FACode(request.body.userId, request.ip);
    return { message: 'New verification code sent to your email' };
  });

  app.get('/me', { preValidation: [authenticate, app.limits.general], schema: currentSessionSchema }, async request => {
    const session = await getSession(request.cookies[SESSION_COOKIE]!);
    if (!session) throw new UnauthorizedError('Your session has expired. Please sign in again.');
    return session;
  });

  app.post('/logout', { preValidation: [app.limits.general], schema: logoutSchema }, async (request, reply) => {
    await logoutUser(request.cookies[SESSION_COOKIE], request.ip);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { message: 'Logged out successfully' };
  });

  app.post('/forgot-password', { preValidation: [app.limits.passwordReset], schema: forgotPasswordSchema }, async request => {
    await requestPasswordReset(request.body.email, request.ip);
    return { message: 'If that email exists, a reset link has been sent' };
  });

  app.post('/reset-password', { preValidation: [app.limits.passwordReset], schema: resetPasswordSchema }, async request => {
    await resetUserPassword(request.body.token, request.body.newPassword, request.ip);
    return { message: 'Password reset successful - all sessions have been logged out' };
  });
};

export default authRoutes;
