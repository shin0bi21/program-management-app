import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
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
  const read = [authenticate, requirePermission('read:youth_profiles'), app.limits.general];
  const write = [authenticate, requirePermission('write:youth_profiles'), app.limits.general];

  app.get('/notes/reference-data', { preValidation: read, schema: youthProfileNoteReferenceDataSchema }, () => ({
    categories: YOUTH_PROFILE_NOTE_CATEGORY_OPTIONS,
  }));
  app.get('/:id/notes', { preValidation: read, schema: youthProfileNotesSchema }, request => getYouthProfileNotes(request.params.id));
  app.post('/:id/notes', { preValidation: write, schema: { ...youthProfileNotesSchema, ...setYouthProfileNoteSchema } }, async (request, reply) => (
    reply.code(201).send(await setYouthProfileNote(request.params.id, request.body, request.user.userId))
  ));
  app.put('/:id/notes/:noteId', { preValidation: write, schema: { ...youthProfileNoteParamsSchema, ...setYouthProfileNoteSchema } }, request => (
    setYouthProfileNote(request.params.id, request.body, request.user.userId, request.params.noteId)
  ));
  app.delete('/:id/notes/:noteId', { preValidation: write, schema: youthProfileNoteParamsSchema }, async (request, reply) => {
    await deleteYouthProfileNote(request.params.id, request.params.noteId, request.user.userId);
    return reply.code(204).send();
  });
};

export default youthProfileNotesRoutes;
