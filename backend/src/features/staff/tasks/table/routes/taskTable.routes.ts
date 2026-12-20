import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { taskListQuerySchema } from '../contracts/taskTable.schemas.ts';
import { getTaskTableData } from '../services/taskTable.service.ts';

/** Registers the paginated Tasks table read. */
const taskTableRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/list', {
    preValidation: [authenticate, requirePermission('read:tasks'), app.limits.general],
    schema: taskListQuerySchema,
  }, request => getTaskTableData(request.user, request.query));
};

export default taskTableRoutes;
