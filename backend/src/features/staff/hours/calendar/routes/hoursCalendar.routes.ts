import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { hoursCalendarQuerySchema } from '../contracts/hoursCalendar.schemas.ts';
import { getHoursCalendarData } from '../services/hoursCalendar.service.ts';

/** Registers the Hours calendar collection route inside the Hours plugin. */
const hoursCalendarRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/calendar', {
    preValidation: [authenticate, requirePermission('read:hours'), app.limits.general],
    schema: hoursCalendarQuerySchema,
  }, request => getHoursCalendarData(request.user, request.query));
};

export default hoursCalendarRoutes;
