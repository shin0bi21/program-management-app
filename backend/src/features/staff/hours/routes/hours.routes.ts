import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import { deleteHours, getHoursReferenceData, setHours } from '../services/hoursService.ts';
import { getHoursCalendarData } from '../services/calendar/hoursCalendarService.ts';
import { getHoursSessions } from '../services/modal/hoursModalService.ts';
import { getHoursCycleSummaryData, getHoursPayPeriodData } from '../services/dashboard/hoursDashboardService.ts';
import { getHoursTableData } from '../services/table/hoursTableService.ts';
import {
  createHoursSchema,
  editHoursSchema,
  hoursCalendarQuerySchema,
  hoursCycleSummaryQuerySchema,
  hoursParamsSchema,
  hoursPayPeriodQuerySchema,
  hoursReferenceDataSchema,
  hoursSessionQuerySchema,
  hoursTableQuerySchema,
} from '../../../../contracts/staff/hours/hours.schemas.ts';
import { hoursBodyStaffGuard, hoursOverviewGuard, hoursQueryStaffGuard } from '../policies/hours.policies.ts';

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
  app.get('/reference-data', { preValidation: read, schema: hoursReferenceDataSchema }, async () => getHoursReferenceData());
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
  app.delete('/:id', { preValidation: write, schema: hoursParamsSchema }, async (request, reply) => {
    await deleteHours(request.params.id, request.user);
    return reply.code(204).send();
  });
};

export default hoursRoutes;
