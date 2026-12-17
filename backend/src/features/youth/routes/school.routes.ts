import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../common/http/authHooks.ts';
import { deleteSchool, setSchool } from '../services/youthSchoolService.ts';
import { schoolParamsSchema, setSchoolSchema } from '../../../contracts/youth/school.schemas.ts';

/**
 * School saves and deletes under `/api/schools`.
 * @example await app.register(schoolRoutes, { prefix: '/api/schools' });
 */
const schoolRoutes: FastifyPluginAsyncZod = async app => {
  const write = [authenticate, requirePermission('write:schools'), app.limits.general];

  app.post('/', { preValidation: write, schema: setSchoolSchema }, async (request, reply) => (
    reply.code(201).send(await setSchool(request.body, request.user.userId))
  ));
  app.put('/:id', { preValidation: write, schema: { ...schoolParamsSchema, ...setSchoolSchema } }, request => (
    setSchool(request.body, request.user.userId, request.params.id)
  ));
  app.delete('/:id', { preValidation: write, schema: schoolParamsSchema }, async (request, reply) => {
    await deleteSchool(request.params.id, request.user.userId);
    return reply.code(204).send();
  });
};

export default schoolRoutes;
