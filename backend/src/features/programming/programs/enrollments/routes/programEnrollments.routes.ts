import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { programGuard } from '../../../../../common/policies/program.policies.ts';
import { programEnrollmentsSchema, setProgramEnrollmentsSchema } from '../contracts/programEnrollments.schemas.ts';
import { getProgramEnrollmentYouth, setProgramEnrollments } from '../services/programEnrollments.service.ts';

/** Registers program enrollment read and write routes inside the Programs plugin. */
const programEnrollmentsRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/:programId/cycles/:cycleId/enrollments', {
    preValidation: [authenticate, requirePermission('read:enrollments'), app.limits.general],
    preHandler: programGuard,
    schema: programEnrollmentsSchema,
  }, request => getProgramEnrollmentYouth(request.params.programId, request.params.cycleId));
  app.put('/:programId/cycles/:cycleId/enrollments', {
    preValidation: [authenticate, requirePermission('write:enrollments'), app.limits.general],
    preHandler: programGuard,
    schema: setProgramEnrollmentsSchema,
  }, request => setProgramEnrollments(request.params.programId, request.params.cycleId, request.body, request.user));
};

export default programEnrollmentsRoutes;
