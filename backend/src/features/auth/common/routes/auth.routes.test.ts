import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../../app.ts';
import {
  seedTestUser,
  deleteTestUser,
  seedTrustedDeviceUser,
  get2FACode,
  insertExpired2FACode,
  generateAccessToken,
  generateRefreshToken,
  generateRefreshTokenWithoutJTI,
  storeRefreshToken,
  generateAndStoreRefreshToken,
  insertResetToken,
  insertExpiredResetToken,
  insertUsedResetToken,
  extractCookie,
  sql,
} from '../../../../common/test/fixtures/authSessionFixtures.ts';
import type { SeededUser } from '../../../../common/test/db.ts';

const app = buildApp();

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// LOGIN
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('POST /api/auth/login', () => {
  let user: SeededUser;

  beforeAll(async () => {
    user = await seedTestUser();
  });

  afterAll(async () => {
    await deleteTestUser(user.userId);
  });

  // ── Validation ──────────────────────────────────────────────────
  describe('Validation', () => {
    it('should reject login without email', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { password: 'somepassword1' } });
      expect(res.statusCode).toBe(400);
      expect(res.json().error || res.json().errors).toBeDefined();
    });

    it('should reject login without password', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'test@example.com' } });
      expect(res.statusCode).toBe(400);
      expect(res.json().error || res.json().errors).toBeDefined();
    });

    it('should reject invalid email format', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'not-an-email', password: 'password123' } });
      expect(res.statusCode).toBe(400);
      expect(res.json().error || res.json().errors).toBeDefined();
    });

    it('should reject password shorter than 8 characters', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'test@example.com', password: 'short' } });
      expect(res.statusCode).toBe(400);
      expect(res.json().error || res.json().errors).toBeDefined();
    });
  });

  // ── Authentication ──────────────────────────────────────────────
  describe('Authentication', () => {
    it('should reject nonexistent email', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'nonexistent@example.com', password: 'wrongpass1' } });
      expect(res.statusCode).toBe(401);
      expect(res.json().error).toMatch(/invalid/i);
    });

    it('should reject wrong password', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: 'WrongPass99!' } });
      expect(res.statusCode).toBe(401);
      expect(res.json().error).toMatch(/invalid/i);
    });

    it('should successfully login and require 2FA', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: user.password } });
      expect(res.statusCode).toBe(200);
      expect(res.json().requiresVerification).toBe(true);
      expect(res.json().userId).toBe(user.userId);
      expect(res.json().message).toMatch(/2FA code sent/i);
    });

    it('should bypass 2FA only when explicitly enabled in development', async () => {
      const localUser = await seedTestUser({
        email: `local-2fa-bypass-${Date.now()}@test.local`,
      });
      const originalNodeEnv = process.env.NODE_ENV;
      const originalDisable2FA = process.env.DISABLE_2FA;

      try {
        process.env.NODE_ENV = 'development';
        process.env.DISABLE_2FA = 'true';

        const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: localUser.email, password: localUser.password } });

        expect(res.statusCode).toBe(200);
        expect(res.json().requiresVerification).toBeUndefined();
        expect(res.json().token).toBeDefined();
        expect(res.json().user.id).toBe(localUser.userId);
        expect(extractCookie(res.headers, 'refreshToken')).toBeDefined();
      } finally {
        if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = originalNodeEnv;
        if (originalDisable2FA === undefined) delete process.env.DISABLE_2FA;
        else process.env.DISABLE_2FA = originalDisable2FA;
        await deleteTestUser(localUser.userId);
      }
    });

    it('should ignore the 2FA bypass outside development', async () => {
      const protectedUser = await seedTestUser({
        email: `protected-2fa-${Date.now()}@test.local`,
      });
      const originalNodeEnv = process.env.NODE_ENV;
      const originalDisable2FA = process.env.DISABLE_2FA;

      try {
        process.env.NODE_ENV = 'test';
        process.env.DISABLE_2FA = 'true';

        const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: protectedUser.email, password: protectedUser.password } });

        expect(res.statusCode).toBe(200);
        expect(res.json().requiresVerification).toBe(true);
        expect(res.json().userId).toBe(protectedUser.userId);
        expect(res.json().token).toBeUndefined();
      } finally {
        if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = originalNodeEnv;
        if (originalDisable2FA === undefined) delete process.env.DISABLE_2FA;
        else process.env.DISABLE_2FA = originalDisable2FA;
        await deleteTestUser(protectedUser.userId);
      }
    });
  });

  // ── Account Lockout ─────────────────────────────────────────────
  describe('Account Lockout', () => {
    let lockoutUser: SeededUser;

    beforeAll(async () => {
      lockoutUser = await seedTestUser({ email: `lockout-${Date.now()}@test.local` });
    });

    afterAll(async () => {
      await deleteTestUser(lockoutUser.userId);
    });

    it('should lock account after 5 failed attempts even with the correct password', async () => {
      for (let i = 0; i < 5; i++) {
        await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: lockoutUser.email, password: 'WrongPass99!' } });
      }

      const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: lockoutUser.email, password: 'WrongPass99!' } });
      expect(res.statusCode).toBe(423);
      expect(res.json().error).toMatch(/locked/i);

      const correctPasswordRes = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: lockoutUser.email, password: lockoutUser.password } });
      expect(correctPasswordRes.statusCode).toBe(423);
      expect(correctPasswordRes.json().error).toMatch(/locked/i);
    });
  });

  // ── Trusted Device Bypass ───────────────────────────────────────
  describe('Trusted Device Bypass', () => {
    let trustedUser: SeededUser;
    let deviceFingerprint: string;

    beforeAll(async () => {
      const result = await seedTrustedDeviceUser('trusted-login');
      trustedUser = result.user;
      deviceFingerprint = result.deviceFingerprint;
    });

    afterAll(async () => {
      await deleteTestUser(trustedUser.userId);
    });

    it('should skip 2FA and return tokens when device is trusted', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: {
          email: trustedUser.email,
          password: trustedUser.password,
          deviceFingerprint,
        } });

      expect(res.statusCode).toBe(200);
      expect(res.json().requiresVerification).toBeUndefined();
      expect(res.json().token).toBeDefined();
      expect(res.json().message).toMatch(/trusted device/i);
      expect(res.json().user.id).toBe(trustedUser.userId);

      const refreshCookie = extractCookie(res.headers, 'refreshToken');
      expect(refreshCookie).toBeDefined();
    });
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// VERIFY 2FA
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('POST /api/auth/verify', () => {
  describe('Validation', () => {
    it('should reject invalid userId format', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { userId: 'not-a-uuid', code: '123456' } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject code shorter than 6 digits', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { userId: '550e8400-e29b-41d4-a716-446655440001', code: '12345' } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject non-numeric code', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { userId: '550e8400-e29b-41d4-a716-446655440001', code: 'ABCDEF' } });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('Happy Path', () => {
    let user: SeededUser;

    beforeAll(async () => {
      user = await seedTestUser({ email: `verify-hp-${Date.now()}@test.local` });
    });

    afterAll(async () => {
      await deleteTestUser(user.userId);
    });

    it('should verify valid 2FA code and return tokens', async () => {
      // Login to trigger 2FA
      const loginRes = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: user.password } });
      expect(loginRes.statusCode).toBe(200);

      // Pull code from DB
      const code = await get2FACode(user.userId);
      expect(code).not.toBeNull();

      // Verify code
      const verifyRes = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { userId: user.userId, code } });

      expect(verifyRes.statusCode).toBe(200);
      expect(verifyRes.json().token).toBeDefined();
      expect(verifyRes.json().user.id).toBe(user.userId);
      expect(verifyRes.json().message).toMatch(/login successful/i);

      const refreshCookie = extractCookie(verifyRes.headers, 'refreshToken');
      expect(refreshCookie).toBeDefined();
    });
  });

  describe('Edge Cases', () => {
    let user: SeededUser;

    beforeAll(async () => {
      user = await seedTestUser({ email: `verify-edge-${Date.now()}@test.local` });
    });

    afterAll(async () => {
      await deleteTestUser(user.userId);
    });

    it('should reject wrong code', async () => {
      await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: user.password } });

      const res = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { userId: user.userId, code: '000000' } });
      expect(res.statusCode).toBe(401);
      expect(res.json().error).toMatch(/invalid|expired/i);
    });

    it('should reject expired 2FA code', async () => {
      await insertExpired2FACode(user.userId, '888888');

      const res = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { userId: user.userId, code: '888888' } });
      expect(res.statusCode).toBe(401);
      expect(res.json().error).toMatch(/invalid|expired/i);
    });

    it('should reject code for nonexistent user', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { userId: '00000000-0000-4000-a000-000000000000', code: '123456' } });
      expect(res.statusCode).toBe(401);
    });

    it('should reject an already-used code', async () => {
      await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: user.password } });
      const code = await get2FACode(user.userId);
      expect(code).not.toBeNull();

      // Use once
      await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { userId: user.userId, code } });
      // Reuse — should fail
      const res = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { userId: user.userId, code } });
      expect(res.statusCode).toBe(401);
    });
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// RESEND 2FA
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('POST /api/auth/resend', () => {
  describe('Validation', () => {
    it('should reject invalid userId', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/resend', payload: { userId: 'not-a-uuid' } });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('Happy Path', () => {
    let user: SeededUser;

    beforeAll(async () => {
      user = await seedTestUser({ email: `resend-hp-${Date.now()}@test.local` });
    });

    afterAll(async () => {
      await deleteTestUser(user.userId);
    });

    it('should resend 2FA code for valid user', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/resend', payload: { userId: user.userId } });
      expect(res.statusCode).toBe(200);
      expect(res.json().message).toMatch(/code sent/i);
    });
  });

  describe('Edge Cases', () => {
    it('should return 404 for nonexistent user', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/resend', payload: { userId: '00000000-0000-4000-a000-000000000000' } });
      expect(res.statusCode).toBe(404);
      expect(res.json().error).toMatch(/not found/i);
    });
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// REFRESH TOKEN
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('POST /api/auth/refresh', () => {
  describe('Validation', () => {
    it('should reject refresh without cookie', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/refresh' });
      expect(res.statusCode).toBe(401);
      expect(res.json().error).toMatch(/token/i);
    });

    it('should reject invalid refresh token', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie: ['refreshToken=invalid.token.here'] } });
      expect(res.statusCode).toBe(403);
    });
  });

  describe('Token Reuse Detection', () => {
    let user: SeededUser;

    beforeAll(async () => {
      user = await seedTestUser({ email: `refresh-reuse-${Date.now()}@test.local` });
    });

    afterAll(async () => {
      await deleteTestUser(user.userId);
    });

    it('should revoke entire token family on reuse', async () => {
      const { token, jti } = generateRefreshToken(user.userId, user.email);
      await storeRefreshToken(user.userId, jti, token);

      // First use — succeeds
      const firstRes = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie: [`refreshToken=${token}`] } });
      expect(firstRes.statusCode).toBe(200);

      // Second use of same token — reuse detected
      const reuseRes = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie: [`refreshToken=${token}`] } });
      expect(reuseRes.statusCode).toBe(403);
      expect(reuseRes.json().error).toMatch(/reuse|revoked|invalid/i);
    });
  });

  describe('Edge Cases', () => {
    let user: SeededUser;

    beforeAll(async () => {
      user = await seedTestUser({ email: `refresh-edge-${Date.now()}@test.local` });
    });

    afterAll(async () => {
      await deleteTestUser(user.userId);
    });

    it('should reject refresh token without JTI (old format)', async () => {
      const token = generateRefreshTokenWithoutJTI(user.userId, user.email);

      const res = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie: [`refreshToken=${token}`] } });
      expect(res.statusCode).toBe(403);
      expect(res.json().error).toMatch(/invalid|format/i);
    });

    it('should reject refresh token not stored in DB', async () => {
      const { token } = generateRefreshToken(user.userId, user.email);

      const res = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie: [`refreshToken=${token}`] } });
      expect(res.statusCode).toBe(403);
    });
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// LOGOUT
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('POST /api/auth/logout', () => {
  describe('Basic', () => {
    it('should succeed and clear the refresh cookie even without any tokens', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/logout' });
      expect(res.statusCode).toBe(200);
      expect(res.json().message).toMatch(/logged out/i);
      expect(extractCookie(res.headers, 'refreshToken')).toBe('');
    });
  });

  describe('Access Token Blacklisting', () => {
    let user: SeededUser;

    beforeAll(async () => {
      user = await seedTestUser({ email: `logout-at-${Date.now()}@test.local` });
    });

    afterAll(async () => {
      await deleteTestUser(user.userId);
    });

    it('should blacklist access token on logout', async () => {
      const accessToken = generateAccessToken(user.userId, user.email);

      const logoutRes = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { authorization: `Bearer ${accessToken}` } });
      expect(logoutRes.statusCode).toBe(200);

      // Token should now be rejected on protected route
      const protectedRes = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${accessToken}` } });
      expect(protectedRes.statusCode).toBe(401);
      expect(protectedRes.json().error).toMatch(/revoked/i);
    });
  });

  describe('Refresh Token Revoking', () => {
    let user: SeededUser;

    beforeAll(async () => {
      user = await seedTestUser({ email: `logout-rt-${Date.now()}@test.local` });
    });

    afterAll(async () => {
      await deleteTestUser(user.userId);
    });

    it('should revoke refresh token on logout', async () => {
      const refreshToken = await generateAndStoreRefreshToken(user.userId, user.email);

      const logoutRes = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie: [`refreshToken=${refreshToken}`] } });
      expect(logoutRes.statusCode).toBe(200);

      // Refresh should now fail
      const refreshRes = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie: [`refreshToken=${refreshToken}`] } });
      expect(refreshRes.statusCode).toBe(403);
    });
  });

  describe('Both Tokens', () => {
    let user: SeededUser;

    beforeAll(async () => {
      user = await seedTestUser({ email: `logout-both-${Date.now()}@test.local` });
    });

    afterAll(async () => {
      await deleteTestUser(user.userId);
    });

    it('should blacklist access token AND revoke refresh token', async () => {
      const accessToken = generateAccessToken(user.userId, user.email);
      const refreshToken = await generateAndStoreRefreshToken(user.userId, user.email);

      const logoutRes = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { authorization: `Bearer ${accessToken}`, cookie: [`refreshToken=${refreshToken}`] } });
      expect(logoutRes.statusCode).toBe(200);

      // Access token rejected
      const protectedRes = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${accessToken}` } });
      expect(protectedRes.statusCode).toBe(401);

      // Refresh token rejected
      const refreshRes = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie: [`refreshToken=${refreshToken}`] } });
      expect(refreshRes.statusCode).toBe(403);
    });
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// FORGOT PASSWORD
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('POST /api/auth/forgot-password', () => {
  let user: SeededUser;

  beforeAll(async () => {
    user = await seedTestUser({ email: `forgot-${Date.now()}@test.local` });
  });

  afterAll(async () => {
    await deleteTestUser(user.userId);
  });

  it('should accept valid email and return success', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/forgot-password', payload: { email: user.email } });
    expect(res.statusCode).toBe(200);
    expect(res.json().message).toBeDefined();
  });

  it('should not reveal if email exists (security)', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/forgot-password', payload: { email: 'nonexistent@example.com' } });
    expect(res.statusCode).toBe(200);
    expect(res.json().message).toBeDefined();
  });

  it('should reject invalid email format', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/forgot-password', payload: { email: 'not-an-email' } });
    expect(res.statusCode).toBe(400);
  });

  it('should reject missing email', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/forgot-password', payload: {} });
    expect(res.statusCode).toBe(400);
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// RESET PASSWORD
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('POST /api/auth/reset-password', () => {
  describe('Validation', () => {
    it('should reject missing token', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/reset-password', payload: { newPassword: 'newpassword123' } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject missing password', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/reset-password', payload: { token: 'some-token' } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject short password', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/reset-password', payload: { token: 'some-token', newPassword: 'short' } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject invalid (non-matching) token', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/reset-password', payload: { token: 'deadbeef'.repeat(8), newPassword: 'newpassword123' } });
      expect(res.statusCode).toBe(400);
      expect(res.json().error).toMatch(/invalid|expired/i);
    });
  });

  describe('Happy Path', () => {
    let user: SeededUser;

    beforeAll(async () => {
      user = await seedTestUser({ email: `reset-hp-${Date.now()}@test.local` });
    });

    afterAll(async () => {
      await deleteTestUser(user.userId);
    });

    it('should reset password with valid token, then login with new password', async () => {
      const rawToken = await insertResetToken(user.userId);
      const newPassword = 'BrandNewPass456!';

      const resetRes = await app.inject({ method: 'POST', url: '/api/auth/reset-password', payload: { token: rawToken, newPassword } });
      expect(resetRes.statusCode).toBe(200);
      expect(resetRes.json().message).toMatch(/password reset successful/i);

      // Login with new password — should work
      const loginRes = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: newPassword } });
      expect(loginRes.statusCode).toBe(200);
      expect(loginRes.json().requiresVerification).toBe(true);

      // Login with old password — should fail
      const oldLoginRes = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: user.password } });
      expect(oldLoginRes.statusCode).toBe(401);
    });
  });

  describe('Edge Cases', () => {
    let user: SeededUser;

    beforeAll(async () => {
      user = await seedTestUser({ email: `reset-edge-${Date.now()}@test.local` });
    });

    afterAll(async () => {
      await deleteTestUser(user.userId);
    });

    it('should reject expired reset token', async () => {
      const rawToken = await insertExpiredResetToken(user.userId);

      const res = await app.inject({ method: 'POST', url: '/api/auth/reset-password', payload: { token: rawToken, newPassword: 'newpassword123' } });
      expect(res.statusCode).toBe(400);
      expect(res.json().error).toMatch(/invalid|expired/i);
    });

    it('should reject already-used reset token', async () => {
      const rawToken = await insertUsedResetToken(user.userId);

      const res = await app.inject({ method: 'POST', url: '/api/auth/reset-password', payload: { token: rawToken, newPassword: 'newpassword123' } });
      expect(res.statusCode).toBe(400);
      expect(res.json().error).toMatch(/invalid|expired/i);
    });
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// YOUTH ACCOUNT LIFECYCLE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('Youth account lifecycle', () => {
  it('should allow an active youth account to authenticate without a current cohort', async () => {
    const user = await seedYouthAccount('active');

    try {
      const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: user.password } });

      expect(res.statusCode).toBe(200);
      expect(res.json().requiresVerification).toBe(true);
    } finally {
      await deleteTestUser(user.userId);
    }
  });

  it('should reject an inactive youth account independently of cohort enrollment', async () => {
    const user = await seedYouthAccount('inactive');

    try {
      const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: user.password } });

      expect(res.statusCode).toBe(403);
    } finally {
      await deleteTestUser(user.userId);
    }
  });

  it('should activate invited youth credentials after password setup', async () => {
    const user = await seedYouthAccount('invited');

    try {
      const beforeLogin = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: user.password } });
      expect(beforeLogin.statusCode).toBe(403);

      const rawToken = await insertResetToken(user.userId);
      const newPassword = 'YouthNewPassword456!';
      const resetRes = await app.inject({ method: 'POST', url: '/api/auth/reset-password', payload: { token: rawToken, newPassword } });
      expect(resetRes.statusCode).toBe(200);

      const [states] = await sql<{ accountStatus: string }[]>`
        SELECT credentials.status AS account_status
        FROM user_credentials credentials
        INNER JOIN youth_profiles profile ON profile.user_id = credentials.user_id
        WHERE credentials.user_id = ${user.userId}
      `;
      expect(states?.accountStatus).toBe('active');

      const afterLogin = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: newPassword } });
      expect(afterLogin.statusCode).toBe(200);
      expect(afterLogin.json().requiresVerification).toBe(true);
    } finally {
      await deleteTestUser(user.userId);
    }
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// FULL FLOW: login → 2FA → protected route → refresh → logout → verify revoked
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('Full Auth Flow', () => {
  let user: SeededUser;

  beforeAll(async () => {
    user = await seedTestUser({ email: `flow-${Date.now()}@test.local` });
  });

  afterAll(async () => {
    await deleteTestUser(user.userId);
  });

  it('login → 2FA → protected route → refresh → logout → verify revoked', async () => {
    // 1. Login
    const loginRes = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: user.password } });
    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.json().requiresVerification).toBe(true);

    // 2. Verify 2FA
    const code = await get2FACode(user.userId);
    expect(code).not.toBeNull();

    const verifyRes = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { userId: user.userId, code } });
    expect(verifyRes.statusCode).toBe(200);

    const accessToken = verifyRes.json().token;
    const refreshToken = extractCookie(verifyRes.headers, 'refreshToken');
    expect(accessToken).toBeDefined();
    expect(refreshToken).toBeDefined();

    // 3. Access protected route
    const protectedRes = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${accessToken}` } });
    expect(protectedRes.statusCode).toBe(200);

    // 4. Refresh tokens
    const refreshRes = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie: [`refreshToken=${refreshToken}`] } });
    expect(refreshRes.statusCode).toBe(200);

    const newAccessToken = refreshRes.json().token;
    const newRefreshToken = extractCookie(refreshRes.headers, 'refreshToken');
    expect(newAccessToken).toBeDefined();
    expect(newRefreshToken).toBeDefined();

    // New access token works
    const protectedRes2 = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${newAccessToken}` } });
    expect(protectedRes2.statusCode).toBe(200);

    // Old refresh token no longer works (rotated)
    const oldRefreshRes = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie: [`refreshToken=${refreshToken}`] } });
    expect(oldRefreshRes.statusCode).toBe(403);

    // 5. Logout
    const logoutRes = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { authorization: `Bearer ${newAccessToken}`, cookie: [`refreshToken=${newRefreshToken}`] } });
    expect(logoutRes.statusCode).toBe(200);

    // 6. Verify everything is revoked
    const revokedAccessRes = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${newAccessToken}` } });
    expect(revokedAccessRes.statusCode).toBe(401);

    const revokedRefreshRes = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie: [`refreshToken=${newRefreshToken}`] } });
    expect(revokedRefreshRes.statusCode).toBe(403);
  }, 30000);
});

/**
 * Seeds youth credentials in the requested lifecycle state without a cohort.
 * @example await seedYouthAccount('invited') // requires password setup before login
 */
async function seedYouthAccount(accountStatus: 'invited' | 'active' | 'inactive') {
  const user = await seedTestUser({
    email: `youth-auth-${Date.now()}-${Math.random().toString(36).slice(2)}@test.local`,
    role: 'youth',
  });
  await sql`
    INSERT INTO youth_profiles (user_id)
    VALUES (${user.userId})
  `;
  await sql`
    UPDATE user_credentials
    SET status = ${accountStatus}
    WHERE user_id = ${user.userId}
  `;
  return user;
}
