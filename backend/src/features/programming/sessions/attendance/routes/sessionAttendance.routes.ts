import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { sessionAccessRouteGuard } from '../../common/policies/session.policies.ts';
import { saveAttendanceSchema, sessionRosterSchema } from '../contracts/sessionAttendance.schemas.ts';
import { getSessionRoster, setSessionAttendance } from '../services/sessionAttendance.service.ts';

/** Registers session roster and attendance routes inside the Sessions plugin. */
const sessionAttendanceRoutes: FastifyPluginAsyncZod = async app => {
  app.get('/:sessionId/roster', {
    preValidation: [authenticate, requirePermission('read:attendance'), app.limits.general],
    preHandler: sessionAccessRouteGuard,
    schema: sessionRosterSchema,
  }, request => getSessionRoster(request.params.sessionId));
  app.put('/:sessionId/attendance', {
    preValidation: [authenticate, requirePermission('write:attendance'), app.limits.general],
    preHandler: sessionAccessRouteGuard,
    schema: saveAttendanceSchema,
  }, async (request, reply) => {
    await setSessionAttendance(request.params.sessionId, request.body, request.user);
    return reply.code(204).send();
  });
};

export default sessionAttendanceRoutes;
