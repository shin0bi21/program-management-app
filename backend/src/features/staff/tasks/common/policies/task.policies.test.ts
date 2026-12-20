import { expect, it } from 'vitest';
import { ForbiddenError } from '../../../../../common/errors.ts';
import type { AccessTokenPayload, Permission } from '../../../../../common/types/auth.ts';
import { taskAssigneeGuard } from './task.policies.ts';

const staffId = '00000000-0000-4000-8000-000000000001';
const otherStaffId = '00000000-0000-4000-8000-000000000002';
const user = (role: string, permissions: Permission[] = ['write:tasks']): AccessTokenPayload => ({
  userId: staffId, email: 'staff@example.org', jti: 'test', tokenType: 'access', iat: 0, exp: 0, role, permissions,
});

it('limits staff and project managers to assigning themselves while administrators assign anyone', async () => {
  await expect(taskAssigneeGuard({ user: user('staff'), body: { staffId } })).resolves.toBeUndefined();
  await expect(taskAssigneeGuard({ user: user('staff'), body: {} })).resolves.toBeUndefined();
  await expect(taskAssigneeGuard({ user: user('staff'), body: { staffId: otherStaffId } })).rejects.toBeInstanceOf(ForbiddenError);
  await expect(taskAssigneeGuard({ user: user('project_manager'), body: { staffId: otherStaffId } })).rejects.toBeInstanceOf(ForbiddenError);
  await expect(taskAssigneeGuard({ user: user('admin'), body: { staffId: otherStaffId } })).resolves.toBeUndefined();
  await expect(taskAssigneeGuard({ user: user('admin', []), body: { staffId: otherStaffId } })).rejects.toBeInstanceOf(ForbiddenError);
});
