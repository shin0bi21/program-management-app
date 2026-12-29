import type { FastifyInstance, preValidationAsyncHookHandler } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { TooManyRequestsError } from '../errors.ts';

/**
 * Request limiters shared by the routes that use them; each keeps its own counters.
 * Requests count per user once `authenticate` has run, and per IP otherwise.
 */
interface RateLimits {
  /** 300 requests per 5 minutes for ordinary API traffic, including the public homepage. */
  general: preValidationAsyncHookHandler;
  /**
   * 25 requests per 15 minutes for sign-in and verification codes. People in one office share an IP, so this only
   * stops one source trying many accounts; the lockout in `auth.service.ts` limits guesses per account.
   */
  auth: preValidationAsyncHookHandler;
  /** 5 requests per 15 minutes for public submissions. */
  strict: preValidationAsyncHookHandler;
  /**
   * 20 requests per hour for password resets and invitation links, which people may open on shared Wi-Fi;
   * `auth.service.ts` limits reset emails per account.
   */
  passwordReset: preValidationAsyncHookHandler;
}

declare module 'fastify' {
  interface FastifyInstance {
    limits: RateLimits;
  }
}

// Tests bypass every limiter. Development bypasses only the shared general
// limiter so normal page reloads and hot-module updates cannot exhaust it.
const skipAllRateLimiting = process.env.NODE_ENV === 'test';
const skipGeneralRateLimiting = skipAllRateLimiting || process.env.NODE_ENV === 'development';

/**
 * Registers the rate-limit plugin without a global limit and decorates the app with the shared limiters
 * once it loads, before any later-registered route plugin.
 * Limiters run as route `preValidation` hooks after authentication and permission checks.
 * Exceeded limits throw `TooManyRequestsError` so the global handler owns the 429 response.
 * @example registerRateLimits(app); app.get('/', { preValidation: [app.limits.general] }, handler);
 */
export function registerRateLimits(app: FastifyInstance): void {
  app.register(rateLimit, { global: false, enableDraftSpec: true });
  app.after(() => decorateLimits(app));
}

/**
 * Creates the four limiters once so every route using one shares its per-user or per-IP counter.
 * @example decorateLimits(app); app.limits.general // 300 requests per 5 minutes
 */
function decorateLimits(app: FastifyInstance): void {
  const limiter = (max: number, timeWindow: number, skip: boolean, message: string) => app.rateLimit({
    max,
    timeWindow,
    // Signed-in people in one office share an IP, so count each user separately.
    keyGenerator: request => request.user?.userId ?? request.ip,
    allowList: () => skip,
    errorResponseBuilder: () => new TooManyRequestsError(message),
  }) as preValidationAsyncHookHandler;

  app.decorate('limits', {
    general: limiter(300, 5 * 60 * 1000, skipGeneralRateLimiting, 'Too many requests, please try again later.'),
    auth: limiter(25, 15 * 60 * 1000, skipAllRateLimiting, 'Too many authentication attempts, please try again later.'),
    strict: limiter(5, 15 * 60 * 1000, skipAllRateLimiting, 'Too many requests for this operation, please try again later.'),
    passwordReset: limiter(20, 60 * 60 * 1000, skipAllRateLimiting, 'Too many password reset attempts, please try again in an hour.'),
  } satisfies RateLimits);
}
