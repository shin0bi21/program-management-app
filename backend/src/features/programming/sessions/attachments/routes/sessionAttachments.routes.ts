import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { sendStoredFile } from '../../../../../common/http/fileReply.ts';
import { readUpload } from '../../../../../common/http/fileUpload.ts';
import { sessionAccessRouteGuard } from '../../common/policies/session.policies.ts';
import {
  createSessionAttachmentSchema,
  sessionAttachmentParamsSchema,
  sessionAttachmentsSchema,
  setSessionAttachmentSchema,
} from '../contracts/sessionAttachments.schemas.ts';
import {
  createSessionAttachment,
  deleteSessionAttachment,
  getSessionAttachmentFile,
  getSessionAttachments,
  setSessionAttachment,
} from '../services/sessionAttachments.service.ts';

/** Registers session attachment routes inside the Sessions plugin. */
const sessionAttachmentsRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:sessions'), app.limits.general];
  const write = [authenticate, requirePermission('write:sessions'), app.limits.general];

  app.get('/:sessionId/attachments', { preValidation: read, preHandler: sessionAccessRouteGuard, schema: sessionAttachmentsSchema }, request => (
    getSessionAttachments(request.params.sessionId)
  ));
  app.post('/:sessionId/attachments', {
    preValidation: write,
    preHandler: sessionAccessRouteGuard,
    schema: sessionAttachmentsSchema,
  }, async (request, reply) => {
    const { fields, file } = await readUpload(request, createSessionAttachmentSchema.body);
    return reply.code(201).send(await createSessionAttachment(request.params.sessionId, fields, file, request.user));
  });
  app.get('/:sessionId/attachments/:attachmentId/file', { preValidation: read, preHandler: sessionAccessRouteGuard, schema: sessionAttachmentParamsSchema }, async (request, reply) => {
    const file = await getSessionAttachmentFile(request.params.sessionId, request.params.attachmentId);
    return sendStoredFile(reply, file.path, { type: file.mimeType, download: file.filename });
  });
  app.put('/:sessionId/attachments/:attachmentId', { preValidation: write, preHandler: sessionAccessRouteGuard, schema: { ...sessionAttachmentParamsSchema, ...setSessionAttachmentSchema } }, request => (
    setSessionAttachment(request.params.sessionId, request.params.attachmentId, request.body, request.user)
  ));
  app.delete('/:sessionId/attachments/:attachmentId', { preValidation: write, preHandler: sessionAccessRouteGuard, schema: sessionAttachmentParamsSchema }, async (request, reply) => {
    await deleteSessionAttachment(request.params.sessionId, request.params.attachmentId, request.user);
    return reply.code(204).send();
  });
};

export default sessionAttachmentsRoutes;
