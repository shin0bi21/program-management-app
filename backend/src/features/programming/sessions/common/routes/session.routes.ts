import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAccess } from '../../../../../common/http/authHooks.ts';
import sessionAttachmentsRoutes from '../../attachments/routes/sessionAttachments.routes.ts';
import sessionAttendanceRoutes from '../../attendance/routes/sessionAttendance.routes.ts';
import sessionCalendarRoutes from '../../calendar/routes/sessionCalendar.routes.ts';
import sessionNotesRoutes from '../../notes/routes/sessionNotes.routes.ts';
import sessionTableRoutes from '../../table/routes/sessionTable.routes.ts';
import { sessionParamsSchema, sessionReferenceDataSchema, setSessionSchema } from '../contracts/session.schemas.ts';
import { sessionAccessRouteGuard } from '../policies/session.policies.ts';
import { deleteSession, getSessionReferenceData, setSession } from '../services/session.service.ts';

/**
 * Registers session and capability routes under `/api/sessions`.
 * POST and PUT take the same complete session; its program is fixed once created, so a PUT naming another program is 409.
 * @example await app.register(sessionRoutes, { prefix: '/api/sessions' });
 */
const sessionRoutes: FastifyPluginAsyncZod = async app => {
  const staff = [authenticate, requireAccess('staff'), app.limits.general];

  app.register(sessionTableRoutes);
  app.register(sessionCalendarRoutes);
  app.register(sessionAttendanceRoutes);
  app.register(sessionNotesRoutes);
  app.register(sessionAttachmentsRoutes);

  app.get('/reference-data', { preValidation: staff, schema: sessionReferenceDataSchema }, request => getSessionReferenceData(request.user));
  app.post('/', { preValidation: staff, schema: setSessionSchema }, async (request, reply) => (
    reply.code(201).send(await setSession(request.body, request.user))
  ));
  app.put('/:sessionId', {
    preValidation: staff, preHandler: sessionAccessRouteGuard, schema: { ...sessionParamsSchema, ...setSessionSchema },
  }, request => (
    setSession(request.body, request.user, request.params.sessionId)
  ));
  app.delete('/:sessionId', { preValidation: staff, preHandler: sessionAccessRouteGuard, schema: sessionParamsSchema }, async (request, reply) => {
    await deleteSession(request.params.sessionId, request.user);
    return reply.code(204).send();
  });
};

export default sessionRoutes;
