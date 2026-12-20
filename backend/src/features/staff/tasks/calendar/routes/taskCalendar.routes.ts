import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { taskCalendarQuerySchema } from '../contracts/taskCalendar.schemas.ts';
import { getTaskCalendarData } from '../services/taskCalendar.service.ts';

/** Registers the Tasks calendar read. */
const taskCalendarRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/calendar', {
    preValidation: [authenticate, requirePermission('read:tasks'), app.limits.general],
    schema: taskCalendarQuerySchema,
  }, request => getTaskCalendarData(request.user, request.query));
};

export default taskCalendarRoutes;
