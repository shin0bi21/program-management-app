import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { programAccessRouteGuard } from '../../../../../common/policies/program.policies.ts';
import { programOverviewSchema } from '../contracts/programDashboard.schemas.ts';
import { getProgramOverview } from '../services/programDashboard.service.ts';

/** Registers the selected program's overview route inside the Programs plugin. */
const programDashboardRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/:programId/overview', {
    preValidation: [authenticate, requirePermission('read:programs'), app.limits.general],
    preHandler: programAccessRouteGuard,
    schema: programOverviewSchema,
  }, request => getProgramOverview(request.user, request.params.programId));
};

export default programDashboardRoutes;
