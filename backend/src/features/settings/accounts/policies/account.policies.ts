import { sql } from '../../../../common/db/client.ts';
import { ForbiddenError, NotFoundError } from '../../../../common/errors.ts';
import type { AccessTokenPayload, UserRole } from '../../../../common/types/auth.ts';

/**
 * Rejects employee-account creation outside administrator authority.
 * @param user - Signed-in user.
 * @param role - Requested account role.
 * @example assertAccountCreationAccess(admin, 'staff')
 */
function assertAccountCreationAccess(user: AccessTokenPayload, role: UserRole) {
  if (user.role !== 'admin' || !['admin', 'project_manager', 'staff'].includes(role)) {
    throw new ForbiddenError('Insufficient permissions for this account');
  }
}

/**
 * Rejects management of an existing account outside the user's role hierarchy; unknown accounts are 404.
 * @param user - Signed-in user.
 * @param accountId - Account the user wants to change.
 * @example await assertAccountManagementAccess(staffUser, youthAccountId)
 */
async function assertAccountManagementAccess(user: AccessTokenPayload, accountId: string) {
  const [account] = await sql<{ role: UserRole }[]>`
    SELECT role.name AS role
    FROM users account_user
    INNER JOIN user_roles role ON role.id = account_user.role_id
    INNER JOIN user_credentials credentials ON credentials.user_id = account_user.id
    WHERE account_user.id = ${accountId}
    LIMIT 1
  `;
  if (!account) throw new NotFoundError('Account not found');
  if (user.role === 'admin') return;
  if (['staff', 'project_manager'].includes(user.role) && account.role === 'youth') return;
  throw new ForbiddenError('Insufficient permissions for this account');
}

/**
 * Route guard for saves: updates require authority over the stored account, then the requested role must be creatable.
 * @example app.post('/', { preHandler: accountSaveGuard, ... }, handler)
 */
export async function accountSaveGuard(request: { user: AccessTokenPayload; body: { id?: string; role?: UserRole } }) {
  if (request.body.id) await assertAccountManagementAccess(request.user, request.body.id);
  assertAccountCreationAccess(request.user, request.body.role ?? 'staff');
}

/**
 * Restricts accounts to roles the user may manage: administrators manage every role; others manage youth.
 * @example sql`WHERE ${accountRoleScope(user, sql`role.name`)}`
 */
export function accountRoleScope(user: AccessTokenPayload, role: ReturnType<typeof sql>) {
  return user.role === 'admin' ? sql`TRUE` : sql`${role} = 'youth'`;
}

/**
 * Route guard for `/:id` status changes and invitation revocation.
 * @example app.patch('/:id', { preHandler: accountGuard, ... }, handler)
 */
export function accountGuard(request: { user: AccessTokenPayload; params: { id: string } }) {
  return assertAccountManagementAccess(request.user, request.params.id);
}
