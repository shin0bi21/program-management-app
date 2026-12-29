import { sql, type SqlFragment } from '../../../../../common/db/client.ts';
import { ForbiddenError } from '../../../../../common/errors.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';

export type AccountPermission = 'read:accounts' | 'write:accounts';

// Access policies, read: SQL conditions on saved rows, limiting which ones a user sees.

/**
 * Limits rows to accounts the user can manage: every role for administrators, youth for everyone else.
 * @param role - SQL expression identifying the row's account role.
 * @example sql`WHERE ${accountRoleScope(user, sql`role.name`)}`
 */
export function accountRoleScope(user: SessionUser, role: SqlFragment) {
  if (user.role === 'admin') return sql`TRUE`;

  return sql`${role} = 'youth'`;
}

// Save policies: check the locked account's saved role or the newly chosen role, inside the save.

/**
 * Checks that the user can manage accounts with this role: administrators manage every role; staff manage youth.
 * @param accountRole - The account's saved role, or the role submitted for it.
 * @example assertAccountRoleAccess(staffUser, 'admin') // 403
 */
export function assertAccountRoleAccess(user: SessionUser, accountRole: string) {
  if (user.role === 'admin') return;
  if (user.role === 'staff' && accountRole === 'youth') return;

  throw new ForbiddenError('Insufficient permissions for this account');
}
