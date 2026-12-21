import { assertSelfOrAdmin } from '../../../../../common/policies/staff.policies.ts';
import { NotFoundError } from '../../../../../common/errors.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { getStaffReferenceData } from '../../../../../common/referenceData/services/staffReferenceData.service.ts';
import { assertStaffActive } from '../../../staffChecks.ts';

export type HoursPermission = 'read:hours' | 'write:hours';

export const OWN_HOURS_MESSAGE = 'Staff can only manage their own logged hours';

/**
 * Allows staff to log their own time and administrators to select another active staff member.
 * An omitted staff ID keeps the stored owner.
 * @example app.post('/', { preHandler: hoursBodyStaffGuard, ... }, handler)
 */
export async function hoursBodyStaffGuard(request: { user: AccessTokenPayload; body: { staffId?: string } }) {
  const { user, body: { staffId } } = request;
  if (staffId === undefined) return;

  assertSelfOrAdmin(user, 'write:hours', staffId, OWN_HOURS_MESSAGE);
  if (staffId !== user.userId) await assertStaffActive(staffId);
}

/**
 * Route guard: conceals dashboards for staff outside the user's Hours visibility with a 404.
 * @example app.get('/pay-period', { preHandler: hoursOverviewGuard, ... }, handler)
 */
export async function hoursOverviewGuard(request: { user: AccessTokenPayload; query: { staffId: string } }) {
  const readableStaff = await getStaffReferenceData(request.user, 'hours');
  if (!readableStaff.some(staffMember => staffMember.id === request.query.staffId)) {
    throw new NotFoundError('Hours overview not found');
  }
}
