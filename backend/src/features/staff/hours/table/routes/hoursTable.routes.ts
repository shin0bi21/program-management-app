import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { hoursTableQuerySchema } from '../contracts/hoursTable.schemas.ts';
import { getHoursTableData } from '../services/hoursTable.service.ts';

/** Registers the paginated Hours table route inside the Hours plugin. */
const hoursTableRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/table', {
    preValidation: [authenticate, requirePermission('read:hours'), app.limits.general],
    schema: hoursTableQuerySchema,
  }, request => getHoursTableData(request.user, request.query));
};

export default hoursTableRoutes;
