import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAccess } from '../../../../../common/http/authHooks.ts';
import hoursAuditRoutes from '../../audit/routes/hoursAudit.routes.ts';
import hoursCalendarRoutes from '../../calendar/routes/hoursCalendar.routes.ts';
import hoursDashboardRoutes from '../../dashboard/routes/hoursDashboard.routes.ts';
import { getProgramCategories } from '../../../../../common/referenceData/programs/services/programCategoryReferenceData.service.ts';
import { hoursParamsSchema, hoursReferenceDataSchema, setHoursSchema } from '../contracts/hours.schemas.ts';
import { deleteHours, setHours } from '../services/hours.service.ts';
import hoursTableRoutes from '../../table/routes/hoursTable.routes.ts';

/**
 * Registers entry and capability routes under `/api/hours`.
 * PUT replaces every field and returns 404 for a missing entry.
 * @example await app.register(hoursRoutes, { prefix: '/api/hours' });
 */
const hoursRoutes: FastifyPluginAsyncZod = async app => {
  const staff = [authenticate, requireAccess('staff'), app.limits.general];

  app.register(hoursCalendarRoutes);
  app.register(hoursTableRoutes);
  app.register(hoursDashboardRoutes);
  app.register(hoursAuditRoutes);

  app.get('/reference-data', {
    preValidation: staff,
    schema: hoursReferenceDataSchema,
  }, async () => ({ categories: await getProgramCategories() }));

  app.post('/', { preValidation: staff, schema: setHoursSchema }, async (request, reply) => (
    reply.code(201).send(await setHours(request.body, request.user))
  ));
  app.put('/:id', { preValidation: staff, schema: { ...hoursParamsSchema, ...setHoursSchema } }, request => (
    setHours(request.body, request.user, request.params.id)
  ));
  app.delete('/:id', { preValidation: staff, schema: hoursParamsSchema }, async (request, reply) => {
    await deleteHours(request.params.id, request.user);
    return reply.code(204).send();
  });
};

export default hoursRoutes;
