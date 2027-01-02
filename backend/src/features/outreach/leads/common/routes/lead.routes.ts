import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAccess } from '../../../../../common/http/authHooks.ts';
import { deleteLead, setLead, setLeadStatus, signUpLead } from '../services/lead.service.ts';
import leadTableRoutes from '../../table/routes/leadTable.routes.ts';
import { deleteLeadNote, getLeadNotes, setLeadNote } from '../../notes/services/leadNote.service.ts';
import { leadParamsSchema, setLeadSchema, setLeadStatusSchema, signUpLeadSchema } from '../contracts/lead.schemas.ts';
import { leadNoteParamsSchema, leadNotesSchema, setLeadNoteSchema } from '../../notes/contracts/leadNote.schemas.ts';

/**
 * Staff lead edits, follow-up status, notes, sign-up conversion, and deletion under `/api/leads`.
 * @example await app.register(leadRoutes, { prefix: '/api/leads' });
 */
const leadRoutes: FastifyPluginAsyncZod = async app => {
  const staff = [authenticate, requireAccess('staff'), app.limits.general];

  app.register(leadTableRoutes);

  app.put('/:id', { preValidation: staff, schema: { ...leadParamsSchema, ...setLeadSchema } }, request => (
    setLead(request.body, request.user, request.params.id)
  ));
  app.patch('/:id/status', { preValidation: staff, schema: { ...leadParamsSchema, ...setLeadStatusSchema } }, request => (
    setLeadStatus(request.params.id, request.body.status, request.user.userId)
  ));
  app.post('/:id/sign-up', { preValidation: staff, schema: signUpLeadSchema }, async (request, reply) => (
    reply.code(201).send(await signUpLead(request.params.id, request.body, request.user))
  ));
  app.delete('/:id', { preValidation: staff, schema: leadParamsSchema }, async (request, reply) => {
    await deleteLead(request.params.id, request.user.userId);
    return reply.code(204).send();
  });

  app.get('/:id/notes', { preValidation: staff, schema: leadNotesSchema }, request => getLeadNotes(request.params.id));
  app.post('/:id/notes', { preValidation: staff, schema: { ...leadNotesSchema, ...setLeadNoteSchema } }, async (request, reply) => (
    reply.code(201).send(await setLeadNote(request.params.id, request.body, request.user.userId))
  ));
  app.put('/:id/notes/:noteId', { preValidation: staff, schema: { ...leadNoteParamsSchema, ...setLeadNoteSchema } }, request => (
    setLeadNote(request.params.id, request.body, request.user.userId, request.params.noteId)
  ));
  app.delete('/:id/notes/:noteId', { preValidation: staff, schema: leadNoteParamsSchema }, async (request, reply) => {
    await deleteLeadNote(request.params.id, request.params.noteId, request.user.userId);
    return reply.code(204).send();
  });
};

export default leadRoutes;
