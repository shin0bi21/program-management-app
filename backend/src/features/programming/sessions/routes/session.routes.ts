import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import { sendStoredFile } from '../../../../common/http/fileReply.ts';
import { readUpload } from '../../../../common/http/fileUpload.ts';
import { deleteSession, getSessionReferenceData, setSession } from '../services/sessionService.ts';
import { getSessionTableData } from '../services/table/sessionTableService.ts';
import { getSessionCalendarData } from '../services/calendar/sessionCalendarService.ts';
import { getSessionRoster, setSessionAttendance } from '../services/attendanceModal/sessionAttendanceService.ts';
import { deleteSessionNote, getSessionNotes, setSessionNote, unlinkYouthFromSessionNote } from '../services/notes/sessionNoteService.ts';
import {
  createSessionAttachment,
  deleteSessionAttachment,
  getSessionAttachmentFile,
  getSessionAttachments,
  setSessionAttachment,
} from '../services/attachments/sessionAttachmentService.ts';
import {
  createSessionAttachmentSchema,
  createSessionSchema,
  deleteSessionSchema,
  editSessionSchema,
  saveAttendanceSchema,
  sessionAttachmentParamsSchema,
  sessionAttachmentsSchema,
  sessionCalendarQuerySchema,
  sessionNoteParamsSchema,
  sessionNotesSchema,
  sessionRosterSchema,
  sessionTableQuerySchema,
  setSessionAttachmentSchema,
  sessionReferenceDataSchema,
  setSessionNoteSchema,
  unlinkSessionNoteYouthSchema,
} from '../../../../contracts/programming/sessions/session.schemas.ts';
import { sessionGuard, sessionProgramGuard } from '../policies/session.policies.ts';

/**
 * Sessions with their attendance, notes, and attachments under `/api/sessions`.
 * PATCH edits keep omitted fields; unknown session IDs follow the session access policy.
 * @example await app.register(sessionRoutes, { prefix: '/api/sessions' });
 */
const sessionRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:sessions'), app.limits.general];
  const write = [authenticate, requirePermission('write:sessions'), app.limits.general];

  app.get('/', { preValidation: read, schema: sessionTableQuerySchema }, request => getSessionTableData(request.user, request.query));
  app.get('/calendar', { preValidation: read, schema: sessionCalendarQuerySchema }, request => (
    getSessionCalendarData(request.user, request.query)
  ));
  app.get('/reference-data', { preValidation: read, schema: sessionReferenceDataSchema }, request => getSessionReferenceData(request.user));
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
  app.post('/:sessionId/notes', { preValidation: write, preHandler: sessionGuard, schema: { ...sessionNotesSchema, ...setSessionNoteSchema } }, async (request, reply) => (
    reply.code(201).send(await setSessionNote(request.params.sessionId, request.body, request.user.userId))
  ));
  app.put('/:sessionId/notes/:noteId', { preValidation: write, preHandler: sessionGuard, schema: { ...sessionNoteParamsSchema, ...setSessionNoteSchema } }, request => (
    setSessionNote(request.params.sessionId, request.body, request.user.userId, request.params.noteId)
  ));
  app.delete('/:sessionId/notes/:noteId/youth/:youthId', { preValidation: write, preHandler: sessionGuard, schema: unlinkSessionNoteYouthSchema }, async (request, reply) => {
    const { sessionId, noteId, youthId } = request.params;
    await unlinkYouthFromSessionNote(sessionId, noteId, youthId, request.user.userId);
    return reply.code(204).send();
  });
  app.delete('/:sessionId/notes/:noteId', { preValidation: write, preHandler: sessionGuard, schema: sessionNoteParamsSchema }, async (request, reply) => {
    await deleteSessionNote(request.params.sessionId, request.params.noteId, request.user.userId);
    return reply.code(204).send();
  });

  app.get('/:sessionId/attachments', { preValidation: read, preHandler: sessionGuard, schema: sessionAttachmentsSchema }, request => (
    getSessionAttachments(request.params.sessionId)
  ));
  app.post('/:sessionId/attachments', {
    preValidation: write,
    preHandler: sessionGuard,
    schema: sessionAttachmentsSchema,
  }, async (request, reply) => {
    const { fields, file } = await readUpload(request, createSessionAttachmentSchema.body);
    return reply.code(201).send(await createSessionAttachment(request.params.sessionId, fields, file, request.user));
  });
  app.get('/:sessionId/attachments/:attachmentId/file', { preValidation: read, preHandler: sessionGuard, schema: sessionAttachmentParamsSchema }, async (request, reply) => {
    const file = await getSessionAttachmentFile(request.params.sessionId, request.params.attachmentId);
    return sendStoredFile(reply, file.path, { type: file.mimeType, download: file.filename });
  });
  app.put('/:sessionId/attachments/:attachmentId', { preValidation: write, preHandler: sessionGuard, schema: { ...sessionAttachmentParamsSchema, ...setSessionAttachmentSchema } }, request => (
    setSessionAttachment(request.params.sessionId, request.params.attachmentId, request.body, request.user)
  ));
  app.delete('/:sessionId/attachments/:attachmentId', { preValidation: write, preHandler: sessionGuard, schema: sessionAttachmentParamsSchema }, async (request, reply) => {
    await deleteSessionAttachment(request.params.sessionId, request.params.attachmentId, request.user);
    return reply.code(204).send();
  });
};

export default sessionRoutes;
