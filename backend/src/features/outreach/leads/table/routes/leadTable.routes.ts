import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAccess } from '../../../../../common/http/authHooks.ts';
import { leadTableQuerySchema } from '../contracts/leadTable.schemas.ts';
import { getLeadTableData } from '../services/leadTable.service.ts';

/** Registers the paginated Leads table route inside the Leads plugin. */
const leadTableRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/', {
    preValidation: [authenticate, requireAccess('staff'), app.limits.general],
    schema: leadTableQuerySchema,
  }, request => getLeadTableData(request.query));
};

export default leadTableRoutes;
