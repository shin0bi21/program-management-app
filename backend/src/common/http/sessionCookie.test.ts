import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('sessionCookie', () => {
  it('uses the __Host- prefix with Secure, Path=/, and no Domain in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { SESSION_COOKIE, setSessionCookie, clearSessionCookie } = await import('./sessionCookie.ts');

    expect(SESSION_COOKIE).toBe('__Host-session');

    const app = Fastify();
    await app.register(cookie);
    app.get('/set', async (_request, reply) => {
      setSessionCookie(reply, 'prod-token');
      return { ok: true };
    });
    app.get('/clear', async (_request, reply) => {
      clearSessionCookie(reply);
      return { ok: true };
    });

    try {
      const setResponse = await app.inject({ method: 'GET', url: '/set' });
      expect(setResponse.cookies).toEqual([
        expect.objectContaining({
          name: '__Host-session',
          value: 'prod-token',
          path: '/',
          httpOnly: true,
          secure: true,
          sameSite: 'Strict',
        }),
      ]);
      expect(setResponse.cookies[0]?.domain).toBeUndefined();

      const clearResponse = await app.inject({ method: 'GET', url: '/clear' });
      expect(clearResponse.cookies).toEqual([
        expect.objectContaining({
          name: '__Host-session',
          value: '',
          path: '/',
          httpOnly: true,
          secure: true,
          sameSite: 'Strict',
        }),
      ]);
    } finally {
      await app.close();
    }
  });

  it('uses an unprefixed non-Secure cookie outside production so local HTTP works', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    const { SESSION_COOKIE, setSessionCookie } = await import('./sessionCookie.ts');

    expect(SESSION_COOKIE).toBe('session');

    const app = Fastify();
    await app.register(cookie);
    app.get('/set', async (_request, reply) => {
      setSessionCookie(reply, 'dev-token');
      return { ok: true };
    });

    try {
      const response = await app.inject({ method: 'GET', url: '/set' });
      expect(response.cookies).toEqual([
        expect.objectContaining({
          name: 'session',
          value: 'dev-token',
          path: '/',
          httpOnly: true,
          sameSite: 'Strict',
        }),
      ]);
      expect(response.cookies[0]?.secure).toBeFalsy();
    } finally {
      await app.close();
    }
  });
});
