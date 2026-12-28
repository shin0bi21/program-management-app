import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import youthAttendanceRoutes from '../../attendance/routes/youthAttendance.routes.ts';
import youthProfileNotesRoutes from '../../notes/routes/youthProfileNotes.routes.ts';
import youthTableRoutes from '../../table/routes/youthTable.routes.ts';
import { setYouthContactsSchema, setYouthSchema, youthParamsSchema } from '../contracts/youth.schemas.ts';
import { setYouth, setYouthContacts } from '../services/youth.service.ts';

/**
 * Registers youth profiles, contacts, and capability routes under `/api/youth`.
 * @example await app.register(youthRoutes, { prefix: '/api/youth' });
 */
const youthRoutes: FastifyPluginAsyncZod = async app => {
  const write = [authenticate, requirePermission('write:youth_profiles'), app.limits.general];

  app.register(youthAttendanceRoutes);
  app.register(youthProfileNotesRoutes);
  app.register(youthTableRoutes);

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
