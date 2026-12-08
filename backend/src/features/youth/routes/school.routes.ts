import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../common/http/authHooks.ts';
import { deleteSchool, setSchool } from '../services/youthSchoolService.ts';
import { schoolParamsSchema, setSchoolSchema } from '../school.schemas.ts';

/**
 * School saves and deletes under `/api/schools`.
 * @example await app.register(schoolRoutes, { prefix: '/api/schools' });
 */
const schoolRoutes: FastifyPluginAsyncZod = async app => {
  const write = [authenticate, requirePermission('write:schools'), app.limits.general];

  app.post('/', { preValidation: write, schema: setSchoolSchema }, request => setSchool(request.body, request.user.userId));
  app.delete('/:id', { preValidation: write, schema: schoolParamsSchema }, async request => {
    await deleteSchool(request.params.id, request.user.userId);
    return { success: true };
  });
};

export default schoolRoutes;
