import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAccess } from '../../../../../common/http/authHooks.ts';
import { hoursCycleSummaryQuerySchema, hoursPayPeriodQuerySchema } from '../contracts/hoursDashboard.schemas.ts';
import { getHoursCycleSummaryData, getHoursPayPeriodData } from '../services/hoursDashboard.service.ts';

/** Registers pay-period and cycle summary routes inside the Hours plugin. */
const hoursDashboardRoutes: FastifyPluginAsyncZod = async app => {
  const staff = [authenticate, requireAccess('staff'), app.limits.general];

  app.get('/pay-period', { preValidation: staff, schema: hoursPayPeriodQuerySchema }, request => (
    getHoursPayPeriodData(request.user, request.query)
  ));
  app.get('/cycle-summary', { preValidation: staff, schema: hoursCycleSummaryQuerySchema }, request => (
    getHoursCycleSummaryData(request.user, request.query)
  ));
};

export default hoursDashboardRoutes;
