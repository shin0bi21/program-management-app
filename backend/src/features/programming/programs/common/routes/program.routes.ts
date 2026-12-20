import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { programCycleAttendanceSchema } from '../../../../../common/contracts/attendance.schemas.ts';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { programCycleGuard } from '../../../../../common/policies/program.policies.ts';
import { getAttendance } from '../../../../youth/services/attendanceModal/youthAttendanceService.ts';
import programReportsRoutes from '../../reports/routes/programReports.routes.ts';
import programRosterRoutes from '../../roster/routes/programRoster.routes.ts';
import programTableRoutes from '../../table/routes/programTable.routes.ts';
import { programParamsSchema, setProgramCyclesSchema, setProgramSchema } from '../contracts/program.schemas.ts';
import { programCycleQuerySchema } from '../contracts/programCycle.schemas.ts';
import { setProgram } from '../services/program.service.ts';
import { listProgramCycles, setProgramCycles } from '../services/programCycles.service.ts';

/**
 * Registers program and capability routes under `/api/programs`.
 * @example await app.register(programRoutes, { prefix: '/api/programs' });
 */
const programRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:programs'), app.limits.general];
  const write = [authenticate, requirePermission('write:programs'), app.limits.general];
  const readAttendance = [authenticate, requirePermission('read:programs', 'read:attendance', 'read:sessions'), app.limits.general];

  app.register(programTableRoutes);
  app.register(programRosterRoutes);
  app.register(programReportsRoutes);

  app.get('/cycle-assignments', { preValidation: read, schema: programCycleQuerySchema }, request => (
    listProgramCycles(request.user, request.query)
  ));
  app.post('/', { preValidation: write, schema: setProgramSchema }, async (request, reply) => (
    reply.code(201).send(await setProgram(request.body, request.user))
  ));
  app.put('/:programId', { preValidation: write, schema: { ...programParamsSchema, ...setProgramSchema } }, request => (
    setProgram(request.body, request.user, request.params.programId)
  ));
  app.put('/:programId/cycles', { preValidation: write, schema: setProgramCyclesSchema }, request => (
    setProgramCycles(request.params.programId, request.body.cycleIds, request.user)
  ));
  app.get('/:programId/cycles/:cycleId/attendance', { preValidation: readAttendance, preHandler: programCycleGuard, schema: programCycleAttendanceSchema }, request => (
    getAttendance(request.user, { ...request.query, ...request.params })
  ));
};

export default programRoutes;
