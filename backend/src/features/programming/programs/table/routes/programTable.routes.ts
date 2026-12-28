import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { programTableQuerySchema } from '../contracts/programTable.schemas.ts';
import { getProgramTableData } from '../services/programTable.service.ts';

/** Registers the paginated Programs table route inside the Programs plugin. */
const programTableRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/', {
    preValidation: [authenticate, requirePermission('read:programs'), app.limits.general],
    schema: programTableQuerySchema,
  }, request => getProgramTableData(request.user, request.query));
};

export default programTableRoutes;
