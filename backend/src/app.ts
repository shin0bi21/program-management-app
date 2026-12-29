import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import { checkConnection } from './common/db/client.ts';
import { ForbiddenError, NotFoundError } from './common/errors.ts';
import { handleError } from './common/http/errorHandler.ts';
import { registerRateLimits } from './common/http/rateLimits.ts';
import authRoutes from './features/auth/routes/auth.routes.ts';
import homepageRoutes from './features/homepage/common/routes/homepage.routes.ts';
import publicHomepageRoutes from './features/homepage/common/routes/publicHomepage.routes.ts';
import leadRoutes from './features/outreach/leads/common/routes/lead.routes.ts';
import programRoutes from './features/programming/programs/common/routes/program.routes.ts';
import sessionRoutes from './features/programming/sessions/common/routes/session.routes.ts';
import referenceDataRoutes from './common/referenceData/routes/referenceData.routes.ts';
import accountRoutes from './features/admin/accounts/common/routes/account.routes.ts';
import preferenceRoutes from './features/settings/preferences/common/routes/preference.routes.ts';
import hoursRoutes from './features/staff/hours/common/routes/hours.routes.ts';
import taskRoutes from './features/staff/tasks/common/routes/task.routes.ts';
import schoolRoutes from './features/youth/schools/routes/school.routes.ts';
import youthRoutes from './features/youth/common/routes/youth.routes.ts';

const REQUEST_ID = /^[\w-]{1,128}$/;
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
const allowedOrigins = new Set([frontendUrl, 'http://localhost:5173']);

/**
 * Builds the API with its global plugins, routes, not-found handler, and error handler, without listening.
 * Plugins load on `ready()`, `listen()`, or the first `inject()`.
 * Every response echoes `X-Request-ID`: a valid incoming ID (1–128 letters, digits, `-`, `_`) or a new UUID.
 * @example const app = buildApp(); await app.inject({ method: 'GET', url: '/health' });
 */
export function buildApp() {
  const server = Fastify({
    logger: false,
    // Trust exactly one proxy hop (nginx); Fastify's numeric `trustProxy` is not typed, so use a hop predicate.
    trustProxy: (_address, hop) => hop < 1,
    bodyLimit: 20 * 1024,
    requestIdHeader: false,
    genReqId: request => {
      const incoming = request.headers['x-request-id'];
      return typeof incoming === 'string' && REQUEST_ID.test(incoming) ? incoming : randomUUID();
    },
    routerOptions: { caseSensitive: false, ignoreTrailingSlash: true },
  });

  server.setValidatorCompiler(validatorCompiler);
  server.setSerializerCompiler(serializerCompiler);
  server.setErrorHandler(handleError);
  server.setNotFoundHandler(() => {
    throw new NotFoundError('Not found');
  });

  server.decorateRequest('user', null as never);
  server.decorateRequest('session', null as never);
  server.addHook('onRequest', async (request, reply) => {
    reply.header('X-Request-ID', request.id);
  });

  server.register(helmet, { contentSecurityPolicy: false, crossOriginEmbedderPolicy: false });
  server.register(cors, {
    // Browsers send Origin on every cross-site write, so this also stops other sites using the session cookie (CSRF).
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.has(origin)) callback(null, true);
      else callback(new ForbiddenError('Not allowed by CORS'), false);
    },
    // Required for cross-origin preflights (e.g. local dev on different ports); @fastify/cors defaults to GET, HEAD, POST.
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
  });
  server.register(cookie);
  server.register(multipart);
  registerRateLimits(server);

  // Routes infer request types from their Zod schemas.
  const app = server.withTypeProvider<ZodTypeProvider>();

  // Health check: reports database connectivity for monitoring and deployment probes.
  app.get('/health', async (_request, reply) => {
    const dbOk = await checkConnection();
    return reply.code(dbOk ? 200 : 503).send({
      status: dbOk ? 'ok' : 'degraded',
      db: dbOk ? 'connected' : 'unavailable',
    });
  });

  app.register(authRoutes, { prefix: '/api/auth' });
  app.register(publicHomepageRoutes, { prefix: '/api/public' });
  app.register(leadRoutes, { prefix: '/api/leads' });
  app.register(accountRoutes, { prefix: '/api/accounts' });
  app.register(youthRoutes, { prefix: '/api/youth' });
  app.register(schoolRoutes, { prefix: '/api/schools' });
  app.register(programRoutes, { prefix: '/api/programs' });
  app.register(sessionRoutes, { prefix: '/api/sessions' });
  app.register(homepageRoutes, { prefix: '/api/homepage' });
  app.register(preferenceRoutes, { prefix: '/api/preferences' });
  app.register(hoursRoutes, { prefix: '/api/hours' });
  app.register(taskRoutes, { prefix: '/api/tasks' });
  app.register(referenceDataRoutes, { prefix: '/api/reference-data' });

  return app;
}

export type App = ReturnType<typeof buildApp>;
