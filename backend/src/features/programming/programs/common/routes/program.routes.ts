import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { programCycleAttendanceSchema } from '../../../../../common/contracts/attendance.schemas.ts';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { programAccessRouteGuard } from '../../../../../common/policies/program.policies.ts';
import { getAttendance } from '../../../../youth/attendance/services/youthAttendance.service.ts';
import programEnrollmentsRoutes from '../../enrollments/routes/programEnrollments.routes.ts';
import programReportsRoutes from '../../reports/routes/programReports.routes.ts';
import programTableRoutes from '../../table/routes/programTable.routes.ts';
import { programParamsSchema, setProgramCyclesSchema, setProgramSchema } from '../contracts/program.schemas.ts';
import { programCycleQuerySchema } from '../contracts/programCycle.schemas.ts';
import { setProgram } from '../services/program.service.ts';
import { getProgramCycles, setProgramCycles } from '../services/programCycles.service.ts';

/**
 * Registers program and capability routes under `/api/programs`.
 * @example await app.register(programRoutes, { prefix: '/api/programs' });
 */
const programRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:programs'), app.limits.general];
  const write = [authenticate, requirePermission('write:programs'), app.limits.general];
  const readAttendance = [authenticate, requirePermission('read:attendance'), app.limits.general];

  app.register(programTableRoutes);
  app.register(programEnrollmentsRoutes);
  app.register(programReportsRoutes);

  app.get('/cycle-assignments', { preValidation: read, schema: programCycleQuerySchema }, request => (
    getProgramCycles(request.user, request.query)
  ));
  app.post('/', { preValidation: write, schema: setProgramSchema }, async (request, reply) => (
    reply.code(201).send(await setProgram(request.body, request.user))
  ));
  app.put('/:programId', { preValidation: write, schema: { ...programParamsSchema, ...setProgramSchema } }, request => (
    setProgram(request.body, request.user, request.params.programId)
  ));
  app.put('/:programId/cycles', { preValidation: write, schema: setProgramCyclesSchema }, async (request, reply) => {
    await setProgramCycles(request.params.programId, request.body.cycleIds, request.user);
    return reply.code(204).send();
  });
  app.get('/:programId/cycles/:cycleId/attendance', { preValidation: readAttendance, preHandler: programAccessRouteGuard, schema: programCycleAttendanceSchema }, request => (
    getAttendance(request.user, { ...request.query, ...request.params })
  ));
};

export default programRoutes;
