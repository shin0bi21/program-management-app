import type { FastifyReply } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { UnauthorizedError } from '../../../common/errors.ts';
import {
  loginUser,
  logoutUser,
  REFRESH_TOKEN_EXPIRY_MS,
  requestPasswordReset,
  resend2FACode,
  resetUserPassword,
  rotateRefreshToken,
  verify2FACode,
} from '../services/authService.ts';
import {
  forgotPasswordSchema,
  loginSchema,
  logoutSchema,
  refreshTokenSchema,
  resend2FASchema,
  resetPasswordSchema,
  verify2FASchema,
  type LoginResponse,
} from '../../../contracts/auth/auth.schemas.ts';

const REFRESH_COOKIE = 'refreshToken';

/**
 * Sign-in, verification codes, refresh rotation, logout, and password reset under `/api/auth`.
 * Issued sessions set the httpOnly refresh cookie; logout clears it even when revocation fails.
 * @example await app.register(authRoutes, { prefix: '/api/auth' });
 */
const authRoutes: FastifyPluginAsyncZod = async app => {
  app.post('/login', { preValidation: [app.limits.auth], schema: loginSchema }, async (request, reply) => {
    const { email, password, deviceFingerprint } = request.body;
    const result = await loginUser(email, password, deviceFingerprint, request.ip);

    if (result.type === 'success') {
      setRefreshCookie(reply, result.tokens.refreshToken);
      return { message: 'Login successful (trusted device)', token: result.tokens.accessToken, user: result.user };
    }
    return { message: '2FA code sent to your email', requiresVerification: true, userId: result.userId } satisfies LoginResponse;
  });

  app.post('/verify', { preValidation: [app.limits.strict], schema: verify2FASchema }, async (request, reply) => {
    const { userId, code, trustDevice, deviceFingerprint, deviceName } = request.body;
    const result = await verify2FACode(userId, code, trustDevice === true, deviceFingerprint, deviceName, request.ip);
    setRefreshCookie(reply, result.tokens.refreshToken);
    return { message: 'Login successful', token: result.tokens.accessToken, user: result.user };
  });

  app.post('/resend', { preValidation: [app.limits.strict], schema: resend2FASchema }, async request => {
    await resend2FACode(request.body.userId, request.ip);
    return { message: 'New verification code sent to your email' };
  });

  app.post('/refresh', { preValidation: [app.limits.auth], schema: refreshTokenSchema }, async (request, reply) => {
    const refreshToken = request.cookies[REFRESH_COOKIE];
    if (!refreshToken) throw new UnauthorizedError('Refresh token not found');

    const { newAccessToken, newRefreshToken } = await rotateRefreshToken(refreshToken, request.ip);
    setRefreshCookie(reply, newRefreshToken);
    return { token: newAccessToken };
  });

  app.post('/logout', { preValidation: [app.limits.auth], schema: logoutSchema }, async (request, reply) => {
    const accessToken = request.headers.authorization?.split(' ')[1];
    try {
      await logoutUser(request.cookies[REFRESH_COOKIE], accessToken, request.ip);
    } finally {
      reply.clearCookie(REFRESH_COOKIE, { path: '/' });
    }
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

/**
 * Sets the shared eight-hour httpOnly refresh cookie, secure in production.
 * @example setRefreshCookie(reply, tokens.refreshToken)
 */
function setRefreshCookie(reply: FastifyReply, refreshToken: string): void {
  reply.setCookie(REFRESH_COOKIE, refreshToken, {
    path: '/',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: REFRESH_TOKEN_EXPIRY_MS / 1000,
    expires: new Date(Date.now() + REFRESH_TOKEN_EXPIRY_MS),
  });
}

export default authRoutes;
