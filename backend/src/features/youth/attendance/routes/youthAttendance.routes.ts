import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { setAttendanceSchema, youthAttendanceSchema } from '../../../../common/contracts/attendance.schemas.ts';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import { programAccessRouteGuard } from '../../../../common/policies/program.policies.ts';
import { getAttendance, setAttendance } from '../services/youthAttendance.service.ts';

/** Registers youth attendance read and write routes inside the Youth plugin. */
const youthAttendanceRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/attendance', {
    preValidation: [authenticate, requirePermission('read:attendance'), app.limits.general],
    schema: youthAttendanceSchema,
  }, request => getAttendance(request.user, request.query));
  app.put('/:id/programs/:programId/cycles/:cycleId/attendance', {
    preValidation: [authenticate, requirePermission('write:attendance'), app.limits.general],
    preHandler: programAccessRouteGuard,
    schema: setAttendanceSchema,
  }, async (request, reply) => {
    const { id, programId, cycleId } = request.params;
    await setAttendance(id, programId, cycleId, request.body, request.user);
    return reply.code(204).send();
  });
};

export default youthAttendanceRoutes;
