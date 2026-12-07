import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../common/http/authHooks.ts';
import { inviteYouthAccount } from '../../settings/accounts/services/accountService.ts';
import { getAttendance, setAttendance } from '../services/attendanceModal/youthAttendanceService.ts';
import { getYouthTableData } from '../services/table/youthTableService.ts';
import { deleteYouthProfileNote, getYouthProfileNotes, setYouthProfileNote } from '../services/profileNotes/youthProfileNoteService.ts';
import { getYouthProfile, setYouthContacts, setYouthProfile } from '../services/youthService.ts';
import { setAttendanceSchema, setYouthContactsSchema, setYouthSchema, youthAttendanceSchema, youthQuerySchema } from '../youth.schemas.ts';
import {
  createYouthProfileNoteSchema,
  deleteYouthProfileNoteSchema,
  updateYouthProfileNoteSchema,
  youthProfileNotesSchema,
} from '../youthProfileNote.schemas.ts';
import { programCycleGuard } from '../../../common/policies/program.policies.ts';
import { attendanceTargetGuard } from '../policies/youth.policies.ts';

/**
 * Youth profiles, contacts, attendance, and profile notes under `/api/youth`.
 * @example await app.register(youthRoutes, { prefix: '/api/youth' });
 */
const youthRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:youth_profiles'), app.limits.general];
  const write = [authenticate, requirePermission('write:youth_profiles'), app.limits.general];

  // A selected ID returns that profile; otherwise the filtered cursor page.
  app.get('/', { preValidation: read, schema: youthQuerySchema }, request => (
    request.query.id ? getYouthProfile(request.query.id) : getYouthTableData(request.query)
  ));

  // Saves the profile, then invites the supplied email when the youth has no account yet.
  app.post('/', { preValidation: write, schema: setYouthSchema }, async (request, reply) => {
    const { userId } = request.user;
    let saved = await setYouthProfile(request.body, userId);
    if (request.body.email && !saved.account) {
      saved = { ...saved, account: await inviteYouthAccount(saved.id, request.body.email, userId) };
    }
    return reply.code(request.body.id ? 200 : 201).send(saved);
  });

  app.put('/:id/contacts', { preValidation: write, schema: setYouthContactsSchema }, request => (
    setYouthContacts(request.params.id, request.body, request.user.userId)
  ));

  app.get('/attendance', {
    preValidation: [authenticate, requirePermission('read:youth_profiles', 'read:attendance', 'read:sessions'), app.limits.general],
    preHandler: attendanceTargetGuard,
    schema: youthAttendanceSchema,
  }, request => getAttendance(request.user, request.query));
  app.put('/:id/programs/:programId/cycles/:cycleId/attendance', {
    preValidation: [authenticate, requirePermission('read:youth_profiles', 'write:attendance', 'read:sessions'), app.limits.general],
    preHandler: programCycleGuard,
    schema: setAttendanceSchema,
  }, request => (
    setAttendance(request.params.id, request.params.programId, request.params.cycleId, request.body, request.user)
  ));

  app.get('/:id/notes', { preValidation: read, schema: youthProfileNotesSchema }, request => getYouthProfileNotes(request.params.id));
  app.post('/:id/notes', { preValidation: write, schema: createYouthProfileNoteSchema }, async (request, reply) => (
    reply.code(201).send(await setYouthProfileNote(request.params.id, request.body, request.user.userId))
  ));
  app.put('/:id/notes/:noteId', { preValidation: write, schema: updateYouthProfileNoteSchema }, request => (
    setYouthProfileNote(request.params.id, request.body, request.user.userId, request.params.noteId)
  ));
  app.delete('/:id/notes/:noteId', { preValidation: write, schema: deleteYouthProfileNoteSchema }, async request => {
    await deleteYouthProfileNote(request.params.id, request.params.noteId);
    return { success: true };
  });
};

export default youthRoutes;
