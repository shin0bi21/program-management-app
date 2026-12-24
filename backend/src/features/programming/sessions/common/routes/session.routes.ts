import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import sessionAttachmentsRoutes from '../../attachments/routes/sessionAttachments.routes.ts';
import sessionAttendanceRoutes from '../../attendance/routes/sessionAttendance.routes.ts';
import sessionCalendarRoutes from '../../calendar/routes/sessionCalendar.routes.ts';
import sessionNotesRoutes from '../../notes/routes/sessionNotes.routes.ts';
import sessionTableRoutes from '../../table/routes/sessionTable.routes.ts';
import { createSessionSchema, deleteSessionSchema, sessionReferenceDataSchema, setSessionPlacementSchema, setSessionSchema } from '../contracts/session.schemas.ts';
import { sessionGuard, sessionProgramGuard } from '../policies/session.policies.ts';
import { deleteSession, getSessionReferenceData, setSession, setSessionPlacement } from '../services/session.service.ts';

/**
 * Registers session and capability routes under `/api/sessions`.
 * PUT replaces an existing session; PATCH `/placement` moves only its date.
 * @example await app.register(sessionRoutes, { prefix: '/api/sessions' });
 */
const sessionRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:sessions'), app.limits.general];
  const write = [authenticate, requirePermission('write:sessions'), app.limits.general];

  app.register(sessionTableRoutes);
  app.register(sessionCalendarRoutes);
  app.register(sessionAttendanceRoutes);
  app.register(sessionNotesRoutes);
  app.register(sessionAttachmentsRoutes);

  app.get('/reference-data', { preValidation: read, schema: sessionReferenceDataSchema }, request => getSessionReferenceData(request.user));
  app.post('/', { preValidation: write, preHandler: sessionProgramGuard, schema: createSessionSchema }, async (request, reply) => (
    reply.code(201).send(await setSession(request.body, request.user))
  ));
  app.put('/:sessionId', { preValidation: write, preHandler: sessionGuard, schema: setSessionSchema }, request => (
    setSession(request.body, request.user, request.params.sessionId)
  ));
  app.patch('/:sessionId/placement', { preValidation: write, preHandler: sessionGuard, schema: setSessionPlacementSchema }, request => (
    setSessionPlacement(request.params.sessionId, request.body, request.user)
  ));
  app.delete('/:sessionId', { preValidation: write, preHandler: sessionGuard, schema: deleteSessionSchema }, request => (
    deleteSession(request.params.sessionId, request.user)
  ));
};

export default sessionRoutes;
