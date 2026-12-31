import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { programAccessRouteGuard } from '../../../../../common/policies/program.policies.ts';
import { programAttendanceSchema } from '../contracts/programAttendance.schemas.ts';
import { getProgramAttendance } from '../services/programAttendance.service.ts';

/** Registers the attendance report route inside the Programs plugin. */
const programAttendanceRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/:programId/cycles/:cycleId/attendance', {
    preValidation: [authenticate, requirePermission('read:attendance'), app.limits.general],
    preHandler: programAccessRouteGuard,
    schema: programAttendanceSchema,
  }, request => getProgramAttendance(request.user, request.params));
};

export default programAttendanceRoutes;
