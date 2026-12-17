import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../common/http/authHooks.ts';
import { getAttendance, setAttendance } from '../services/attendanceModal/youthAttendanceService.ts';
import { getYouthTableData } from '../services/table/youthTableService.ts';
import { deleteYouthProfileNote, getYouthProfileNotes, setYouthProfileNote } from '../services/profileNotes/youthProfileNoteService.ts';
import { getYouthProfile, setYouth, setYouthContacts } from '../services/youthService.ts';
import { setYouthContactsSchema, setYouthSchema, youthParamsSchema, youthQuerySchema } from '../../../contracts/youth/youth.schemas.ts';
import { setAttendanceSchema, youthAttendanceSchema } from '../../../contracts/programming/attendance/attendance.schemas.ts';
import { setYouthProfileNoteSchema, youthProfileNoteParamsSchema, youthProfileNotesSchema } from '../../../contracts/youth/youthProfileNote.schemas.ts';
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

  app.post('/', { preValidation: write, schema: setYouthSchema }, async (request, reply) => (
    reply.code(201).send(await setYouth(request.body, request.user))
  ));
  app.put('/:id', { preValidation: write, schema: { ...youthParamsSchema, ...setYouthSchema } }, request => (
    setYouth(request.body, request.user, request.params.id)
  ));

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

export default youthRoutes;
