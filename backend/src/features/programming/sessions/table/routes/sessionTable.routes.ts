import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAccess } from '../../../../../common/http/authHooks.ts';
import { sessionTableQuerySchema } from '../contracts/sessionTable.schemas.ts';
import { getSessionTableData } from '../services/sessionTable.service.ts';

/** Registers the paginated Sessions table route inside the Sessions plugin. */
const sessionTableRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/', {
    preValidation: [authenticate, requireAccess('staff'), app.limits.general],
    schema: sessionTableQuerySchema,
  }, request => getSessionTableData(request.user, request.query));
};

export default sessionTableRoutes;
