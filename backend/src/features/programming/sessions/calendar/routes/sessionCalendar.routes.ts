import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAccess } from '../../../../../common/http/authHooks.ts';
import { sessionCalendarQuerySchema } from '../contracts/sessionCalendar.schemas.ts';
import { getSessionCalendarData } from '../services/sessionCalendar.service.ts';

/** Registers the Sessions calendar route inside the Sessions plugin. */
const sessionCalendarRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/calendar', {
    preValidation: [authenticate, requireAccess('staff'), app.limits.general],
    schema: sessionCalendarQuerySchema,
  }, request => getSessionCalendarData(request.user, request.query));
};

export default sessionCalendarRoutes;
