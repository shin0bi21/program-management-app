import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks';
import { sendStoredFile } from '../../../../common/http/fileReply';
import { readUpload } from '../../../../common/http/fileUpload';
import { deleteSession, setSession } from '../services/sessionService';
import { getSessionReferenceData } from '../services/sessionReferenceDataService';
import { listSessions } from '../services/sessionListService';
import { getSessionRoster, setSessionAttendance } from '../services/attendanceModal/sessionAttendanceService';
import { createSessionNote, deleteSessionNote, getSessionNotes, unlinkYouthFromSessionNote, updateSessionNote } from '../services/notes/sessionNoteService';
import {
  createSessionAttachment,
  deleteSessionAttachment,
  getSessionAttachmentFile,
  getSessionAttachments,
  updateSessionAttachment,
} from '../services/attachments/sessionAttachmentService';
import {
  createSessionAttachmentSchema,
  createSessionNoteSchema,
  createSessionSchema,
  deleteSessionNoteSchema,
  deleteSessionSchema,
  editSessionSchema,
  saveAttendanceSchema,
  sessionAttachmentParamsSchema,
  sessionAttachmentsSchema,
  sessionListQuerySchema,
  sessionNotesSchema,
  sessionRosterSchema,
  unlinkSessionNoteYouthSchema,
  updateSessionAttachmentSchema,
  updateSessionNoteSchema,
} from '../session.schemas';
import { sessionGuard } from '../policies/session.policies';
import { sessionProgramGuard } from '../policies/session.policies';

/**
 * Sessions with their attendance, notes, and attachments under `/api/sessions`.
 * PATCH edits keep omitted fields; unknown session IDs follow the session access policy.
 * @example await app.register(sessionRoutes, { prefix: '/api/sessions' });
 */
const sessionRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:sessions'), app.limits.general];
  const write = [authenticate, requirePermission('write:sessions'), app.limits.general];

  app.get('/', { preValidation: read, schema: sessionListQuerySchema }, request => listSessions(request.user, request.query));
  app.get('/reference-data', { preValidation: read }, request => getSessionReferenceData(request.user));
  app.post('/', { preValidation: write, preHandler: sessionProgramGuard, schema: createSessionSchema }, async (request, reply) => (
    reply.code(201).send(await setSession(request.body, request.user))
  ));
  app.patch('/:sessionId', { preValidation: write, preHandler: sessionGuard, schema: editSessionSchema }, request => (
    setSession({ ...request.body, id: request.params.sessionId }, request.user)
  ));
  app.delete('/:sessionId', { preValidation: write, preHandler: sessionGuard, schema: deleteSessionSchema }, request => (
    deleteSession(request.params.sessionId, request.user)
  ));

  app.get('/:sessionId/roster', {
    preValidation: [authenticate, requirePermission('read:attendance'), app.limits.general],
    preHandler: sessionGuard,
    schema: sessionRosterSchema,
  }, request => getSessionRoster(request.params.sessionId));
  app.put('/:sessionId/attendance', {
    preValidation: [authenticate, requirePermission('write:attendance'), app.limits.general],
    preHandler: sessionGuard,
    schema: saveAttendanceSchema,
  }, request => setSessionAttendance(request.params.sessionId, request.body, request.user));

  app.get('/:sessionId/notes', { preValidation: read, preHandler: sessionGuard, schema: sessionNotesSchema }, request => (
    getSessionNotes(request.params.sessionId)
  ));
  app.post('/:sessionId/notes', { preValidation: write, preHandler: sessionGuard, schema: createSessionNoteSchema }, async (request, reply) => (
    reply.code(201).send(await createSessionNote(request.params.sessionId, request.body, request.user))
  ));
  app.put('/:sessionId/notes/:noteId', { preValidation: write, preHandler: sessionGuard, schema: updateSessionNoteSchema }, request => (
    updateSessionNote(request.params.sessionId, request.params.noteId, request.body, request.user)
  ));
  app.delete('/:sessionId/notes/:noteId/youth/:youthId', { preValidation: write, preHandler: sessionGuard, schema: unlinkSessionNoteYouthSchema }, async request => {
    const { sessionId, noteId, youthId } = request.params;
    await unlinkYouthFromSessionNote(sessionId, noteId, youthId);
    return { noteId, youthId };
  });
  app.delete('/:sessionId/notes/:noteId', { preValidation: write, preHandler: sessionGuard, schema: deleteSessionNoteSchema }, async request => {
    await deleteSessionNote(request.params.sessionId, request.params.noteId);
    return { id: request.params.noteId };
  });

  app.get('/:sessionId/attachments', { preValidation: read, preHandler: sessionGuard, schema: sessionAttachmentsSchema }, request => (
    getSessionAttachments(request.params.sessionId)
  ));
  app.post('/:sessionId/attachments', {
    preValidation: write,
    preHandler: sessionGuard,
    schema: { params: createSessionAttachmentSchema.params },
  }, async (request, reply) => {
    const { fields, file } = await readUpload(request, createSessionAttachmentSchema.body);
    return reply.code(201).send(await createSessionAttachment(request.params.sessionId, fields, file, request.user));
  });
  app.get('/:sessionId/attachments/:attachmentId/file', { preValidation: read, preHandler: sessionGuard, schema: sessionAttachmentParamsSchema }, async (request, reply) => {
    const file = await getSessionAttachmentFile(request.params.sessionId, request.params.attachmentId);
    return sendStoredFile(reply, file.path, { type: file.mimeType, download: file.filename });
  });
  app.put('/:sessionId/attachments/:attachmentId', { preValidation: write, preHandler: sessionGuard, schema: updateSessionAttachmentSchema }, request => (
    updateSessionAttachment(request.params.sessionId, request.params.attachmentId, request.body, request.user)
  ));
  app.delete('/:sessionId/attachments/:attachmentId', { preValidation: write, preHandler: sessionGuard, schema: sessionAttachmentParamsSchema }, async request => {
    await deleteSessionAttachment(request.params.sessionId, request.params.attachmentId, request.user);
    return { id: request.params.attachmentId };
  });
};

export default sessionRoutes;
