import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { hoursOverviewGuard } from '../../common/policies/hours.policies.ts';
import { hoursCycleSummaryQuerySchema, hoursPayPeriodQuerySchema } from '../contracts/hoursDashboard.schemas.ts';
import { getHoursCycleSummaryData, getHoursPayPeriodData } from '../services/hoursDashboard.service.ts';

/** Registers pay-period and cycle summary routes inside the Hours plugin. */
const hoursDashboardRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:hours'), app.limits.general];

  app.get('/pay-period', { preValidation: read, preHandler: hoursOverviewGuard, schema: hoursPayPeriodQuerySchema }, request => (
    getHoursPayPeriodData(request.query)
  ));
  app.get('/cycle-summary', { preValidation: read, preHandler: hoursOverviewGuard, schema: hoursCycleSummaryQuerySchema }, request => (
    getHoursCycleSummaryData(request.query)
  ));
};

export default hoursDashboardRoutes;
