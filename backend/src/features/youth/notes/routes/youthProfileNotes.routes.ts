import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requireAccess } from '../../../../common/http/authHooks.ts';
import {
  YOUTH_PROFILE_NOTE_CATEGORY_OPTIONS,
  setYouthProfileNoteSchema,
  youthProfileNoteParamsSchema,
  youthProfileNoteReferenceDataSchema,
  youthProfileNotesSchema,
} from '../contracts/youthProfileNotes.schemas.ts';
import { deleteYouthProfileNote, getYouthProfileNotes, setYouthProfileNote } from '../services/youthProfileNotes.service.ts';

/** Registers youth profile note routes inside the Youth plugin. */
const youthProfileNotesRoutes: FastifyPluginAsyncZod = async app => {
  const staff = [authenticate, requireAccess('staff'), app.limits.general];

  app.get('/notes/reference-data', { preValidation: staff, schema: youthProfileNoteReferenceDataSchema }, () => ({
    categories: YOUTH_PROFILE_NOTE_CATEGORY_OPTIONS,
  }));
  app.get('/:id/notes', { preValidation: staff, schema: youthProfileNotesSchema }, request => getYouthProfileNotes(request.params.id));
  app.post('/:id/notes', { preValidation: staff, schema: { ...youthProfileNotesSchema, ...setYouthProfileNoteSchema } }, async (request, reply) => (
    reply.code(201).send(await setYouthProfileNote(request.params.id, request.body, request.user.userId))
  ));
  app.put('/:id/notes/:noteId', { preValidation: staff, schema: { ...youthProfileNoteParamsSchema, ...setYouthProfileNoteSchema } }, request => (
    setYouthProfileNote(request.params.id, request.body, request.user.userId, request.params.noteId)
  ));
  app.delete('/:id/notes/:noteId', { preValidation: staff, schema: youthProfileNoteParamsSchema }, async (request, reply) => {
    await deleteYouthProfileNote(request.params.id, request.params.noteId, request.user.userId);
    return reply.code(204).send();
  });
};

export default youthProfileNotesRoutes;
