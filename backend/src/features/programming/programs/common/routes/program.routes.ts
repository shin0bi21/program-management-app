import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import programAttendanceRoutes from '../../attendance/routes/programAttendance.routes.ts';
import programDashboardRoutes from '../../dashboard/routes/programDashboard.routes.ts';
import programEnrollmentsRoutes from '../../enrollments/routes/programEnrollments.routes.ts';
import programTableRoutes from '../../table/routes/programTable.routes.ts';
import { programParamsSchema, setProgramCyclesSchema, setProgramSchema } from '../contracts/program.schemas.ts';
import { programCycleListSchema } from '../contracts/programCycle.schemas.ts';
import { setProgram } from '../services/program.service.ts';
import { getProgramCycles, setProgramCycles } from '../services/programCycles.service.ts';

/**
 * Registers program and capability routes under `/api/programs`.
 * @example await app.register(programRoutes, { prefix: '/api/programs' });
 */
const programRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:programs'), app.limits.general];
  const write = [authenticate, requirePermission('write:programs'), app.limits.general];

  app.register(programTableRoutes);
  app.register(programAttendanceRoutes);
  app.register(programDashboardRoutes);
  app.register(programEnrollmentsRoutes);

  app.get('/cycle-assignments', { preValidation: read, schema: programCycleListSchema }, request => getProgramCycles(request.user));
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
};

export default programRoutes;
