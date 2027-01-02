import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { HTTPMethods, InjectOptions } from 'fastify';
import { buildApp } from '../../../app.ts';
import {
  seedTestUser,
  deleteTestUser,
  seedTrustedDeviceUser,
  get2FACode,
  insertExpired2FACode,
  insertResetToken,
  insertExpiredResetToken,
  insertUsedResetToken,
  extractCookie,
  sql,
} from '../../../common/test/fixtures/authSessionFixtures.ts';
import { createTestSession } from '../../../common/test/fixtures/authFixtures.ts';
import * as sessions from '../services/session.service.ts';
import type { SeededUser } from '../../../common/test/db.ts';

/** Routes that answer signed-out callers; every other route must reject them. */
const PUBLIC_ROUTES = [
  'GET /api/public/homepage/images',
  'GET /api/public/homepage/images/:imageId/:variant',
  'GET /api/public/homepage/programs',
  'GET /api/public/homepage/team',
  'GET /api/public/users/:userId/photo/:variant',
  'POST /api/auth/forgot-password',
  'POST /api/auth/login',
  'POST /api/auth/logout',
  'POST /api/auth/resend',
  'POST /api/auth/reset-password',
  'POST /api/auth/verify',
  'POST /api/public/leads',
];

/** Routes only admins can use; staff can use every other route. */
const ADMIN_ROUTES = [
  'DELETE /api/accounts/:id',
  'GET /api/accounts',
  'GET /api/hours/:id/audit',
  'GET /api/youth/:id/audit',
  'PATCH /api/accounts/:id/status',
  'POST /api/accounts',
  'POST /api/programs',
  'PUT /api/accounts/:id',
  'PUT /api/programs/:programId',
  'PUT /api/programs/:programId/cycles',
];

/** Routes every signed-in user can use, including youth. */
const SIGNED_IN_ROUTES = [
  'DELETE /api/accounts/me/photo',
  'GET /api/accounts/me/photo',
  'GET /api/accounts/reference-data',
  'GET /api/auth/me',
  'GET /api/preferences/:preferenceKey',
  'GET /api/reference-data/cycles',
  'PUT /api/accounts/me/photo',
  'PUT /api/preferences/:preferenceKey',
];

const app = buildApp();

// Added before the app loads its route plugins, so it sees every API route.
const apiRoutes: { method: HTTPMethods; url: string }[] = [];
app.addHook('onRoute', ({ method, url }) => {
  if (!url.startsWith('/api/')) return;
  for (const name of [method].flat()) {
    if (name !== 'HEAD' && name !== 'OPTIONS') apiRoutes.push({ method: name, url });
  }
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// EVERY ROUTE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

it('rejects signed-out requests on every route except the public ones', async () => {
  const responses = await requestEveryRoute();
  const answered = responses.filter(({ statusCode }) => statusCode !== 401).map(({ route }) => route);

  expect(responses.length).toBeGreaterThan(PUBLIC_ROUTES.length);
  expect(answered).toEqual(PUBLIC_ROUTES);
});

it('refuses staff only on the admin routes', async () => {
  const { userId } = await seedTestUser({ role: 'staff' });

  try {
    expect(await refusedRoutes(userId)).toEqual(ADMIN_ROUTES);
  } finally {
    await deleteTestUser(userId);
  }
});

it('refuses youth on every route except the public and signed-in ones', async () => {
  const { userId } = await seedTestUser({ role: 'youth' });

  try {
    const refused = await refusedRoutes(userId);
    const open = [...PUBLIC_ROUTES, ...SIGNED_IN_ROUTES];

    expect(refused).toEqual(apiRoutes.map(({ method, url }) => `${method} ${url}`).filter(route => !open.includes(route)).sort());
  } finally {
    await deleteTestUser(userId);
  }
});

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
      expect(extractCookie(res.headers, 'session')).toBeUndefined();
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
        expect(res.json().user.id).toBe(localUser.userId);
        expect(extractCookie(res.headers, 'session')).toBeDefined();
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
        expect(extractCookie(res.headers, 'session')).toBeUndefined();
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

    it('should count wrong 2FA codes, even across new logins, and lock out the correct code', async () => {
      const user = await seedTestUser({ email: `lockout-2fa-${Date.now()}@test.local` });
      const login = () => app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: user.password } });
      const verify = (code: string | null) => app.inject({ method: 'POST', url: '/api/auth/verify', payload: { userId: user.userId, code } });

      try {
        await login();
        for (let i = 0; i < 4; i++) expect((await verify('000000')).statusCode).toBe(401);

        expect((await login()).statusCode).toBe(200);
        expect((await verify('000000')).statusCode).toBe(423);

        expect((await verify(await get2FACode(user.userId))).statusCode).toBe(423);
        expect((await login()).statusCode).toBe(423);
      } finally {
        await deleteTestUser(user.userId);
      }
    });

    it('should lock the account when wrong passwords arrive in parallel', async () => {
      const user = await seedTestUser({ email: `lockout-parallel-${Date.now()}@test.local` });
      const login = (password: string) => app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password } });

      try {
        const guesses = await Promise.all(Array.from({ length: 8 }, () => login('WrongPass99!')));
        expect(guesses.filter(guess => guess.statusCode === 401)).toHaveLength(4);
        expect((await login(user.password)).statusCode).toBe(423);
      } finally {
        await deleteTestUser(user.userId);
      }
    });

    it('should start a new count once a lockout expires, and clear it after signing in', async () => {
      const user = await seedTestUser({ email: `lockout-expired-${Date.now()}@test.local` });
      const failures = async () => {
        const [row] = await sql<{ count: number }[]>`SELECT failed_login_attempts AS count FROM user_credentials WHERE user_id = ${user.userId}`;
        return row?.count;
      };

      try {
        await sql`UPDATE user_credentials SET failed_login_attempts = 5, locked_until = NOW() - INTERVAL '1 minute' WHERE user_id = ${user.userId}`;
        await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: 'WrongPass99!' } });
        expect(await failures()).toBe(1);

        await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: user.password } });
        await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { userId: user.userId, code: await get2FACode(user.userId) } });
        expect(await failures()).toBe(0);
      } finally {
        await deleteTestUser(user.userId);
      }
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

    it('should skip 2FA and start a session when device is trusted', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: {
          email: trustedUser.email,
          password: trustedUser.password,
          deviceFingerprint,
        } });

      expect(res.statusCode).toBe(200);
      expect(res.json().requiresVerification).toBeUndefined();
      expect(res.json()).toMatchObject({ user: { id: trustedUser.userId }, role: 'admin' });
      expect(extractCookie(res.headers, 'session')).toBeDefined();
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

    it('should verify valid 2FA code and start a session', async () => {
      // Login to trigger 2FA
      const loginRes = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: user.password } });
      expect(loginRes.statusCode).toBe(200);

      // Pull code from DB
      const code = await get2FACode(user.userId);
      expect(code).not.toBeNull();

      // Verify code
      const verifyRes = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { userId: user.userId, code } });

      expect(verifyRes.statusCode).toBe(200);
      expect(verifyRes.json()).toMatchObject({ user: { id: user.userId }, role: 'admin' });
      expect(verifyRes.cookies).toContainEqual(expect.objectContaining({ name: 'session', httpOnly: true, sameSite: 'Strict' }));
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
// SESSION
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('Session cookie', () => {
  let user: SeededUser;

  beforeAll(async () => {
    user = await seedTestUser({ email: `session-${Date.now()}@test.local` });
  });

  afterAll(async () => {
    await deleteTestUser(user.userId);
  });

  it('returns who is signed in with their current role without re-querying the session', async () => {
    const session = await createTestSession(user.userId);
    const authLookup = vi.spyOn(sessions, 'authenticateSession');
    const directLookup = vi.spyOn(sessions, 'getSession');

    try {
      const res = await app.inject({ method: 'GET', url: '/api/auth/me', cookies: { session } });

      expect(res.statusCode).toBe(200);
      expect(authLookup).toHaveBeenCalledTimes(1);
      expect(directLookup).not.toHaveBeenCalled();
      expect(res.json()).toEqual({
        user: { id: user.userId, firstName: expect.any(String), lastName: expect.any(String), email: user.email },
        role: 'admin',
      });
    } finally {
      authLookup.mockRestore();
      directLookup.mockRestore();
    }
  });

  it('rejects requests without a session or with an unknown one, clearing only a rejected cookie', async () => {
    const missing = await app.inject({ method: 'GET', url: '/api/auth/me' });
    const unknown = await app.inject({ method: 'GET', url: '/api/auth/me', cookies: { session: 'unknown-token' } });

    expect([missing.statusCode, unknown.statusCode]).toEqual([401, 401]);
    expect(missing.cookies).toEqual([]);
    expect(unknown.cookies).toEqual([
      expect.objectContaining({ name: 'session', value: '', path: '/', httpOnly: true, sameSite: 'Strict' }),
    ]);
  });

  it('keeps the session cookie when session lookup fails transiently', async () => {
    const session = await createTestSession(user.userId);
    const failure = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
    const lookup = vi.spyOn(sessions, 'authenticateSession').mockRejectedValueOnce(failure);

    try {
      const res = await app.inject({ method: 'GET', url: '/api/auth/me', cookies: { session } });

      expect(res.statusCode).toBe(503);
      expect(res.cookies).toEqual([]);
    } finally {
      lookup.mockRestore();
    }
  });

  it.each([
    ['active', 200],
    ['inactive', 403],
    ['invited', 403],
    ['missing', 403],
  ] as const)('checks current %s credentials for an existing session', async (status, expectedStatus) => {
    const user = await seedTestUser({ role: 'staff' });

    try {
      const token = await createTestSession(user.userId);

      if (status === 'missing') {
        await sql`DELETE FROM user_credentials WHERE user_id = ${user.userId}`;
      } else {
        await sql`UPDATE user_credentials SET status = ${status} WHERE user_id = ${user.userId}`;
      }

      const response = await app.inject({ method: 'GET', url: '/api/youth', cookies: { session: token } });

      expect(response.statusCode).toBe(expectedStatus);
      if (expectedStatus === 403) {
        expect(response.json().error).toBe('Account is inactive');
      }
    } finally {
      await deleteTestUser(user.userId);
    }
  });

  it('rejects an expired session', async () => {
    const user = await seedTestUser({ role: 'staff' });

    try {
      const token = await createTestSession(user.userId);
      await sql`UPDATE user_sessions SET expires_at = NOW() - INTERVAL '1 minute' WHERE user_id = ${user.userId}`;

      const response = await app.inject({ method: 'GET', url: '/api/youth', cookies: { session: token } });

      expect(response.statusCode).toBe(401);
      expect(response.json().error).toMatch(/expired/i);
    } finally {
      await deleteTestUser(user.userId);
    }
  });

  it('applies a role change on the next request', async () => {
    const changing = await seedTestUser({ email: `session-role-${Date.now()}@test.local` });

    try {
      const session = await createTestSession(changing.userId);
      await sql`UPDATE users SET role_id = (SELECT id FROM user_roles WHERE name = 'youth') WHERE id = ${changing.userId}`;

      const res = await app.inject({ method: 'GET', url: '/api/accounts', cookies: { session } });

      expect(res.statusCode).toBe(403);
    } finally {
      await deleteTestUser(changing.userId);
    }
  });

  it('renews an active session after 15 minutes', async () => {
    const session = await createTestSession(user.userId);
    const checkSession = () => app.inject({ method: 'GET', url: '/api/auth/me', cookies: { session } });

    await sql`UPDATE user_sessions SET expires_at = NOW() + INTERVAL '7 hours 46 minutes' WHERE user_id = ${user.userId}`;
    const recent = await checkSession();
    expect(recent.statusCode).toBe(200);
    expect(extractCookie(recent.headers, 'session')).toBeUndefined();

    await sql`UPDATE user_sessions SET expires_at = NOW() + INTERVAL '7 hours 45 minutes' WHERE user_id = ${user.userId}`;
    const renewed = await checkSession();
    expect(renewed.statusCode).toBe(200);
    expect(extractCookie(renewed.headers, 'session')).toBe(session);

    const [extended] = await sql<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM user_sessions
      WHERE user_id = ${user.userId} AND expires_at > NOW() + INTERVAL '7 hours 59 minutes'
    `;
    expect(extended?.count).toBe(1);
  });

  it('rejects requests sent from another site', async () => {
    const session = await createTestSession(user.userId);

    const res = await app.inject({ method: 'POST', url: '/api/auth/logout', cookies: { session }, headers: { origin: 'https://other-site.example' } });
    expect(res.statusCode).toBe(403);

    const stillSignedIn = await app.inject({ method: 'GET', url: '/api/auth/me', cookies: { session } });
    expect(stillSignedIn.statusCode).toBe(200);
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// LOGOUT
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('POST /api/auth/logout', () => {
  it('should succeed and clear the cookie even when nobody is signed in', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/logout' });
    expect(res.statusCode).toBe(200);
    expect(res.json().message).toMatch(/logged out/i);
    expect(res.cookies).toEqual([
      expect.objectContaining({ name: 'session', value: '', path: '/', httpOnly: true, sameSite: 'Strict' }),
    ]);
  });

  it('should succeed when the session has already ended', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/logout', cookies: { session: 'unknown-token' } });
    expect(res.statusCode).toBe(200);
  });

  it.each([
    ['database availability', Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }), 503],
    ['unexpected persistence', new Error('Session deletion failed'), 500],
  ])('reports %s failure and keeps the cookie so logout can be retried', async (_label, failure, status) => {
    const deletion = vi.spyOn(sessions, 'deleteSession').mockRejectedValueOnce(failure);

    try {
      const response = await app.inject({ method: 'POST', url: '/api/auth/logout', cookies: { session: 'any-token' }, headers: { 'x-request-id': 'logout-failure' } });

      expect(response.statusCode).toBe(status);
      expect(response.json()).toMatchObject({ error: expect.any(String), requestId: 'logout-failure' });
      expect(response.json().message).toBeUndefined();
      expect(response.cookies).toEqual([]);
    } finally {
      deletion.mockRestore();
    }
  });

  it('should end only the session that logged out', async () => {
    const user = await seedTestUser({ email: `logout-${Date.now()}@test.local` });

    try {
      const loggedOut = await createTestSession(user.userId);
      const otherDevice = await createTestSession(user.userId);

      const logoutRes = await app.inject({ method: 'POST', url: '/api/auth/logout', cookies: { session: loggedOut } });
      expect(logoutRes.statusCode).toBe(200);

      const ended = await app.inject({ method: 'GET', url: '/api/accounts', cookies: { session: loggedOut } });
      const active = await app.inject({ method: 'GET', url: '/api/accounts', cookies: { session: otherDevice } });
      expect([ended.statusCode, active.statusCode]).toEqual([401, 200]);
    } finally {
      await deleteTestUser(user.userId);
    }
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

  it('should reject missing email', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/forgot-password', payload: {} });
    expect(res.statusCode).toBe(400);
  });

  it('should reject invalid email format', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/forgot-password', payload: { email: 'not-an-email' } });
    expect(res.statusCode).toBe(400);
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

  it('should stop emailing an account after three requests in an hour without saying so', async () => {
    const limited = await seedTestUser({ email: `forgot-limit-${Date.now()}@test.local` });

    try {
      for (let i = 0; i < 4; i++) {
        const res = await app.inject({ method: 'POST', url: '/api/auth/forgot-password', payload: { email: limited.email } });
        expect(res.statusCode).toBe(200);
      }

      const tokens = await sql`SELECT id FROM user_password_reset_tokens WHERE user_id = ${limited.userId}`;
      expect(tokens).toHaveLength(3);
    } finally {
      await deleteTestUser(limited.userId);
    }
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

    it('should reset password, end existing sessions, and accept only the new password', async () => {
      const session = await createTestSession(user.userId);
      const rawToken = await insertResetToken(user.userId);
      const newPassword = 'BrandNewPass456!';

      const resetRes = await app.inject({ method: 'POST', url: '/api/auth/reset-password', payload: { token: rawToken, newPassword } });
      expect(resetRes.statusCode).toBe(200);
      expect(resetRes.json().message).toMatch(/password reset successful/i);

      const endedSession = await app.inject({ method: 'GET', url: '/api/auth/me', cookies: { session } });
      expect(endedSession.statusCode).toBe(401);

      // Login with new password — should work
      const loginRes = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: newPassword } });
      expect(loginRes.statusCode).toBe(200);
      expect(loginRes.json().requiresVerification).toBe(true);

      // Login with old password — should fail
      const oldLoginRes = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: user.password } });
      expect(oldLoginRes.statusCode).toBe(401);
    });

    it('should reject a 2FA code sent before the reset', async () => {
      const pending = await seedTestUser({ email: `reset-code-${Date.now()}@test.local` });

      try {
        await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: pending.email, password: pending.password } });
        const code = await get2FACode(pending.userId);
        expect(code).not.toBeNull();

        const token = await insertResetToken(pending.userId);
        const resetRes = await app.inject({ method: 'POST', url: '/api/auth/reset-password', payload: { token, newPassword: 'BrandNewPass456!' } });
        expect(resetRes.statusCode).toBe(200);

        const res = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { userId: pending.userId, code } });
        expect(res.statusCode).toBe(401);
      } finally {
        await deleteTestUser(pending.userId);
      }
    });

    it.each([
      ['a trusted device', true],
      ['a device that needs a code', false],
    ])('should reject a login from %s when the reset lands after its password check', async (_label, trusted) => {
      const { user: racing, deviceFingerprint } = await seedTrustedDeviceUser('reset-race');
      const token = await insertResetToken(racing.userId);
      const compare = vi.spyOn(bcrypt, 'compare').mockImplementationOnce(async () => {
        const resetRes = await app.inject({ method: 'POST', url: '/api/auth/reset-password', payload: { token, newPassword: 'BrandNewPass456!' } });
        expect(resetRes.statusCode).toBe(200);
        return true;
      });

      try {
        const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: {
          email: racing.email,
          password: racing.password,
          ...(trusted && { deviceFingerprint }),
        } });

        expect(res.statusCode).toBe(401);
        expect(extractCookie(res.headers, 'session')).toBeUndefined();
        expect(await get2FACode(racing.userId)).toBeNull();
        expect(await sql`SELECT id FROM user_sessions WHERE user_id = ${racing.userId}`).toHaveLength(0);
      } finally {
        compare.mockRestore();
        await deleteTestUser(racing.userId);
      }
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

/**
 * Lists the routes that refuse a signed-in user because of their role.
 * @example await refusedRoutes(staffId) // ['DELETE /api/accounts/:id', …]
 */
async function refusedRoutes(userId: string) {
  const responses = await requestEveryRoute(await createTestSession(userId));
  return responses.filter(({ error }) => error === 'Your role does not have access').map(({ route }) => route);
}

/**
 * Requests every API route with placeholder IDs and no body, so allowed requests change nothing.
 * @param session - Session cookie value, which skips the public routes because one of them signs out; omit to request all of them signed out.
 * @example (await requestEveryRoute())[0] // { route: 'DELETE /api/accounts/:id', statusCode: 401, error: '…' }
 */
async function requestEveryRoute(session?: string) {
  await app.ready();
  const responses = [];

  for (const { method, url } of apiRoutes) {
    const route = `${method} ${url}`;
    if (session && PUBLIC_ROUTES.includes(route)) continue;

    const response = await app.inject({
      method: method as InjectOptions['method'],
      url: url.replace(/:\w+/g, '00000000-0000-4000-8000-000000000000'),
      cookies: session ? { session } : {},
    });
    const error = response.statusCode >= 400 ? response.json<{ error: string }>().error : undefined;
    responses.push({ route, statusCode: response.statusCode, error });
  }

  return responses.sort((a, b) => (a.route < b.route ? -1 : 1));
}
