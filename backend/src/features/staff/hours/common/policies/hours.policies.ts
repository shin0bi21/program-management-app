import { assertSelfOrAdmin } from '../../../../../common/policies/staff.policies.ts';
import { NotFoundError } from '../../../../../common/errors.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';
import { getStaffReferenceData } from '../../../../../common/referenceData/services/staffReferenceData.service.ts';

export type HoursPermission = 'read:hours' | 'write:hours';

export const OWN_HOURS_MESSAGE = 'Staff can only manage their own logged hours';

/**
 * Route guard: staff log only their own time; administrators log for anyone.
 * @example app.post('/', { preHandler: hoursBodyStaffGuard, ... }, handler)
 */
export async function hoursBodyStaffGuard(request: { user: SessionUser; body: { staffId: string } }) {
  assertSelfOrAdmin(request.user, 'write:hours', request.body.staffId, OWN_HOURS_MESSAGE);
}

/**
 * Route guard: conceals dashboards for staff outside the user's Hours visibility with a 404.
 * @example app.get('/pay-period', { preHandler: hoursOverviewGuard, ... }, handler)
 */
export async function hoursOverviewGuard(request: { user: SessionUser; query: { staffId: string } }) {
  const readableStaff = await getStaffReferenceData(request.user, 'hours');
  if (!readableStaff.some(staffMember => staffMember.id === request.query.staffId)) {
    throw new NotFoundError('Hours overview not found');
  }
}
