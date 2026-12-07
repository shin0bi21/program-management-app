import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks';
import { deleteHours, getHoursReferenceData, setHours } from '../services/hoursService';
import { getHoursCalendarData } from '../services/calendar/hoursCalendarService';
import { getHoursSessions } from '../services/modal/hoursModalService';
import { getHoursCycleSummaryData, getHoursPayPeriodData } from '../services/dashboard/hoursDashboardService';
import { getHoursTableData } from '../services/table/hoursTableService';
import {
  createHoursSchema,
  editHoursSchema,
  hoursCalendarQuerySchema,
  hoursCycleSummaryQuerySchema,
  hoursParamsSchema,
  hoursPayPeriodQuerySchema,
  hoursSessionQuerySchema,
  hoursTableQuerySchema,
} from '../hours.schemas';
import { hoursBodyStaffGuard, hoursOverviewGuard, hoursQueryStaffGuard } from '../policies/hours.policies';

/**
 * Hours calendar, table, dashboards, session lookup, and entry writes under `/api/hours`.
 * PATCH preserves omitted fields and returns 404 when the entry is missing.
 * @example await app.register(hoursRoutes, { prefix: '/api/hours' });
 */
const hoursRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:hours'), app.limits.general];
  const write = [authenticate, requirePermission('write:hours'), app.limits.general];

  app.get('/calendar', { preValidation: read, schema: hoursCalendarQuerySchema }, request => (
    getHoursCalendarData(request.user, request.query)
  ));
  app.get('/table', { preValidation: read, schema: hoursTableQuerySchema }, request => getHoursTableData(request.user, request.query));
  app.get('/reference-data', { preValidation: read }, async () => getHoursReferenceData());
  app.get('/pay-period', { preValidation: read, preHandler: hoursOverviewGuard, schema: hoursPayPeriodQuerySchema }, request => (
    getHoursPayPeriodData(request.query)
  ));
  app.get('/cycle-summary', { preValidation: read, preHandler: hoursOverviewGuard, schema: hoursCycleSummaryQuerySchema }, request => (
    getHoursCycleSummaryData(request.query)
  ));
  app.get('/sessions', { preValidation: write, preHandler: hoursQueryStaffGuard, schema: hoursSessionQuerySchema }, request => (
    getHoursSessions(request.query)
  ));

  app.post('/', { preValidation: write, preHandler: hoursBodyStaffGuard, schema: createHoursSchema }, async (request, reply) => (
    reply.code(201).send(await setHours(request.body, request.user))
  ));
  app.patch('/:id', { preValidation: write, preHandler: hoursBodyStaffGuard, schema: editHoursSchema }, request => (
    setHours({ ...request.body, id: request.params.id }, request.user)
  ));
  app.delete('/:id', { preValidation: write, schema: hoursParamsSchema }, request => deleteHours(request.params.id, request.user));
};

export default hoursRoutes;
