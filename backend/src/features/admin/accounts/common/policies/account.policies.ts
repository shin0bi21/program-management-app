export type AccountPermission = 'read:accounts' | 'write:accounts';

import { sql } from '../../../../../common/db/client.ts';
import { ForbiddenError } from '../../../../../common/errors.ts';
import type { AccessTokenPayload, UserRole } from '../../../../../common/types/auth.ts';
import { staffRoleSchema } from '../contracts/account.schemas.ts';

/**
 * Rejects saving an employee account with a role outside administrator authority.
 * @param user - Signed-in user.
 * @param role - Requested account role.
 * @example assertAccountCreationAccess(admin, 'staff')
 */
export function assertAccountCreationAccess(user: AccessTokenPayload, role: UserRole) {
  if (user.role !== 'admin' || !staffRoleSchema.safeParse(role).success) {
    throw new ForbiddenError('Insufficient permissions for this account');
  }
}

/**
 * Rejects management of an account whose stored role is outside the user's hierarchy:
 * administrators manage every role; others manage youth.
 * @param user - Signed-in user.
 * @param accountRole - Stored role of the account being changed.
 * @example assertAccountRoleAccess(staffUser, 'youth')
 */
export function assertAccountRoleAccess(user: AccessTokenPayload, accountRole: string) {
  if (user.role === 'admin') return;
  if (['staff', 'project_manager'].includes(user.role) && accountRole === 'youth') return;
  throw new ForbiddenError('Insufficient permissions for this account');
}

/**
 * Restricts accounts to roles the user may manage: administrators manage every role; others manage youth.
 * @example sql`WHERE ${accountRoleScope(user, sql`role.name`)}`
 */
export function accountRoleScope(user: AccessTokenPayload, role: ReturnType<typeof sql>) {
  return user.role === 'admin' ? sql`TRUE` : sql`${role} = 'youth'`;
}
