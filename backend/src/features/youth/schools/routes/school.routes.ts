import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAccess } from '../../../../common/http/authHooks.ts';
import { schoolParamsSchema, setSchoolSchema } from '../contracts/school.schemas.ts';
import { deleteSchool, setSchool } from '../services/school.service.ts';

/**
 * School saves and deletes under `/api/schools`.
 * @example await app.register(schoolRoutes, { prefix: '/api/schools' });
 */
const schoolRoutes: FastifyPluginAsyncZod = async app => {
  const staff = [authenticate, requireAccess('staff'), app.limits.general];

  app.post('/', { preValidation: staff, schema: setSchoolSchema }, async (request, reply) => (
    reply.code(201).send(await setSchool(request.body, request.user.userId))
  ));
  app.put('/:id', { preValidation: staff, schema: { ...schoolParamsSchema, ...setSchoolSchema } }, request => (
    setSchool(request.body, request.user.userId, request.params.id)
  ));
  app.delete('/:id', { preValidation: staff, schema: schoolParamsSchema }, async (request, reply) => {
    await deleteSchool(request.params.id, request.user.userId);
    return reply.code(204).send();
  });
};

export default schoolRoutes;
