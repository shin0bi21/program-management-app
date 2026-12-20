import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { setAttendanceSchema, youthAttendanceSchema } from '../../../../common/contracts/attendance.schemas.ts';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import { programCycleGuard } from '../../../../common/policies/program.policies.ts';
import { attendanceTargetGuard } from '../../common/policies/youth.policies.ts';
import { getAttendance, setAttendance } from '../services/youthAttendance.service.ts';

/** Registers youth attendance read and write routes inside the Youth plugin. */
const youthAttendanceRoutes: FastifyPluginAsyncZod = async app => {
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
};

export default youthAttendanceRoutes;
