import { createValidationError } from '../../../../../common/errors.ts';
import type { AttendanceGroup } from '../../../../../common/contracts/attendance.schemas.ts';

export type ProgramPermission =
  | 'read:programs'
  | 'write:programs'
  | 'read:enrollments'
  | 'write:enrollments';

/**
 * Route guard: a report body must describe the program cycle named in its URL.
 * @example app.post('/:programId/cycles/:cycleId/reports/youth.pdf', { preHandler: [reportTargetGuard, programGuard], ... }, handler)
 */
export async function reportTargetGuard(request: { params: { programId: string; cycleId: string }; body: AttendanceGroup }) {
  const { programCycle } = request.body;
  if (programCycle.programId !== request.params.programId || programCycle.cycleId !== request.params.cycleId) {
    throw createValidationError([{ field: 'body.programCycle', message: 'Report data must match the requested program and cycle' }]);
  }
}
