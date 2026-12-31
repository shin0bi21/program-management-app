import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import youthAuditRoutes from '../../audit/routes/youthAudit.routes.ts';
import youthProfileNotesRoutes from '../../notes/routes/youthProfileNotes.routes.ts';
import youthTableRoutes from '../../table/routes/youthTable.routes.ts';
import { setYouthSchema, youthParamsSchema } from '../contracts/youth.schemas.ts';
import { setYouth } from '../services/youth.service.ts';

/**
 * Registers youth profile, table, note, and audit routes under `/api/youth`.
 * @example await app.register(youthRoutes, { prefix: '/api/youth' });
 */
const youthRoutes: FastifyPluginAsyncZod = async app => {
  const write = [authenticate, requirePermission('write:youth_profiles'), app.limits.general];

  app.register(youthProfileNotesRoutes);
  app.register(youthTableRoutes);
  app.register(youthAuditRoutes);

  app.post('/', { preValidation: write, schema: setYouthSchema }, async (request, reply) => (
    reply.code(201).send(await setYouth(request.body, request.user))
  ));
  app.put('/:id', { preValidation: write, schema: { ...youthParamsSchema, ...setYouthSchema } }, request => (
    setYouth(request.body, request.user, request.params.id)
  ));
};

export default youthRoutes;
