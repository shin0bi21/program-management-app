import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '../types/auth.ts';
import { handleError } from './errorHandler.ts';

const GENERAL_LIMIT = 300;

let app: FastifyInstance;

beforeEach(async () => {
  // The limiters read NODE_ENV when first imported and are off in tests, so load them as production does.
  vi.stubEnv('NODE_ENV', 'production');
  const { registerRateLimits } = await import('./rateLimits.ts');

  app = Fastify();
  app.setErrorHandler(handleError);
  app.decorateRequest('user', null as never);
  // Stands in for `authenticate`, which attaches the user before the limiter runs.
  app.addHook('onRequest', async request => {
    const userId = request.headers['x-test-user'];
    if (typeof userId === 'string') request.user = { userId } as SessionUser;
  });
  registerRateLimits(app);
  app.register(async routes => {
    routes.get('/', { preValidation: [routes.limits.general] }, async () => ({ ok: true }));
  });
  await app.ready();
});

afterEach(async () => {
  await app.close();
  vi.unstubAllEnvs();
});

describe('general limiter', () => {
  it('counts each signed-in user separately on a shared IP', async () => {
    await useFullLimit({ userId: 'user-1' });

    expect((await send({ userId: 'user-1' })).statusCode).toBe(429);
    expect((await send({ userId: 'user-2' })).statusCode).toBe(200);
  });

  it('counts signed-out requests together per IP and rejects the excess with a 429', async () => {
    await useFullLimit({ ip: '10.0.0.1' });

    const rejected = await send({ ip: '10.0.0.1' });
    expect(rejected.statusCode).toBe(429);
    expect(rejected.json()).toMatchObject({ error: 'Too many requests, please try again later.' });
    expect((await send({ ip: '10.0.0.2' })).statusCode).toBe(200);
  });
});

interface Caller {
  /** Signed-in account; omitted for a signed-out request. */
  userId?: string;
  ip?: string;
}

/** Sends one request as the caller. @example send({ userId: 'user-1' }) */
function send({ userId, ip = '10.0.0.1' }: Caller) {
  return app.inject({
    method: 'GET',
    url: '/',
    remoteAddress: ip,
    headers: userId ? { 'x-test-user': userId } : {},
  });
}

/** Sends every request the caller's limit allows, expecting each to succeed. @example useFullLimit({ ip: '10.0.0.1' }) */
async function useFullLimit(caller: Caller) {
  for (let count = 0; count < GENERAL_LIMIT; count += 1) {
    expect((await send(caller)).statusCode).toBe(200);
  }
}
