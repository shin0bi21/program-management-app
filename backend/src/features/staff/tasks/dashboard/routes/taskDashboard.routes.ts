import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { assignedTaskQuerySchema } from '../contracts/taskDashboard.schemas.ts';
import { getAssignedTasks } from '../services/taskDashboard.service.ts';

/** Registers the dashboard's open-task read at the Tasks prefix. */
const taskDashboardRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/', {
    preValidation: [authenticate, requirePermission('read:tasks'), app.limits.general],
    schema: assignedTaskQuerySchema,
  }, request => getAssignedTasks(request.user, request.query));
};

export default taskDashboardRoutes;
