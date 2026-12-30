import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { programAccessRouteGuard } from '../../../../../common/policies/program.policies.ts';
import { programEnrollmentsSchema, setProgramEnrollmentsSchema } from '../contracts/programEnrollments.schemas.ts';
import { getProgramEnrollmentYouth, setProgramEnrollments } from '../services/programEnrollments.service.ts';

/** Registers program enrollment read and write routes inside the Programs plugin. */
const programEnrollmentsRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/:programId/cycles/:cycleId/enrollments', {
    preValidation: [authenticate, requirePermission('read:enrollments'), app.limits.general],
    preHandler: programAccessRouteGuard,
    schema: programEnrollmentsSchema,
  }, request => getProgramEnrollmentYouth(request.params.programId, request.params.cycleId));
  app.put('/:programId/cycles/:cycleId/enrollments', {
    preValidation: [authenticate, requirePermission('write:enrollments'), app.limits.general],
    preHandler: programAccessRouteGuard,
    schema: setProgramEnrollmentsSchema,
  }, async (request, reply) => {
    await setProgramEnrollments(request.params.programId, request.params.cycleId, request.body, request.user);
    return reply.code(204).send();
  });
};

export default programEnrollmentsRoutes;
