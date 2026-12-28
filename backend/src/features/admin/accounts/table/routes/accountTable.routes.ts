import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { accountTableQuerySchema } from '../contracts/accountTable.schemas.ts';
import { getAccountTableData } from '../services/accountTable.service.ts';

/** Registers the paginated Accounts table route inside the Accounts plugin. */
const accountTableRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/', {
    preValidation: [authenticate, requirePermission('read:accounts'), app.limits.general],
    schema: accountTableQuerySchema,
  }, request => getAccountTableData(request.user, request.query));
};

export default accountTableRoutes;
