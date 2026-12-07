import { assertSelfOrAdmin } from '../../../../common/policies/staff.policies.ts';
import { NotFoundError } from '../../../../common/errors.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import { getStaffReferenceData } from '../../../referenceData/services/staffReferenceData.ts';

export const OWN_HOURS_MESSAGE = 'Staff can only manage their own logged hours';

/**
 * Route guard: staff log time only for themselves; administrators log for anyone. An omitted staff ID keeps the stored owner.
 * @example app.post('/', { preHandler: hoursBodyStaffGuard, ... }, handler)
 */
export async function hoursBodyStaffGuard(request: { user: AccessTokenPayload; body: { staffId?: string } }) {
  if (request.body.staffId) assertSelfOrAdmin(request.user, 'write:hours', request.body.staffId, OWN_HOURS_MESSAGE);
}

/**
 * Route guard: session options are listed only for a staff member the user may log time for.
 * @example app.get('/sessions', { preHandler: hoursQueryStaffGuard, ... }, handler)
 */
export async function hoursQueryStaffGuard(request: { user: AccessTokenPayload; query: { staffId: string } }) {
  assertSelfOrAdmin(request.user, 'write:hours', request.query.staffId, OWN_HOURS_MESSAGE);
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
