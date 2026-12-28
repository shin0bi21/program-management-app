import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { taskTableQuerySchema } from '../contracts/taskTable.schemas.ts';
import { getTaskTableData } from '../services/taskTable.service.ts';

/** Registers the paginated Tasks table route inside the Tasks plugin. */
const taskTableRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/', {
    preValidation: [authenticate, requirePermission('read:tasks'), app.limits.general],
    schema: taskTableQuerySchema,
  }, request => getTaskTableData(request.user, request.query));
};

export default taskTableRoutes;
