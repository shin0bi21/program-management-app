import { assertProgramAccess, assertProgramCycleAccess } from '../../../../common/policies/program.policies.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';

export type YouthPermission =
  | 'read:youth_profiles'
  | 'write:youth_profiles'
  | 'read:schools'
  | 'write:schools';

/**
 * Route guard: authorizes an explicitly requested program or program cycle before attendance is searched.
 * @example app.get('/attendance', { preHandler: attendanceTargetGuard, ... }, handler)
 */
export async function attendanceTargetGuard(request: { user: AccessTokenPayload; query: { programId?: string; cycleId?: string } }) {
  const { programId, cycleId } = request.query;
  if (programId && cycleId) await assertProgramCycleAccess(request.user, programId, cycleId);
  else if (programId) await assertProgramAccess(request.user, programId);
}
