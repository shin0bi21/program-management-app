import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import hoursCalendarRoutes from '../../calendar/routes/hoursCalendar.routes.ts';
import hoursDashboardRoutes from '../../dashboard/routes/hoursDashboard.routes.ts';
import { getProgramCategories } from '../../../../../common/referenceData/services/programCategoryReferenceData.service.ts';
import { hoursParamsSchema, hoursReferenceDataSchema, setHoursPlacementSchema, setHoursSchema } from '../contracts/hours.schemas.ts';
import { deleteHours, setHours, setHoursPlacement } from '../services/hours.service.ts';
import { hoursBodyStaffGuard } from '../policies/hours.policies.ts';
import hoursTableRoutes from '../../table/routes/hoursTable.routes.ts';

/**
 * Registers entry and capability routes under `/api/hours`.
 * PUT replaces an existing entry; PATCH `/placement` moves only its date.
 * @example await app.register(hoursRoutes, { prefix: '/api/hours' });
 */
const hoursRoutes: FastifyPluginAsyncZod = async app => {
  const write = [authenticate, requirePermission('write:hours'), app.limits.general];

  app.register(hoursCalendarRoutes);
  app.register(hoursTableRoutes);
  app.register(hoursDashboardRoutes);

  app.get('/reference-data', {
    preValidation: [authenticate, requirePermission('read:hours'), app.limits.general],
    schema: hoursReferenceDataSchema,
  }, async () => ({ categories: await getProgramCategories() }));

  app.post('/', { preValidation: write, preHandler: hoursBodyStaffGuard, schema: setHoursSchema }, async (request, reply) => (
    reply.code(201).send(await setHours(request.body, request.user))
  ));
  app.put('/:id', { preValidation: write, preHandler: hoursBodyStaffGuard, schema: { ...hoursParamsSchema, ...setHoursSchema } }, request => (
    setHours(request.body, request.user, request.params.id)
  ));
  app.patch('/:id/placement', { preValidation: write, schema: { ...hoursParamsSchema, ...setHoursPlacementSchema } }, request => (
    setHoursPlacement(request.params.id, request.body, request.user)
  ));
  app.delete('/:id', { preValidation: write, schema: hoursParamsSchema }, async (request, reply) => {
    await deleteHours(request.params.id, request.user);
    return reply.code(204).send();
  });
};

export default hoursRoutes;
