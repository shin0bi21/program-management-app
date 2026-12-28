import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import { youthTableQuerySchema } from '../contracts/youthTable.schemas.ts';
import { getYouthTableData } from '../services/youthTable.service.ts';

/** Registers the paginated Youth table route inside the Youth plugin. */
const youthTableRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/', {
    preValidation: [authenticate, requirePermission('read:youth_profiles'), app.limits.general],
    schema: youthTableQuerySchema,
  }, request => getYouthTableData(request.query));
};

export default youthTableRoutes;
