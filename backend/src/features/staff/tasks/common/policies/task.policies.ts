import { assertSelfOrAdmin } from '../../../../../common/policies/staff.policies.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';

export type TaskPermission = 'read:tasks' | 'write:tasks';

/**
 * Route guard: staff assign tasks only to themselves; administrators assign anyone. An omitted assignee keeps the stored one.
 * @example app.post('/', { preHandler: taskAssigneeGuard, ... }, handler)
 */
export async function taskAssigneeGuard(request: { user: AccessTokenPayload; body: { staffId?: string } }) {
  if (request.body.staffId) {
    assertSelfOrAdmin(request.user, 'write:tasks', request.body.staffId, 'Staff can only manage their own tasks');
  }
}
