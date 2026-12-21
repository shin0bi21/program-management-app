import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import youthAttendanceRoutes from '../../attendance/routes/youthAttendance.routes.ts';
import youthProfileNotesRoutes from '../../notes/routes/youthProfileNotes.routes.ts';
import { getYouthTableData } from '../../table/services/youthTable.service.ts';
import { setYouthContactsSchema, setYouthSchema, youthParamsSchema, youthQuerySchema } from '../contracts/youth.schemas.ts';
import { getYouthProfile, setYouth, setYouthContacts } from '../services/youth.service.ts';

/**
 * Registers youth profiles, contacts, and capability routes under `/api/youth`.
 * @example await app.register(youthRoutes, { prefix: '/api/youth' });
 */
const youthRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:youth_profiles'), app.limits.general];
  const write = [authenticate, requirePermission('write:youth_profiles'), app.limits.general];

  app.register(youthAttendanceRoutes);
  app.register(youthProfileNotesRoutes);

  // A selected ID returns that profile; otherwise the filtered cursor page.
  app.get('/', { preValidation: read, schema: youthQuerySchema }, request => (
    request.query.id ? getYouthProfile(request.query.id) : getYouthTableData(request.query)
  ));
  app.post('/', { preValidation: write, schema: setYouthSchema }, async (request, reply) => (
    reply.code(201).send(await setYouth(request.body, request.user))
  ));
  app.put('/:id', { preValidation: write, schema: { ...youthParamsSchema, ...setYouthSchema } }, request => (
    setYouth(request.body, request.user, request.params.id)
  ));
  app.put('/:id/contacts', { preValidation: write, schema: setYouthContactsSchema }, request => (
    setYouthContacts(request.params.id, request.body, request.user.userId)
  ));
};

export default youthRoutes;
