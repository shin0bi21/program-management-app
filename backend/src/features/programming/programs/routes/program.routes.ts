import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { programCycleGuard } from '../../../../common/policies/program.policies.ts';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import { contentDisposition } from '../../../../common/http/fileReply.ts';
import { getAttendance } from '../../../youth/services/attendanceModal/youthAttendanceService.ts';
import { setProgram } from '../services/programService.ts';
import { getProgramTableData } from '../services/table/programTableService.ts';
import { setProgramCycles } from '../services/programCycles/assignmentService.ts';
import { renderAttendanceReportPdf } from '../services/overviewDashboard/attendanceReportPdf.ts';
import { listProgramCycles } from '../services/programCycles/programCycleListService.ts';
import { setProgramRoster } from '../services/rosterModal/programRosterMutationService.ts';
import { getProgramRosterYouth } from '../services/rosterModal/programRosterService.ts';
import { programListQuerySchema, programParamsSchema, setProgramCyclesSchema, setProgramSchema } from '../../../../contracts/programming/programs/program.schemas.ts';
import { programCycleQuerySchema, programRosterSchema, setProgramRosterSchema } from '../../../../contracts/programming/programs/programCycle.schemas.ts';
import { attendanceReportSchema, programCycleAttendanceSchema } from '../../../../contracts/programming/attendance/attendance.schemas.ts';
import { reportTargetGuard } from '../policies/program.policies.ts';

/** Full cycle attendance submitted for a report is larger than ordinary command payloads. */
const REPORT_BODY_LIMIT = 5 * 1024 * 1024;

/**
 * Programs, their cycle assignments, rosters, attendance, and attendance reports under `/api/programs`.
 * @example await app.register(programRoutes, { prefix: '/api/programs' });
 */
const programRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:programs'), app.limits.general];
  const write = [authenticate, requirePermission('write:programs'), app.limits.general];
  const readAttendance = [authenticate, requirePermission('read:programs', 'read:attendance', 'read:sessions'), app.limits.general];

  app.get('/list', { preValidation: read, schema: programListQuerySchema }, request => getProgramTableData(request.user, request.query));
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

  app.get('/:programId/cycles/:cycleId/roster', {
    preValidation: [authenticate, requirePermission('read:programs', 'read:youth_profiles'), app.limits.general],
    preHandler: programCycleGuard,
    schema: programRosterSchema,
  }, request => getProgramRosterYouth(request.params.programId, request.params.cycleId));
  app.put('/:programId/cycles/:cycleId/roster', {
    preValidation: [authenticate, requirePermission('write:enrollments'), app.limits.general],
    preHandler: programCycleGuard,
    schema: setProgramRosterSchema,
  }, request => setProgramRoster(request.params.programId, request.params.cycleId, request.body, request.user));

  app.get('/:programId/cycles/:cycleId/attendance', { preValidation: readAttendance, preHandler: programCycleGuard, schema: programCycleAttendanceSchema }, request => (
    getAttendance(request.user, { ...request.query, ...request.params })
  ));

  // Renders the dashboard's already-loaded attendance without another attendance read.
  app.post('/:programId/cycles/:cycleId/reports/youth.pdf', {
    bodyLimit: REPORT_BODY_LIMIT,
    preValidation: readAttendance,
    preHandler: [reportTargetGuard, programCycleGuard],
    schema: attendanceReportSchema,
  }, async (request, reply) => {
    const pdf = await renderAttendanceReportPdf(request.body);
    return reply
      .type('application/pdf')
      .header('Cache-Control', 'private, no-store')
      .header('Content-Disposition', contentDisposition('inline', pdf.filename, 'Attendance Report.pdf'))
      .send(pdf.buffer);
  });
};

export default programRoutes;
