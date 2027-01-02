import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAccess } from '../../../../../common/http/authHooks.ts';
import { sessionAccessRouteGuard } from '../../common/policies/session.policies.ts';
import {
  SESSION_NOTE_CATEGORY_OPTIONS,
  sessionNoteParamsSchema,
  sessionNoteReferenceDataSchema,
  sessionNotesSchema,
  setSessionNoteSchema,
} from '../contracts/sessionNotes.schemas.ts';
import {
  deleteSessionNote,
  getSessionNotes,
  setSessionNote,
} from '../services/sessionNotes.service.ts';

/** Registers session note routes inside the Sessions plugin. */
const sessionNotesRoutes: FastifyPluginAsyncZod = async app => {
  const staff = [authenticate, requireAccess('staff'), app.limits.general];

  app.get('/notes/reference-data', { preValidation: staff, schema: sessionNoteReferenceDataSchema }, () => ({
    categories: SESSION_NOTE_CATEGORY_OPTIONS,
  }));
  app.get('/:sessionId/notes', { preValidation: staff, preHandler: sessionAccessRouteGuard, schema: sessionNotesSchema }, request => (
    getSessionNotes(request.params.sessionId)
  ));
  app.post('/:sessionId/notes', { preValidation: staff, preHandler: sessionAccessRouteGuard, schema: { ...sessionNotesSchema, ...setSessionNoteSchema } }, async (request, reply) => (
    reply.code(201).send(await setSessionNote(request.params.sessionId, request.body, request.user.userId))
  ));
  app.put('/:sessionId/notes/:noteId', { preValidation: staff, preHandler: sessionAccessRouteGuard, schema: { ...sessionNoteParamsSchema, ...setSessionNoteSchema } }, request => (
    setSessionNote(request.params.sessionId, request.body, request.user.userId, request.params.noteId)
  ));
  app.delete('/:sessionId/notes/:noteId', { preValidation: staff, preHandler: sessionAccessRouteGuard, schema: sessionNoteParamsSchema }, async (request, reply) => {
    await deleteSessionNote(request.params.sessionId, request.params.noteId, request.user.userId);
    return reply.code(204).send();
  });
};

export default sessionNotesRoutes;
