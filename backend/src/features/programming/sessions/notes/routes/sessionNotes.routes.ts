import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { sessionAccessRouteGuard } from '../../common/policies/session.policies.ts';
import {
  SESSION_NOTE_CATEGORY_OPTIONS,
  sessionNoteParamsSchema,
  sessionNoteReferenceDataSchema,
  sessionNotesSchema,
  setSessionNoteSchema,
  unlinkSessionNoteYouthSchema,
} from '../contracts/sessionNotes.schemas.ts';
import {
  deleteSessionNote,
  getSessionNotes,
  setSessionNote,
  unlinkYouthFromSessionNote,
} from '../services/sessionNotes.service.ts';

/** Registers session note routes inside the Sessions plugin. */
const sessionNotesRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:sessions'), app.limits.general];
  const write = [authenticate, requirePermission('write:sessions'), app.limits.general];

  app.get('/notes/reference-data', { preValidation: read, schema: sessionNoteReferenceDataSchema }, () => ({
    categories: SESSION_NOTE_CATEGORY_OPTIONS,
  }));
  app.get('/:sessionId/notes', { preValidation: read, preHandler: sessionAccessRouteGuard, schema: sessionNotesSchema }, request => (
    getSessionNotes(request.params.sessionId)
  ));
  app.post('/:sessionId/notes', { preValidation: write, preHandler: sessionAccessRouteGuard, schema: { ...sessionNotesSchema, ...setSessionNoteSchema } }, async (request, reply) => (
    reply.code(201).send(await setSessionNote(request.params.sessionId, request.body, request.user.userId))
  ));
  app.put('/:sessionId/notes/:noteId', { preValidation: write, preHandler: sessionAccessRouteGuard, schema: { ...sessionNoteParamsSchema, ...setSessionNoteSchema } }, request => (
    setSessionNote(request.params.sessionId, request.body, request.user.userId, request.params.noteId)
  ));
  app.delete('/:sessionId/notes/:noteId/youth/:youthId', { preValidation: write, preHandler: sessionAccessRouteGuard, schema: unlinkSessionNoteYouthSchema }, async (request, reply) => {
    const { sessionId, noteId, youthId } = request.params;
    await unlinkYouthFromSessionNote(sessionId, noteId, youthId, request.user.userId);
    return reply.code(204).send();
  });
  app.delete('/:sessionId/notes/:noteId', { preValidation: write, preHandler: sessionAccessRouteGuard, schema: sessionNoteParamsSchema }, async (request, reply) => {
    await deleteSessionNote(request.params.sessionId, request.params.noteId, request.user.userId);
    return reply.code(204).send();
  });
};

export default sessionNotesRoutes;
