import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { attendanceReportSchema, type AttendanceGroup } from '../../../../../common/contracts/attendance.schemas.ts';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { contentDisposition } from '../../../../../common/http/fileReply.ts';
import { createValidationError } from '../../../../../common/errors.ts';
import { programAccessRouteGuard } from '../../../../../common/policies/program.policies.ts';
import { renderAttendanceReportPdf } from '../services/programReports.service.ts';

/** Full cycle attendance submitted for a report is larger than ordinary command payloads. */
const REPORT_BODY_LIMIT = 5 * 1024 * 1024;

/** Registers program attendance report routes inside the Programs plugin. */
const programReportsRoutes: FastifyPluginAsyncZod = async app => {
  const readAttendance = [authenticate, requirePermission('read:attendance'), app.limits.general];

  // Renders the dashboard's already-loaded attendance without another attendance read.
  app.post('/:programId/cycles/:cycleId/reports/youth.pdf', {
    bodyLimit: REPORT_BODY_LIMIT,
    preValidation: readAttendance,
    preHandler: [assertReportTarget, programAccessRouteGuard],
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

/**
 * Checks that the report body describes the program cycle named in the URL; a mismatch is 400.
 * @example app.post('/:programId/cycles/:cycleId/reports/youth.pdf', { preHandler: [assertReportTarget, programAccessRouteGuard], ... }, handler)
 */
async function assertReportTarget({ params, body }: { params: { programId: string; cycleId: string }; body: AttendanceGroup }) {
  const { programCycle } = body;
  if (programCycle.programId !== params.programId || programCycle.cycleId !== params.cycleId) {
    throw createValidationError([{ field: 'body.programCycle', message: 'Report data must match the requested program and cycle' }]);
  }
}
