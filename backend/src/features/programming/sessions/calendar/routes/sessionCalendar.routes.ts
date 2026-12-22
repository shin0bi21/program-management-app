import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { sessionCalendarQuerySchema } from '../contracts/sessionCalendar.schemas.ts';
import { getSessionCalendarData } from '../services/sessionCalendar.service.ts';

/** Registers the Sessions calendar route inside the Sessions plugin. */
const sessionCalendarRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/calendar', {
    preValidation: [authenticate, requirePermission('read:sessions'), app.limits.general],
    schema: sessionCalendarQuerySchema,
  }, request => getSessionCalendarData(request.user, request.query));
};

export default sessionCalendarRoutes;
