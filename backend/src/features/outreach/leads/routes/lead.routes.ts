import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import { deleteLead, setLead, setLeadStatus, signUpLead } from '../services/leadService.ts';
import { getLeadTableData } from '../services/table/leadTableService.ts';
import { deleteLeadNote, getLeadNotes, setLeadNote } from '../services/notes/leadNoteService.ts';
import { leadParamsSchema, leadQuerySchema, setLeadSchema, setLeadStatusSchema, signUpLeadSchema } from '../../../../contracts/outreach/leads/lead.schemas.ts';
import { leadNoteParamsSchema, leadNotesSchema, setLeadNoteSchema } from '../../../../contracts/outreach/leads/leadNote.schemas.ts';

/**
 * Internal lead intake, follow-up status, notes, sign-up conversion, and deletion under `/api/leads`.
 * @example await app.register(leadRoutes, { prefix: '/api/leads' });
 */
const leadRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:outreach'), app.limits.general];
  const write = [authenticate, requirePermission('write:outreach'), app.limits.general];
  const signUp = [
    authenticate,
    requirePermission('write:outreach', 'write:youth_profiles', 'write:enrollments'),
    app.limits.general,
  ];

  app.get('/', { preValidation: read, schema: leadQuerySchema }, request => getLeadTableData(request.query));
  app.post('/', { preValidation: write, schema: setLeadSchema }, async (request, reply) => (
    reply.code(201).send(await setLead(request.body, request.user))
  ));
  app.put('/:id', { preValidation: write, schema: { ...leadParamsSchema, ...setLeadSchema } }, request => (
    setLead(request.body, request.user, request.params.id)
  ));
  app.patch('/:id/status', { preValidation: write, schema: { ...leadParamsSchema, ...setLeadStatusSchema } }, request => (
    setLeadStatus(request.params.id, request.body.status, request.user.userId)
  ));
  app.post('/:id/sign-up', { preValidation: signUp, schema: signUpLeadSchema }, async (request, reply) => (
    reply.code(201).send(await signUpLead(request.params.id, request.body, request.user))
  ));
  app.delete('/:id', { preValidation: write, schema: leadParamsSchema }, async (request, reply) => {
    await deleteLead(request.params.id, request.user.userId);
    return reply.code(204).send();
  });

  app.get('/:id/notes', { preValidation: read, schema: leadNotesSchema }, request => getLeadNotes(request.params.id));
  app.post('/:id/notes', { preValidation: write, schema: { ...leadNotesSchema, ...setLeadNoteSchema } }, async (request, reply) => (
    reply.code(201).send(await setLeadNote(request.params.id, request.body, request.user.userId))
  ));
  app.put('/:id/notes/:noteId', { preValidation: write, schema: { ...leadNoteParamsSchema, ...setLeadNoteSchema } }, request => (
    setLeadNote(request.params.id, request.body, request.user.userId, request.params.noteId)
  ));
  app.delete('/:id/notes/:noteId', { preValidation: write, schema: leadNoteParamsSchema }, async (request, reply) => {
    await deleteLeadNote(request.params.id, request.params.noteId, request.user.userId);
    return reply.code(204).send();
  });
};

export default leadRoutes;
