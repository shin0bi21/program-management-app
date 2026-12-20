import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { attendanceReportSchema } from '../../../../../common/contracts/attendance.schemas.ts';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { contentDisposition } from '../../../../../common/http/fileReply.ts';
import { programCycleGuard } from '../../../../../common/policies/program.policies.ts';
import { reportTargetGuard } from '../../common/policies/program.policies.ts';
import { renderAttendanceReportPdf } from '../services/programReports.service.ts';

/** Full cycle attendance submitted for a report is larger than ordinary command payloads. */
const REPORT_BODY_LIMIT = 5 * 1024 * 1024;

/** Registers program attendance report routes inside the Programs plugin. */
const programReportsRoutes: FastifyPluginAsyncZod = async app => {
  const readAttendance = [authenticate, requirePermission('read:programs', 'read:attendance', 'read:sessions'), app.limits.general];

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

export default programReportsRoutes;
